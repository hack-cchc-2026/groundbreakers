// Integra el Control del expediente con Casos. Cada hallazgo de los agentes es un caso con identidad estable:
// una reevaluación del mismo problema actualiza el caso; si desaparece con evidencia, se cierra; si vuelve, se
// reabre. Nunca se cierra por falta de información, por un documento retirado ni por una evaluación fallida.
import {numberOf} from './caseReview.js'

const agree={memoria:'desactualizada',ficha:'desactualizada',especificaciones:'desactualizadas'}
const docId=d=>d?.codigo||d?.archivo
const sentence=text=>String(text||'').trim().replace(/\.$/,'')
const where=f=>[f?.revision,f?.ubicacion,f?.texto?'«'+String(f.texto).trim()+'»':null].filter(Boolean).join(' · ')
// El límite se toma tal como lo redactó el agente («máximo de 16,00 m»); si no aparece, desde la cifra de la regla.
const fmtLimit=c=>String(c.detalle||'').match(/(?:máximo|mínimo) de ([^:]+?)(?::|\.?$)/)?.[1]||
  (c.limite==null?null:c.limite.toLocaleString('es-CL')+(c.unidad?' '+c.unidad:''))
const value=c=>c.valor==null?null:sentence(c.detalle.split(' frente')[0])

// Identidad estable de cada hallazgo: tipo, regla o campo y documentos involucrados (los casos ya son por proyecto).
// Un control normativo es uno por regla aunque cambie el documento que aporta el dato.
export const controlKey=c=>c.estado==='NO VERIFICABLE'?'informacion|'+c.regla:'normativa|'+c.regla
export function suggestionKey(s){
  const origin=s.origen?docId(s.origen):null
  return ['documental',docId(s),origin||'sin-rector',...(origin?[]:s.sin_rector.map(c=>c.campo).sort())].join('|')
}

// Hallazgos vigentes de una evaluación, cada uno con su clave y la condición que probaría su solución.
export function findings(evaluation){
  if(!evaluation)return []
  const out=[]
  const n=evaluation.normativa||{}
  const norm=n.norma||{}
  const fuente=norm.cita?{cita:norm.cita,url:norm.url,pagina:norm.pagina,base:norm.base}:null
  for(const c of n.controles||[]){
    const source=c.fuentes?.[0]||null
    const docs=[...new Set((c.fuentes||[]).map(f=>f.codigo||f.archivo))].sort()
    if(c.estado==='NO CUMPLE')out.push({key:controlKey(c),documentos:docs,kind:'normativa',agente:'Normativa',topic:'Normativa',
      tipo:'Incumplimiento normativo',prioridad:'Alta',status:'blocked',regla:c.regla,
      title:'Incumplimiento de '+c.nombre.toLowerCase(),
      detail:c.nombre+' en '+(n.comuna?n.comuna+', zona '+n.zona:'la zona del proyecto')+': '+sentence(c.detalle)+'.',
      documento:source,valor:value(c),permitido:fmtLimit(c),fuente,recomendaciones:[c.correccion].filter(Boolean)})
    if(c.estado==='NO VERIFICABLE')out.push({key:controlKey(c),documentos:docs,kind:'informacion',agente:'Normativa',topic:'Información',
      tipo:'Información insuficiente',prioridad:'Media',status:'missing',regla:c.regla,
      title:'Información insuficiente para verificar '+c.nombre.toLowerCase(),
      detail:sentence(c.detalle)+'. Sin ese dato no se puede confirmar ni descartar un incumplimiento.',
      documento:source,valor:null,permitido:fmtLimit(c),fuente,recomendaciones:['Completar en los documentos del proyecto: '+sentence(c.detalle).replace(/^Falta /,'')+'.']})
  }
  if(n.estado==='NO VERIFICABLE'&&!(n.controles||[]).length)out.push({key:'informacion|norma',kind:'informacion',agente:'Normativa',topic:'Información',
    tipo:'Información insuficiente',prioridad:'Media',status:'missing',regla:'norma',
    title:'Norma aplicable sin verificar',detail:sentence(n.resumen)+'.',documento:null,valor:null,permitido:null,fuente:null,
    recomendaciones:['Confirmar la comuna y la zona del plan regulador en los documentos, o cargar la norma de esa zona en la base de conocimiento.']})
  const types=Object.fromEntries((evaluation.documentos||[]).map(d=>[d.archivo,d]))
  for(const s of evaluation.discrepancias||[]){
    const doc=types[s.documento]||{}
    const fields=s.cambios.filter(c=>!['revision','referencia'].includes(c.campo))
    const first=fields[0]||s.cambios[0]
    const origin=s.origen?docId(s.origen):null
    const label=(doc.tipo_nombre||'Documento')+' '+(agree[doc.tipo]||'desactualizado')
    out.push({key:suggestionKey(s),
      kind:'documental',agente:s.agente,topic:s.agente==='Costos'?'Costos':s.agente==='Plazos'?'Plazos':'Documentos',
      tipo:origin?'Inconsistencia entre documentos':'Datos contradictorios sin documento rector',prioridad:origin?'Alta':'Media',status:origin?'blocked':'missing',
      title:origin?label:'Datos contradictorios en '+docId(s),detail:sentence(s.descripcion)+'.',documentos:[docId(s),origin].filter(Boolean),
      documento:first?{archivo:s.documento,codigo:s.codigo,revision:s.revision,ubicacion:first.ubicacion,texto:first.texto_actual}:{archivo:s.documento,codigo:s.codigo,revision:s.revision},
      valor:first?.valor_actual||s.sin_rector[0]?.valor_actual||null,permitido:first?.valor_propuesto||null,fuente:s.origen?{documento:origin,revision:s.origen.revision}:null,
      recomendaciones:[...s.cambios.map(c=>'Cambiar '+c.nombre.toLowerCase()+' de '+c.valor_actual+' a '+c.valor_propuesto+' ('+c.ubicacion+'). '+c.motivo),
        ...s.sin_rector.map(c=>c.nombre+': '+c.valor_actual+' en '+c.ubicacion+'. '+c.motivo),s.edicion].filter(Boolean),
      sugerencia:s.id,cambios:s.cambios})
  }
  return out
}

