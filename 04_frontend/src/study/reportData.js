import {designCase,subject} from './provenance.js'
import {evaluate,fmt} from './study.js'
import {incidentInfo,filterIncidents} from '../incidents.js'
import {ownOption} from '../caseReview.js'

export function delta(value,unit){
  if(value==null)return 'Sin estimar'
  return (value>0?'+':'')+fmt(value)+' '+(unit==='UF'?'UF':Math.abs(value)===1?'día':'días')
}

// A budget cap is a limit, not a baseline. Only the design study supplies
// comparable amounts by version. Other net adjustments are entered on approval.
export function designDelta(versions){
  const first=evaluate(versions[0].data).best
  const last=evaluate(versions.at(-1).data).best
  if(!first||!last)return {}
  return {cost:last.cost-first.cost,days:(last.time-first.time)*7}
}
export function caseSummary(item,design,versions){
  if(item.deliveryId)return {item,title:item.description,state:item.closed?'Resuelto':'Faltan datos',status:item.closed?'ok':'missing',approved:false,reason:item.report.reason,color:item.closed?'green':'amber'}
  // Hallazgo del control del expediente: lo resuelve la evidencia de los documentos, no una aprobación de costo o plazo.
  if(item.auto){
    const resolved=item.closed&&item.report.status==='ok'
    const status=resolved?'ok':item.report.status
    return {item,title:subject(item),auto:true,actions:[],decision:null,approved:false,status,
      state:resolved?'Resuelto':item.closed?'Cerrado por el usuario':status==='blocked'?item.auto.tipo:'Faltan datos',
      reason:item.report.reason+(item.auto.fuente?.cita?' Fuente: '+item.auto.fuente.cita+'.':''),
      color:resolved?'green':status==='blocked'?'red':'amber'}
  }
  const current=versions.at(-1)
  const isDesign=design?.id===item.id
  const evaluation=isDesign?evaluate(current.data):null
  const actions=isDesign?current.actions.filter(a=>(a.revision??0)===item.history.length):item.actions||[]
  const decision=actions.at(-1)||(!isDesign&&item.approval?{...item.approval,type:'Aprobada'}:null)
  const revised=isDesign&&item.history.length>0
  const status=item.pending?'pending':isDesign&&(!revised||item.report.status==='ok')?
    !evaluation.best?'blocked':evaluation.pending.length?'missing':'ok':item.report.status
  const approved=status==='ok'&&decision?.type==='Aprobada'
  const state=item.pending?'En revisión':approved?'Aprobada':decision?.type==='Devuelta'?'Devuelta':
    decision?.type==='Consulta pendiente'?'Datos solicitados':status==='blocked'?'No viable':status==='missing'?'Faltan datos':'Por aprobar'
  const reason=item.pending?'La revisión sigue en curso.':isDesign&&(!revised||item.report.status==='ok')?evaluation.reason:item.report.reason
  return {item,title:subject(item),isDesign,evaluation,actions,decision,approved,status,state,reason,
    color:approved?'green':status==='blocked'||state==='Devuelta'?'red':state==='Por aprobar'?'blue':'amber'}
}

// A single record per current case contributes to the total. Active notices
// indicate exposure only and never contribute a second time.
export function projectReport(p,items,notices,versions){
  const design=designCase(p,items)
  const rows=items.map(c=>caseSummary(c,design,versions))
  const active=filterIncidents(notices.filter(n=>n.project===p.id&&!n.version&&!n.expediente).map(n=>incidentInfo(n,versions.at(-1).data)),'active')
  const approved=rows.filter(c=>c.approved)
  const blocked=rows.filter(c=>!c.item.closed&&(c.status==='blocked'||c.decision?.type==='Devuelta'))
  const open=rows.filter(c=>!c.item.closed)
  const waiting=rows.filter(c=>!c.approved&&(!c.item.closed||c.status==='pending'||(c.status==='ok'&&!c.item.deliveryId&&!c.auto)||c.decision))
  // Hallazgos abiertos de los agentes: son riesgos del proyecto aunque no sean alertas del monitoreo.
  const findings=open.filter(c=>c.auto)
  const high=active.filter(n=>n.priority==='Alta')
  const status=blocked.length?'Con bloqueos':!rows.length&&!active.length?'Sin evaluación':
    waiting.length||active.length?'En revisión':'Sin bloqueos registrados'
  const summary=blocked.some(c=>c.auto)?'Hay hallazgos de los agentes sin resolver. Revisa los casos marcados en rojo.':
    blocked.length?'Hay propuestas abiertas que requieren ajustes. Revisa los casos marcados en rojo.':
    high.length?'Revisa las alertas de prioridad alta antes de cerrar la evaluación.':
    waiting.length?'Quedan casos por revisar o pendientes de decisión.':
    active.length?'Quedan alertas activas por revisar.':!rows.length?'Crea un caso para evaluar el primer cambio.':
    'No quedan alertas activas ni decisiones pendientes en los casos evaluados.'
  const total=key=>{
    const values=approved.map(c=>c.decision[key]).filter(Number.isFinite)
    return {value:values.length?Math.round(values.reduce((a,b)=>a+b,0)*100)/100:null,count:values.length}
  }
  return {rows,active,findings,approved,blocked,open,waiting,high,status,summary,cost:total('cost'),days:total('days')}
}

export function limitsFor(description){
  return ownOption(description).limits.map(({need,available,unit})=>{
    const name=unit==='UF'?'UF':unit==='dia'?'días':unit==='mes'?'meses':unit+'s'
    return {label:unit==='UF'?'Costo':'Plazo',text:fmt(need)+' de '+fmt(available)+' '+name}
  })
}
