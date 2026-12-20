import {modelFor} from './projectData.js'

const apiBase = (import.meta.env.VITE_DOMINO_API_URL || 'http://127.0.0.1:8000').replace(/\/$/, '') + '/api'
// Lectura de archivos y correos de feedback. En Vercel los atiende una función del mismo dominio
// (VITE_FILES_API_URL=/); sin la variable usan la misma API que el resto de la app.
const filesBase = import.meta.env.VITE_FILES_API_URL ? import.meta.env.VITE_FILES_API_URL.replace(/\/$/, '') + '/api' : apiBase

export async function request(path, { body, form, base = apiBase, ...options } = {}) {
  const response = await fetch(base + path, {
    ...options,
    ...(body === undefined ? {} : {
      method: options.method || 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
    // Archivos: el navegador arma el multipart con su propio límite; no se fija Content-Type.
    ...(form === undefined ? {} : { method: 'POST', body: form }),
  })
  if (!response.ok) {
    const payload = await response.json().catch(() => null)
    const detail = payload?.error?.message || payload?.detail
    throw new Error(typeof detail === 'string' ? detail : `La API respondió con HTTP ${response.status}.`)
  }
  return response.json()
}

export function uploadFile(path, file, fields = {}) {
  const form = new FormData()
  form.append('file', file)
  for (const [key, value] of Object.entries(fields)) if (value != null) form.append(key, value)
  return request(path, { form })
}

// Las tareas complejas del agente corren en segundo plano: se consulta su estado hasta que terminen.
export async function followJob(id, { timeoutMs = 240000 } = {}) {
  const started = Date.now()
  for (;;) {
    const job = await request(`/agent/jobs/${id}`)
    if (job.status !== 'running') return job
    if (Date.now() - started > timeoutMs) throw new Error('El agente sigue trabajando. Reinicia la demo o vuelve a intentarlo.')
    await new Promise(resolve => setTimeout(resolve, 700))
  }
}

const eventTypes = [
  'evaluation_started', 'impact_plan', 'agent_skipped', 'agent_started',
  'agent_finished', 'agent_failed', 'consolidated', 'alternatives_ready',
  'evaluation_finished', 'error',
]

export async function followEvaluation(id, onEvent, onConnection) {
  const path = `/evaluations/${id}`
  const completedByStream = await new Promise(resolve => {
    const stream = new EventSource(apiBase + path + '/stream')
    const deadline = setTimeout(() => finish(false), 20000)
    let reconnect
    function finish(completed) {
      clearTimeout(deadline)
      clearTimeout(reconnect)
      stream.close()
      resolve(completed)
    }
    stream.onopen = () => {
      clearTimeout(reconnect)
      reconnect = undefined
      onConnection('Eventos en vivo')
    }
    stream.onerror = event => {
      if (event instanceof MessageEvent) return
      if (stream.readyState === EventSource.CLOSED) {
        finish(false)
        return
      }
      onConnection('Reconectando al flujo de eventos…')
      reconnect ??= setTimeout(() => finish(false), 5000)
    }
    for (const type of eventTypes) {
      stream.addEventListener(type, event => {
        if (!(event instanceof MessageEvent)) return
        onEvent({ id: event.lastEventId, type, data: JSON.parse(event.data) })
        if (type === 'evaluation_finished') finish(true)
      })
    }
  })
  if (!completedByStream) onConnection('Consultando el estado de la evaluación…')
  for (let attempt = 0; attempt < 15; attempt++) {
    const result = await request(path)
    if (result.finished_at) return result
    await new Promise(resolve => setTimeout(resolve, 1000))
  }
  throw new Error('La evaluación sigue en curso. Vuelve a consultar su estado.')
}

// Feedback por correo de un caso revisado (solo si el backend tiene MAIL_FEEDBACK=1). Un fallo no interrumpe la app.
export function notifyCase(body) {
  return request('/notify/caso', { body, base: filesBase }).catch(() => null)
}

// Informe consolidado del proyecto (src/informe.js). La API redacta el correo y el PDF desde este mismo resultado y
// no lo repite para la misma evaluación y evento. Responde el estado general que derivó y el del correo.
export function sendReport(report) {
  return request('/notify/informe', { body: report, base: filesBase, signal: AbortSignal.timeout(55000) })
}

export function createFileAudit(project, entries) {
  if (!entries.length) return Promise.resolve(null)
  const form = new FormData()
  form.append('project_id', project.id)
  form.append('project', project.name)
  let bytes = 0
  for (const entry of entries) {
    if (entry.file?.size && /\.(xlsx|pdf|docx|pptx)$/i.test(entry.name) && bytes + entry.file.size <= 3500000) {
      bytes += entry.file.size
      form.append('files', entry.file, entry.name)
    } else form.append('manual_names', entry.name)
  }
  return request('/audits', {base:filesBase, form, signal:AbortSignal.timeout(55000)})
}

function auditRequest(id, position, token, action = '', selected) {
  return fetch(filesBase + '/audits/' + encodeURIComponent(id) + '/' + encodeURIComponent(position) + action, {
    method: selected ? 'POST' : 'GET',
    headers: {Authorization:'Bearer ' + token, ...(selected ? {'Content-Type':'application/json'} : {})},
    ...(selected ? {body:JSON.stringify({selected})} : {}),
    cache:'no-store'
  }).then(async response => {
    if (response.ok) return response
    const payload = await response.json().catch(() => null)
    throw new Error(typeof payload?.detail === 'string' ? payload.detail : 'El caso de auditoría no está disponible.')
  })
}

export const readAudit = (id, position, token) => auditRequest(id,position,token).then(response=>response.json())
export const approveAudit = (id, position, token, selected) => auditRequest(id,position,token,'/approve',selected).then(response=>response.json())
export const downloadAudit = (id, position, token) => auditRequest(id,position,token,'/download')

export function reviewProject(project) {
  const {ficha,request:scope,model,name,location}=project
  const source=item=>item?.archivo&&item?.ubicacion?{archivo:item.archivo.slice(0,255),ubicacion:item.ubicacion.slice(0,300)}:undefined
  const evidence=item=>{
    const fuente=source(item?.fuente)
    if(!fuente)return
    if(typeof item.valor==='string'&&item.valor.trim())return {valor:item.valor.trim().slice(0,600),fuente}
    if(Number.isFinite(item.valor))return {valor:item.valor,fuente}
  }
  return request('/agent/project-review', {base:filesBase,signal:AbortSignal.timeout(8000),body:{
    nombre:name,ubicacion:location,modelo:model,solicitud:scope||'',
    alcance_documentado:evidence(ficha?.cambio?.solicitud),aviso:evidence(ficha?.cambio?.aviso),
    revision_solicitada:evidence(ficha?.cambio?.revision_solicitada),
    tipologia:ficha&&modelFor(ficha.campos||{})===model?source(ficha.campos?.typology?.fuente):undefined,
    superficie_base:evidence(ficha?.campos?.superficie_total_m2),
    meta_superficie:evidence(ficha?.cambio?.meta_m2),plazo_maximo:evidence(ficha?.cambio?.plazo_max_dias)
  }})
}

// Lee los archivos de un proyecto nuevo y devuelve los datos encontrados, cada uno con su archivo y ubicación.
// La API no guarda nada: la persona valida los datos antes de crear el proyecto.
// En creación y expediente, MAIL_FEEDBACK=1 activa el correo de revisión.
// `otros`: nombres de archivos que no se envían a lectura (otros formatos o más de 10 MiB).
export async function previewFiles(files, { timeoutMs = 30000, compareWith, proyecto, contexto = 'creacion', otros = [], enviarFeedback = true } = {}) {
  const data = new FormData()
  if (compareWith) {
    data.append('data_origin', 'historico')
    data.append('comparar_con', JSON.stringify(compareWith))
  } else {
    data.append('contexto', contexto)
    data.append('enviar_feedback', String(enviarFeedback))
    if (proyecto) data.append('proyecto', proyecto)
    for (const name of otros) data.append('otros', name)
  }
  for (const file of files) data.append('files', file, file.name)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(filesBase + '/ingest/preview', { method: 'POST', body: data, signal: controller.signal })
    if (!response.ok) {
      const payload = await response.json().catch(() => null)
      throw Object.assign(new Error(payload?.error?.message || 'No se pudo leer el expediente.'), {status:response.status})
    }
    return response.json()
  } finally {
    clearTimeout(timer)
  }
}

// Control del expediente: norma de la comuna y zona, coherencia entre documentos y sugerencias de cambio.
// `anterior` es la evaluación previa: con ella la API repite solo los agentes cuyos datos cambiaron.
export function evaluateDossier(files, { anterior, decisiones } = {}) {
  const form = new FormData()
  for (const file of files) form.append('files', file, file.name)
  if (anterior) form.append('anterior', JSON.stringify(anterior))
  if (decisiones && Object.keys(decisiones).length) form.append('decisiones', JSON.stringify(decisiones))
  return request('/expediente/evaluar', { base: filesBase, form, signal: AbortSignal.timeout(60000) })
}

// Aplica una sugerencia aprobada y devuelve la revisión nueva con el mismo nombre. El original no cambia.
export async function applySuggestion(file, suggestion) {
  const form = new FormData()
  form.append('file', file, file.name)
  form.append('sugerencia', JSON.stringify(suggestion))
  const response = await fetch(filesBase + '/expediente/aplicar', { method: 'POST', body: form, signal: AbortSignal.timeout(60000) })
  if (!response.ok) {
    const payload = await response.json().catch(() => null)
    const detail = payload?.error?.message || payload?.detail
    throw new Error(typeof detail === 'string' ? detail : 'No se pudo aplicar la corrección.')
  }
  return new File([await response.blob()], file.name, { type: 'application/pdf', lastModified: Date.now() })
}
