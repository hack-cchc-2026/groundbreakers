import {template,recipient,isChange} from './catalog.js'
import {projectReport,delta} from '../study/reportData.js'
import {projectOverview} from '../study/overview.js'
import {noticeSource} from '../study/provenance.js'
import {numberOf} from '../caseReview.js'
import {date,fields,fmt} from '../study/study.js'
import {weekLabel} from '../incidents.js'

const clean=v=>String(v??'').trim()
const baseText=(p,d)=>d.profile||projectOverview(p,[],[]).description||p.request||''
export function newDelivery(ctx,type,id,now=Date.now()){
  const {p,current,d}=ctx,t=template(type)
  return {id,project:p.id,type,created:now,revision:0,version:current.id,
    to:t.group==='team'?'Oficina técnica':t.group==='dom'?'DOM de '+d.location.split(',')[0]:'',
    scope:baseText(p,d),baseScope:baseText(p,d),values:type==='extension'&&p.id==='p01'?{area:String(d.goal)}:{},
    evidence:{},extra:[],changes:[],note:'',history:[],caseId:null,stage:1}
}
export function internalRows(ctx,type){
  const {p,items,notices,versions}=ctx
  const report=projectReport(p,items.filter(c=>!c.deliveryId),notices,versions)
  if(type==='versions')return versions.map(v=>['Versión '+v.id+' · '+date(v.at),v.source+' · '+(v.changes.map(k=>fields[k]||k).join(', ')||'Datos iniciales')+' · Archivos registrados: '+(v.data.docs.join(', ')||'ninguno')])
  if(type==='risk')return report.active.length?report.active.map(n=>[n.priority+' · '+n.title,[n.category,weekLabel(n.weeks),n.impact,noticeSource(n)].join(' · ')]):[['Monitoreo','Sin alertas activas registradas.']]
  if(type==='cases')return report.rows.length?report.rows.map(r=>[numberOf(r.item.id)+' · '+r.title,[r.state,r.reason,r.decision?.by,r.decision?.note,r.approved?'Costo '+delta(r.decision.cost,'UF')+' · Plazo '+delta(r.decision.days,'days'):null].filter(Boolean).join(' · ')]):[['Casos','No hay casos de evaluación registrados.']]
  return [['Viabilidad',report.status+'. '+report.summary],['Casos de evaluación',report.open.length+' abiertos de '+report.rows.length+' · '+report.approved.length+' aprobados'],['Cambios netos aprobados',delta(report.cost.value,'UF')+' en costo · '+delta(report.days.value,'days')+' en plazo'],['Riesgos',report.active.length+' alertas activas · '+report.high.length+' de prioridad alta'],...report.blocked.map(row=>[numberOf(row.item.id)+' · '+row.title,row.reason])]
}
export function source(ctx,type){
  const {p,current,d}=ctx
  const t=template(type)
  const rows=t.group==='team'?internalRows(ctx,type):[]
  return {version:current.id,name:d.name,location:d.location,base:baseText(p,d),files:d.docs,rows}
}
export function controls(a){return [...template(a.type).checks,...a.extra]}
export function verified(check,ev){
  if(ev?.skip)return !check.required&&!!clean(ev.reason)
  return !!(ev?.file?.id&&ev.checked&&(!check.ext||new RegExp('\\.('+check.ext+')$','i').test(ev.file.name)))
}
export function issues(a){
  const t=template(a.type),result=[]
  if(!clean(a.to))result.push('Indica el destinatario.')
  if(!clean(a.scope))result.push('Describe el alcance del encargo.')
  for(const f of t.fields){
    const val=clean(a.values[f.key])
    if(!val)result.push('Completa «'+f.label+'».')
    else if(f.type==='number'&&(!Number.isFinite(Number(val))||Number(val)<=0||(!['area','extra'].includes(f.key)&&!Number.isInteger(Number(val)))))result.push('Revisa «'+f.label+'».')
  }
  if(a.type==='extension'&&Number(a.values.area)<=100)result.push('El trámite elegido requiere una ampliación mayor a 100 m².')
  for(const [x,y,hint] of [['price','sheet','Los montos del PDF y Excel difieren.'],['duration','schedule','El plazo ofertado no coincide con la carta Gantt.']]){
    if(a.values[x]&&a.values[y]&&Number(a.values[x])!==Number(a.values[y]))result.push(hint)
  }
  if(isChange(a.type)&&(!a.changes.length||a.changes.some(c=>!clean(c.code)||!clean(c.detail)||(!clean(c.before)&&c.action!=='A')||(!clean(c.after)&&c.action!=='E'))))result.push('Completa el listado de modificaciones respecto del permiso.')
  if(a.type==='control'&&!a.extra.length)result.push('Agrega al menos un requisito de las bases.')
  for(const c of controls(a))if(!verified(c,a.evidence[c.key]))result.push('Revisar respaldo · '+c.label)
  return result
}
export function stale(a,ctx){
  return a.version!==ctx.current.id||!!a.snapshot&&JSON.stringify(a.snapshot.source)!==JSON.stringify(source(ctx,a.type))
}
export function status(a,ctx){
  if(stale(a,ctx))return 'Desactualizado'
  if(a.snapshot?.approval)return 'Revisado'
  if(a.snapshot)return 'Por revisar'
  return issues(a).length?'Incompleto':'Por generar'
}
export function edit(a,patch){
  const prev=a.snapshot
  const history=prev?[{revision:prev.revision,version:prev.source.version,at:prev.at,approval:prev.approval},...a.history]:a.history
  return {...a,...patch,history,snapshot:null,stage:1}
}
export function compose(a,ctx,now=Date.now()){
  if(a.project!==ctx.p.id||a.version!==ctx.current.id)throw new Error('Actualiza la versión y comprueba el proyecto.')
  const problems=issues(a)
  if(problems.length)throw new Error(problems[0])
  const t=template(a.type),s=source(ctx,a.type)
  const sections=[['Alcance del encargo',a.scope]]
  if(t.form)sections.push(['Referencia MINVU',t.form+' · Antecedentes para revisión. Completar el formulario oficial aplicable.'])
  if(t.group==='owner')sections.push(['Objeto','Se solicita al mandante revisar la propuesta y comunicar su decisión de acuerdo con el contrato.'])
  for(const f of t.fields){
    const v=a.values[f.key]
    sections.push([f.label,f.type==='number'?fmt(Number(v)):v])
  }
  if(t.group==='bid')sections.push(['Control de oferta','Contrastar la documentación con la última versión de las bases y sus aclaraciones. Las cifras se compararon según los valores declarados.'])
  if(isChange(a.type))for(const c of a.changes)sections.push([({A:'Agregar',R:'Reemplazar',E:'Eliminar'})[c.action]+' · '+c.code,[c.action!=='A'?c.before:null,c.action!=='E'?c.after:null].filter(Boolean).join(' → ')+' · '+c.detail])
  sections.push(...s.rows)
  if(clean(a.note))sections.push(['Observaciones del equipo',a.note])
  const annexes=controls(a).map(c=>{
    const ev=a.evidence[c.key]
    return {label:c.label,reference:ev.skip?'No aplica · '+ev.reason:ev.file.name+(ev.ref?' · '+ev.ref:''),file:ev.skip?null:ev.file}
  })
  return {schema:1,id:a.id,project:a.project,revision:a.revision+1,at:now,title:t.title,group:recipient(t.group).title,to:a.to,source:s,sections,annexes,approval:null}
}
export function approve(a,ctx,by,now=Date.now()){
  if(a.project!==ctx.p.id||!a.snapshot||a.snapshot.id!==a.id||a.snapshot.project!==a.project||stale(a,ctx)||issues(a).length||!clean(by)||a.snapshot.approval)throw new Error('Vuelve a comprobar el expediente y el responsable.')
  return {...a,stage:3,snapshot:{...a.snapshot,approval:{by:clean(by),at:now}}}
}
export function refreshDelivery(a,ctx){
  const base=newDelivery(ctx,a.type,a.id)
  const previous=ctx.versions.find(v=>v.id===a.version)?.data
  const evidence=Object.fromEntries(Object.entries(a.evidence).map(([k,v])=>{
    const removed=v.file&&previous?.docs.includes(v.file.name)&&!ctx.d.docs.includes(v.file.name)
    return [k,removed||v.skip?{}:{...v,checked:false}]
  }))
  const to=template(a.type).group==='dom'&&a.to==='DOM de '+previous?.location.split(',')[0]?base.to:a.to
  const scope=a.scope===a.baseScope?base.scope:a.scope
  const values={...a.values}
  if(a.type==='extension'&&Number(values.area)===previous?.goal&&ctx.p.id==='p01')values.area=base.values.area
  return edit(a,{version:base.version,evidence,to,scope,values,baseScope:base.scope})
}
export function taskFor(a,id){
  const missing=issues(a),closed=missing.length===0
  const title=template(a.type).title
  return {id,deliveryId:a.id,description:'Antecedentes · '+title+' · '+(a.to||'Destinatario por definir'),history:[],closed,
    report:{topic:'Documentación',status:closed?'ok':'missing',reason:closed?'Antecedentes revisados.':missing.length+' controles pendientes.',steps:missing}}
}