// Evidencia de que un hallazgo ausente se resolvió. Sin evidencia, el caso sigue abierto.
function resolution(auto,evaluation){
  const controls=evaluation.normativa?.controles||[]
  const control=controls.find(c=>c.regla===auto.regla)
  if(auto.kind==='normativa'&&control?.estado==='CUMPLE')
    return 'Resuelto con '+(control.fuentes?.[0]?.codigo||control.fuentes?.[0]?.archivo||'los documentos')+(control.fuentes?.[0]?.revision?' '+control.fuentes[0].revision:'')+': '+sentence(control.detalle)+'.'
  if(auto.kind==='informacion'&&auto.regla==='norma'&&controls.length)return 'La norma de la zona ya se puede verificar.'
  if(auto.kind==='informacion'&&control&&control.estado!=='NO VERIFICABLE')return 'El dato faltante ya está en los documentos ('+control.estado+').'
  if(auto.kind==='documental'){
    const present=new Set((evaluation.documentos||[]).flatMap(d=>[d.codigo,d.archivo].filter(Boolean)))
    if(auto.documentos?.length&&auto.documentos.every(d=>present.has(d))){
      const doc=(evaluation.documentos||[]).find(d=>docId(d)===auto.documentos[0])
      return 'Los documentos coinciden: '+auto.documentos[0]+(doc?.revision?' '+doc.revision:'')+' ya no difiere de '+(auto.documentos[1]||'los demás documentos')+'.'
    }
  }
  return null
}

const describe=f=>f.title+'. '+f.detail
function snapshot(item){return {description:item.description,report:item.report,at:item.auto?.actualizado}}
function caseFrom(f,id,ctx){
  return {id,source:'expediente',description:describe(f),closed:false,history:[],started:ctx.at,
    evidence:f.documento?{archivo:f.documento.archivo||'Documentos del proyecto',ubicacion:where(f.documento)||'—'}:undefined,
    report:{status:f.status,topic:f.topic,reason:f.detail,steps:f.recomendaciones},
    auto:{key:f.key,kind:f.kind,tipo:f.tipo,agente:f.agente,prioridad:f.prioridad,regla:f.regla,documentos:f.documentos,
      proyecto:ctx.project,version:ctx.version,documento:f.documento,valor:f.valor,permitido:f.permitido,fuente:f.fuente,
      recomendaciones:f.recomendaciones,sugerencia:f.sugerencia,detectado:ctx.at,actualizado:ctx.at,
      eventos:[{at:ctx.at,tipo:'abierto',version:ctx.version,detalle:'Detectado por el agente de '+f.agente+'.'}]}}
}
const same=(item,f)=>item.description===describe(f)&&JSON.stringify(item.report.steps)===JSON.stringify(f.recomendaciones)&&item.auto.sugerencia===f.sugerencia

/**
 * Concilia los casos con una evaluación completa. Devuelve los casos y los eventos (abierto, actualizado,
 * cerrado, reabierto) para las notificaciones. Es idempotente: la misma evaluación no produce cambios.
 */
