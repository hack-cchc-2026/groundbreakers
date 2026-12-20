// Informe consolidado del proyecto: un solo resultado para la app, el correo y el PDF adjunto.
// Se arma cuando terminó la evaluación del expediente y los casos ya se conciliaron (Projects.jsx). No vuelve a
// ejecutar agentes: reúne la evaluación vigente, los hallazgos con su caso, los casos abiertos y cerrados (también
// los manuales) y qué cambió. La API lo redacta sin modelo de lenguaje y deriva el estado con estas mismas reglas
// (03_backend/domino/notify/informe.py).
import {findings,caseFor,syncCases} from './expedienteCases.js'

export const ESTADOS={
  incompleta:'Evaluación incompleta',critico:'Riesgo crítico detectado',normativo:'Incumplimiento normativo',
  correcciones:'Requiere correcciones',insuficiente:'Información insuficiente',humana:'Pendiente de revisión humana',
  valido:'Válido para los controles verificados'}

const critical=c=>/^cr[ií]t/i.test(c.prioridad||'')
/** Estado general. La primera regla que se cumple decide; nunca es «válido» con algo abierto o sin verificar. */
export function estadoGeneral(r){
  if(!r.evaluacion.completa)return ESTADOS.incompleta
  const kinds=new Set(r.hallazgos.map(h=>h.tipo))
  const open=r.casos.abiertos
  if(open.some(critical))return ESTADOS.critico
  if(kinds.has('normativa'))return ESTADOS.normativo
  if(kinds.has('documental')||open.some(c=>c.estado==='blocked'))return ESTADOS.correcciones
  if(kinds.has('informacion')||r.evaluacion.sin_lectura.length||open.some(c=>c.estado==='missing'))return ESTADOS.insuficiente
  if(open.length)return ESTADOS.humana
  return ESTADOS.valido
}

const cut=(text,n)=>text==null||text===''?null:String(text).slice(0,n)
const docLabel=d=>d?cut([d.codigo||d.archivo,d.revision].filter(Boolean).join(' '),200):null
const where=d=>d?cut([d.ubicacion,d.texto?'«'+String(d.texto).trim()+'»':null].filter(Boolean).join(' · '),200):null
function source(f){
  if(!f)return null
  if(f.cita)return cut([f.cita,f.pagina?'pág. '+f.pagina:null].filter(Boolean).join(', ')+(f.base?' ('+f.base+')':''),200)
  if(f.documento)return cut([f.documento,f.revision].filter(Boolean).join(' ')+' (documento que rige el dato)',200)
  return null
}
const title=c=>cut(String(c.description||'Caso').split(/\.(?:\s|$)/)[0],200)
const numbered=c=>Number.isInteger(Number(c.id))&&Number(c.id)>0
function caseRow(c){
  return {numero:Number(c.id),titulo:title(c),tipo:cut(c.auto?.tipo||c.report?.topic,200),agente:cut(c.auto?.agente,200),
    prioridad:cut(c.auto?.prioridad,200),automatico:Boolean(c.auto),estado:c.pending?'pending':cut(c.report?.status,200),
    detalle:cut(c.report?.reason,1200)||'',resolucion:cut(c.auto?.resolucion?.detalle,1200),
    recomendaciones:(c.report?.steps||[]).slice(0,12).map(s=>cut(s,1200)).filter(Boolean)}
}
const auditState={clean:'Sin observaciones',findings:'Con observaciones',manual:'Revisión manual'}
const happened=(c,tipo,since)=>(c.auto?.eventos||[]).some(e=>e.tipo===tipo&&e.at>=since)
// Identidad del contenido evaluado: documentos vigentes con su huella. La API la usa para no repetir el correo.
export const huella=evaluation=>(evaluation?.documentos||[]).map(d=>(d.codigo||d.archivo)+'@'+String(d.sha256||'').slice(0,16)).sort().join(',')

/**
 * Arma el informe con la evaluación vigente y los casos ya conciliados. `motivo` dice qué la originó
 * ({tipo:'creacion'|'drive'|'correccion'|'documentos'|'reevaluacion', at, archivos, clave}); `failure`, si la
 * evaluación no terminó.
 */
