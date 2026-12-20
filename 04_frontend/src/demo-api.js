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

// Lee los archivos de un proyecto nuevo y devuelve los datos encontrados, cada uno con su archivo y ubicación.
// La API no guarda nada: la persona valida los datos antes de crear el proyecto.
// Fuera del historial, si el backend tiene MAIL_FEEDBACK=1, manda la revisión de los archivos por correo al equipo.
// `otros`: nombres de archivos que no se envían a lectura (otros formatos o más de 10 MiB).
export async function previewFiles(files, { timeoutMs = 30000, compareWith, proyecto, contexto = 'creacion', otros = [] } = {}) {
  const data = new FormData()
  if (compareWith) {
    data.append('data_origin', 'historico')
    data.append('comparar_con', JSON.stringify(compareWith))
  } else {
    data.append('contexto', contexto)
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