export function syncCases(items,evaluation,{project,version,at=Date.now()}){
  if(!evaluation?.estado)return {items,events:[]}
  const ctx={project,version,at}
  const current=findings(evaluation)
  const byKey=new Map(items.filter(c=>c.auto).map(c=>[c.auto.key,c]))
  const events=[]
  let next=[...items]
  let nextId=Math.max(0,...items.map(c=>Number(c.id)||0))+1
  const replace=item=>{next=next.map(c=>c.id===item.id?item:c)}
  // Un caso que perdió su vínculo con el hallazgo (por ejemplo, al reescribirse con una propuesta) se recupera
  // solo con evidencia inequívoca: un único caso sin vínculo cuya descripción o historial es exactamente la del hallazgo.
  for(const f of current){
    if(byKey.has(f.key))continue
    const text=describe(f)
    const lost=next.filter(c=>!c.auto&&!c.deliveryId&&[c.description,...(c.history||[]).map(h=>h.description)].includes(text))
    if(lost.length!==1)continue
    const [item]=lost
    const fresh=caseFrom(f,item.id,ctx)
    const proposals=item.description!==text?[{at:item.started||at,texto:item.description,autor:item.author||'Usuario',intencion:'registrada',
      estado:item.report?.status,respuesta:'Propuesta registrada antes de recuperar el vínculo con el expediente.'}]:[]
    const restored={...item,source:'expediente',description:text,report:fresh.report,evidence:fresh.evidence,pending:false,
      history:(item.history||[]).filter(h=>h.description!==text),proposals:[...(item.proposals||[]),...proposals],
      auto:{...fresh.auto,eventos:[...fresh.auto.eventos,{at,tipo:'vinculado',version,detalle:'Se recuperó su vínculo con el hallazgo del expediente.'}]}}
    replace(restored)
    byKey.set(f.key,restored)
    events.push({tipo:'vinculado',item:restored})
  }
  for(const f of current){
    const item=byKey.get(f.key)
    if(!item){
      const created=caseFrom(f,nextId++,ctx)
      next=[created,...next]
      events.push({tipo:'abierto',item:created})
      continue
    }
    // Un caso cerrado por el agente vuelve a abrirse; uno cerrado por una persona respeta esa decisión.
    const reopen=item.closed&&item.auto.cerradoPor==='agente'
    if(same(item,f)&&!reopen)continue
    const fresh=caseFrom(f,item.id,ctx)
    const tipo=reopen?'reabierto':'actualizado'
    const updated={...item,description:fresh.description,report:fresh.report,evidence:fresh.evidence,
      closed:reopen?false:item.closed,history:same(item,f)?item.history:[snapshot(item),...item.history],
      auto:{...item.auto,...fresh.auto,detectado:item.auto.detectado,cerradoPor:reopen?null:item.auto.cerradoPor,resolucion:reopen?null:item.auto.resolucion,
        eventos:[...item.auto.eventos,{at,tipo,version,detalle:reopen?'El problema volvió a aparecer.':'Cambió la evidencia: '+f.detail}]}}
    replace(updated)
    events.push({tipo,item:updated})
  }
  const keys=new Set(current.map(f=>f.key))
  for(const item of next){
    if(!item.auto||item.closed||keys.has(item.auto.key))continue
    const proof=resolution(item.auto,evaluation)
    if(!proof)continue
    const closed={...item,closed:true,history:[snapshot(item),...item.history],
      report:{...item.report,status:'ok',reason:proof,steps:[]},
      auto:{...item.auto,cerradoPor:'agente',resolucion:{at,version,detalle:proof},actualizado:at,
        eventos:[...item.auto.eventos,{at,tipo:'cerrado',version,detalle:proof}]}}
    replace(closed)
    events.push({tipo:'cerrado',item:closed})
  }
  return {items:events.length?next:items,events}
}

// Registro de una acción manual sobre un caso automático (cerrar o reabrir desde Casos).
export function manualToggle(item,at=Date.now()){
  if(!item.auto)return {...item,closed:!item.closed}
  const closed=!item.closed
  return {...item,closed,auto:{...item.auto,cerradoPor:closed?'usuario':null,
    eventos:[...item.auto.eventos,{at,tipo:closed?'cerrado':'reabierto',detalle:closed?'Cerrado por el usuario.':'Reabierto por el usuario.'}]}}
}

const titles={abierto:'abierto',cerrado:'cerrado: resuelto',reabierto:'reabierto',actualizado:'actualizado'}
// Notificación del caso: va ligada al caso (caseId) y marcada como del expediente, así no se cuenta como una alerta aparte.
export function caseNotices(project,events,{version,at=Date.now()}){
  return events.filter(e=>['abierto','cerrado','reabierto'].includes(e.tipo)).map(({tipo,item})=>({
    id:'expediente-'+project.id+'-'+item.id+'-'+tipo+'-'+at,project:project.id,expediente:true,studyVersion:version,caseId:item.id,time:at,read:false,
    source:'Control del expediente · Agente de '+item.auto.agente,
    title:numberOf(item.id)+' '+titles[tipo]+' · '+item.description.split(/\.(?:\s|$)/)[0],
    finding:item.report.reason,impact:'Prioridad '+item.auto.prioridad+' · '+item.auto.tipo,
    description:item.report.reason}))
}

// Caso asociado a un hallazgo del panel de Control, para el botón «Ver caso».
export const caseFor=(items,key)=>items.find(c=>c.auto?.key===key)
