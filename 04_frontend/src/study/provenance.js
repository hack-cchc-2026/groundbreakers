import {analyze,optionsFor,ownOption,numberOf} from '../caseReview.js'
import {solutions,originFor} from '../monitor.js'
import {fmt} from './study.js'
import {caseContext,contextOptions} from '../caseProposal.js'

// Only the original Providencia expansion owns the built-in volume study.
// Other projects keep the sample study separate from unrelated case records.
export function designCase(project,items){
  return project.id==='p01'?items.find(c=>c.id===3&&!c.deliveryId):undefined
}
export const original=item=>item.history.at(-1)?.description||item.description
export const subject=item=>original(item).split(/\.(?:\s|$)/)[0]||original(item)
export const disciplines={
  'Coordinación':['Ingeniería y Arquitectura','Verificar el espacio libre y la compatibilidad entre especialidades.'],
  'Logística':['Plazos e Ingeniería','Confirmar la ruta, los accesos y la secuencia de montaje.'],
  'Permisos':['Normativa','Verificar las autorizaciones antes de iniciar la partida.'],
  'Plazo':['Plazos','Revisar la secuencia y la disponibilidad de recursos.'],
  'Presupuesto':['Costos','Validar partidas, cantidades y alcance de la cotización.'],
  'Alcance':['Orquestador','Definir las partidas y las restricciones del cambio.']
}
export function designInfo(o,d,r,current){
  const data={
    A:['Arquitectura','Sumar dos pisos sin ampliar la huella del edificio.','Revisar la altura y la capacidad de la estructura.'],
    B:['Arquitectura e Ingeniería','Distribuir el aumento de superficie entre los pisos y la planta.','Coordinar la estructura, las bajadas sanitarias y la entrega de materiales.'],
    C:['Arquitectura','Aprovechar el espacio existente para reducir la intervención.','Redistribuir recintos conserva la superficie construida.'],
    D:['Arquitectura y Normativa','Ampliar la planta manteniendo los cuatro pisos originales.','Verificar la ocupación del suelo y los deslindes del predio.'],
    E:['Usuario','Propuesta propia para comparar con el encargo de '+fmt(d.goal)+' m².','Verificar la geometría y los totales declarados por el equipo.']
  }
  const [author,why,technical]=data[o.id]
  const decision=r.best?.id===o.id?current.actions.at(-1):null
  const status=decision?decision.type+' · '+decision.by:o.reasons.length?'Fuera de límites':o.id===r.best?.id&&r.pending.length?'Verificaciones pendientes':'Sin aprobar'
  const source=o.id==='E'?'Diseño ingresado por el usuario':o.id==='B'?'ARQ-01 · SAN-02 '+(d.plan?'disponible':'pendiente')+' · Programa.mpp, hito 03':'ARQ-01 · Solicitud del mandante · Límites del predio'
  return {author,why,technical,status,source}
}
export function noticeSource(n){
  const origin=originFor(n)
  return origin.url||[origin.sender,origin.subject].filter(Boolean).join(' · ')||origin.label
}
function measure(c){
  const suffix={UF:'UF',dia:'día',semana:'semana',mes:'mes',hora:'hora'}
  if(!c)return 'Por estimar'
  const unit=n=>suffix[c.unit]+(c.unit==='UF'||n===1?'':c.unit==='mes'?'es':'s')
  return fmt(c.need)+' '+unit(c.need)+' · tope de '+fmt(c.available)+' '+unit(c.available)
}
export function caseOptions(item,notice,project){
  // Un hallazgo del expediente tiene alternativas propias de su naturaleza (corregir, revisar la fuente, rechazar…).
  if(item.auto){
    const ctx=caseContext(item,project?.expediente?.actual,project)
    const doc=item.evidence?item.evidence.archivo+' · '+item.evidence.ubicacion:numberOf(item.id)
    return contextOptions(ctx).map(o=>({...o,draft:'',author:'Agente de '+item.auto.agente,technical:item.auto.tipo,source:doc,
      cost:'No aplica',time:'No aplica',report:{status:item.report.status,reason:o.detail},
      status:ctx?.decision?.estado==='aprobada'?'Corrección aprobada':ctx?.decision?.estado==='rechazada'?'Sugerencia rechazada':'Sin decidir'}))
  }
  const base=original(item)
  const source=item.evidence?item.evidence.archivo+' · '+item.evidence.ubicacion:numberOf(item.id)+' · '+subject(item)
  const proposals=item.options?.length?item.options:optionsFor(item.description)
  const suggestions=proposals.map(o=>({...o,source:o.source?o.source.archivo+' · '+o.source.ubicacion:
    item.history.length?'Revisión vigente · '+item.description:source}))
  if(notice){
    for(const opt of solutions(notice)){
      const from=notice.title+' · '+noticeSource(notice)
      const match=suggestions.find(o=>o.draft===opt.draft&&o.title===opt.title)
      if(match)match.source=from
      else suggestions.push({...opt,source:from,topic:opt.topic||'Logística'})
    }
  }
  // Keep the first alternatives visible after the team tries a different solution.
  if(item.history.length&&base!==item.description){
    for(const option of optionsFor(base))suggestions.push({...option,source:'Solicitud original · '+base})
  }
  const reviewed=[item,...item.history].filter((c,i)=>c.choice||i<item.history.length)
  const list=reviewed.map(c=>({
    title:c.choice||'Ajuste del usuario',draft:c.description,
    topic:suggestions.find(o=>o.title===c.choice&&o.draft===c.description)?.topic||c.report.topic,
    author:c.author||(c.choice==='Propuesta propia'||!c.choice?'Usuario':undefined),
    detail:c.description,source:notice?notice.title+' · '+noticeSource(notice):source,
    revision:c===item?'Vigente':'Anterior',approval:c.approval
  }))
  for(const option of suggestions)if(!list.some(o=>o.draft===option.draft&&o.title===option.title))list.push(option)
  return list.map(opt=>{
    const report=analyze(opt.draft)
    const [role,technical]=disciplines[opt.topic]||disciplines[report.topic]||disciplines.Alcance
    const {limits}=ownOption(opt.draft)
    const cost=measure(limits.find(c=>c.unit==='UF'))
    const time=measure(limits.find(c=>c.unit!=='UF'))
    const status=opt.revision==='Anterior'?(opt.approval?'Aprobación anterior · '+opt.approval.by:'Archivada'):opt.approval?'Aprobada por '+opt.approval.by:opt.revision?'Sin aprobar':'Sin evaluar'
    return {...opt,author:opt.author||role,technical:opt.technical||technical,cost,time,report,status}
  })
}