export function consolidate({project,evaluation,cases=[],motivo,failure=null,audit=null}){
  const tipo=motivo?.tipo||'reevaluacion'
  const since=motivo?.at??evaluation?.at??0
  const items=cases.filter(numbered)
  const complete=Boolean(evaluation?.estado)&&!failure
  const hallazgos=complete?findings(evaluation).map(f=>({clave:f.key,caso:Number(caseFor(items,f.key)?.id)||null,tipo:f.kind,
    agente:f.agente,prioridad:f.prioridad,titulo:cut(f.title,200),documento:docLabel(f.documento),ubicacion:where(f.documento),
    valor:cut(f.valor,200),esperado:cut(f.permitido,200),fuente:source(f.fuente),explicacion:cut(f.detail,1200)||'',
    correccion:[...new Set(f.recomendaciones||[])].slice(0,12).map(s=>cut(s,1200))})):[]
  // Tras una corrección, la verificación completa repite todos los agentes: el cambio es el de la evaluación previa.
  const previa=evaluation?.verificacion?.previa
  const delta=previa?.cambios||evaluation?.cambios
  const byName=Object.fromEntries((evaluation?.documentos||[]).map(d=>[d.archivo,d]))
  const archivos=tipo==='creacion'||!delta||delta.primera?[]:(delta.documentos||[]).filter(d=>d.estado!=='sin_cambios').map(d=>({
    archivo:cut(d.archivo,200),estado:d.estado,revision_anterior:cut(d.revision_anterior,200),revision:cut(d.revision??byName[d.archivo]?.revision,200),
    valores:(d.campos||[]).filter(c=>c&&typeof c==='object').slice(0,20).map(c=>({nombre:cut(c.nombre,200),antes:cut(c.antes,200),despues:cut(c.despues,200)}))}))
  const agentes=(evaluation?.agentes||[]).map(a=>({agente:a.agente,ejecutado:Boolean(a.ejecutado),motivo:cut(a.motivo,1200)||''}))
  const activados=previa?.agentes&&tipo!=='creacion'?previa.agentes.filter(a=>a.ejecutado).map(a=>a.agente):null
  const selected=audit&&['creacion','documentos'].includes(tipo)?audit:null
  const report={
    evento:{tipo,at:Math.round(since||Date.now()),clave:cut(motivo?.clave,200),archivos:(motivo?.archivos||[]).slice(0,30).map(n=>cut(n,200))},
    proyecto:{id:String(project.id),nombre:cut(project.name,120)||'Proyecto',comuna:cut(evaluation?.normativa?.comuna||project.location,200),
      version:project.versions?.at(-1)?.id??null},
    evaluacion:{completa:complete,error:failure?cut(failure.detalle||'La evaluación del expediente no terminó.',1200):null,
      at:evaluation?.at!=null?Math.round(evaluation.at):null,huella:huella(evaluation),estado_expediente:cut(evaluation?.estado,200),
      madurez:evaluation?.madurez||null,documentos:(evaluation?.documentos||[]).length,
      sin_lectura:(evaluation?.sin_lectura||[]).slice(0,30).map(s=>cut(s.archivo,200)),agentes,activados,
      verificacion_completa:Boolean(evaluation?.verificacion?.completa)},
    hallazgos,
    casos:{abiertos:items.filter(c=>!c.closed).map(caseRow),cerrados:items.filter(c=>c.closed).map(caseRow)},
    cambios:tipo==='creacion'?null:{archivos,
      resueltos:items.filter(c=>c.closed&&happened(c,'cerrado',since)).map(c=>Number(c.id)),
      nuevos:items.filter(c=>happened(c,'abierto',since)).map(c=>Number(c.id)),
      reabiertos:items.filter(c=>happened(c,'reabierto',since)).map(c=>Number(c.id))},
    auditoria:(selected?.files||[]).slice(0,30).map(f=>({nombre:cut(f.name,200),estado:auditState[f.state]||cut(f.state,200)||'—',url:f.url||null}))
  }
  report.estado=estadoGeneral(report)
  return report
}

// Misma identidad que la clave del correo en la API: proyecto, versión, evaluación y tipo de evento.
export const reportMark=r=>[r.proyecto.id,r.proyecto.version,r.evaluacion.huella,r.evento.tipo,r.evento.clave,r.evaluacion.completa].join('|')

/**
 * ¿Esta evaluación amerita correo? Sí al crear el proyecto y cuando cambió un documento o un caso. No para
 * evaluaciones sin origen conocido (proyectos de ejemplo), reevaluaciones sin cambios ni consultas a Drive sin novedad.
 */
export function reportable(evaluation,{events=[]}={}){
  const motivo=evaluation?.motivo
  if(!motivo)return false
  if(motivo.tipo==='creacion')return true
  const delta=evaluation.verificacion?.previa?.cambios||evaluation.cambios
  return (delta?.documentos||[]).some(d=>d.estado!=='sin_cambios')||events.some(e=>['abierto','cerrado','reabierto'].includes(e.tipo))
}

/**
 * Lo que hace la app con cada evaluación nueva de un proyecto (Projects.jsx): concilia los casos y decide si el
 * informe sale ahora o espera la verificación completa (cuando se cerraron todos los casos del expediente).
 */
export function settleEvaluation(cases,evaluation,{project,version,at}){
  const before=cases.filter(c=>c.auto&&!c.closed).length
  const {items,events}=syncCases(cases,evaluation,{project,version,at})
  const verify=before>0&&!items.some(c=>c.auto&&!c.closed)&&!findings(evaluation).length&&!evaluation.verificacion
  return {items,events,verify,report:!verify&&reportable(evaluation,{events})}
}

// Evaluación de la verificación completa: conserva el motivo y el cambio de la evaluación previa para el informe.
export const verified=(previous,result,at)=>({...result,at,...(previous.motivo?{motivo:previous.motivo}:{}),
  verificacion:{at,completa:true,previa:{cambios:previous.cambios,agentes:previous.agentes}}})
