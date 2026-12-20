import {analyze,initialCases,numberOf,optionsFor} from './caseReview.js'

import {externalSources,samplesFor,addBatch} from './incidents.js'

// Synthetic incoming documents for the local demo. No external feed is connected.
export const interval=60000
// Existing notices in local storage already have these keys.
const origins={
  ...externalSources,
  access:{url:'https://obras.example/providencia/cierre-acceso-norte'},
  windows:{sender:'Camila Rojas',subject:'Cotización actualizada de ventanas para las primeras 8 viviendas'},
  crane:{url:'https://vialidad.example/desvios/puente-rio-maipo'},
  ventilation:{sender:'Tomás Fuentes',subject:'Nueva fecha de entrega de los equipos de climatización'},
  loading:{sender:'Valentina Soto',subject:'Oferta revisada para cuatro portones motorizados'},
  formwork:{url:'https://suministros.example/moldajes/retiro-reprogramado'},
  dispatch:{sender:'Diego Morales',subject:'Cambio en el plazo de despacho de materiales'}
}

export function originFor(notice){
  if(notice.caseId!=null)return {type:'case',label:notice.source}
  if(notice.origin)return notice.origin
  const origin=origins[notice.key]
  if(!origin)return {type:'other',label:notice.source}
  return {type:origin.url?'web':'email',...origin}
}

const updates=[
  {project:'p01',key:'access',source:'Programa de obras vecinas',title:'Cierre del acceso de camiones',
    finding:'Una obra vecina cerrará el acceso norte durante la semana prevista para recibir el acero.',
    impact:'La entrega se desplazaría 5 días. El programa de montaje solo tiene 2 días de margen.',
    description:'Entrega de acero por cierre del acceso norte. Se requieren 5 días y hay 2 días disponibles.',
    options:[
      ['Adelantar el despacho','Coordinar el acopio antes del cierre. La demora estimada bajaría a 1 día.','Acopio previo de acero. Se requiere 1 día y hay 2 días disponibles.'],
      ['Usar el acceso sur','Coordinar la ruta alternativa con el transportista. La maniobra ocuparía los 2 días de margen.','Despacho de acero por el acceso sur. Se requieren 2 días y hay 2 días disponibles.']
    ]},
  {project:'p03',key:'windows',source:'Actualización del proveedor',title:'Subió la cotización de ventanas',
    finding:'El proveedor actualizó a 1.450 UF la oferta para las ventanas de las primeras ocho viviendas.',
    impact:'La partida tiene 1.300 UF asignadas. La diferencia es de 150 UF y afecta el presupuesto de terminaciones.',
    description:'Ventanas del sector sur. La cotización es de 1.450 UF y el presupuesto es de 1.300 UF.'},
  {project:'p04',key:'crane',source:'Calendario de desvíos',title:'El desvío coincide con el montaje de vigas',
    finding:'El nuevo programa de desvíos ocupa la vía de ingreso de la grúa durante dos jornadas del montaje.',
    impact:'El traslado de la grúa podría tomar 3 días frente a 1 día reservado. El tramo central perdería 2 días.',
    description:'Traslado de grúa para el tramo central. Se requieren 3 días y el límite es de 1 día.',
    options:[
      ['Anticipar el traslado','Reservar la jornada previa al desvío y confirmar el ingreso con el coordinador vial.','Traslado previo al desvío. Se requiere 1 día y hay 1 día disponible.'],
      ['Cambiar la ventana de montaje','Solicitar dos días más para realizar el traslado después del desvío.','Traslado posterior al desvío. Se requieren 3 días y el límite propuesto es de 3 días.']
    ]},
  {project:'p02',key:'ventilation',source:'Programa de especialidades',title:'Cambió la entrega de los equipos de climatización',
    finding:'La nueva fecha del proveedor deja la entrega de equipos para cuatro semanas después del pedido.',
    impact:'El cierre de cielos del segundo piso está previsto en 3 semanas. La instalación quedaría una semana fuera del programa.',
    description:'Climatización del segundo piso. La entrega demora 4 semanas y el límite es de 3 semanas.'},
  {project:'p05',key:'loading',source:'Oferta de equipamiento',title:'Los portones superan el monto disponible',
    finding:'La oferta revisada para los cuatro portones incluye motorización y llega a 980 UF.',
    impact:'El presupuesto de los andenes contempla 820 UF. Faltan 160 UF para mantener este alcance.',
    description:'Portones motorizados. El costo es de 980 UF y el presupuesto es de 820 UF.'},
  {project:'p01',key:'formwork',source:'Programa de suministros',title:'Se retrasó el retiro de moldajes en otra obra',
    finding:'Los moldajes que se trasladarán desde otra obra quedarán disponibles en seis días.',
    impact:'La losa de la ampliación requiere los moldajes en cuatro días. El inicio del siguiente piso podría atrasarse dos días.',
    description:'Traslado de moldajes para la losa. Se requieren 6 días y el límite es de 4 días.'}
]

function scenario(p){
  return {project:p.id,key:'dispatch',source:'Programa de suministros',title:'Cambio en el plazo de suministro',
    finding:'En el escenario de prueba, el proveedor extendió a 12 días el despacho de materiales para '+p.name+'.',
    impact:'La planificación contempla 9 días para el despacho. La partida siguiente podría comenzar con 3 días de atraso.',
    description:'Despacho de materiales. Se requieren 12 días y el límite es de 9 días.'}
}

// Alertas que nacen de los casos de la obra (también con la API: los avisos externos los lee el agente).
export function caseEvents(projects,records){
  const events=[]
  for(const p of projects.filter(p=>p.stage!==3)){
    for(const c of records[p.id]||[]){
      if(!c.started||c.pending||c.closed||c.report?.status==='ok'||c.noticeId)continue
      events.push({id:'case-'+p.id+'-'+c.id+'-'+c.started,project:p.id,caseId:c.id,source:numberOf(c.id)+' · '+c.report.topic,
        title:c.report.status==='missing'?'Faltan antecedentes en el '+numberOf(c.id).toLowerCase():'Se detectó una restricción en el '+numberOf(c.id).toLowerCase(),
        finding:c.description,impact:c.report.reason,description:c.description})
    }
  }
  return events
}

export function entriesFor(projects,records){
  const active=projects.filter(p=>p.stage!==3)
  const ids=new Set(active.map(p=>p.id))
  const candidates=updates.filter(u=>ids.has(u.project))
  const extra=active.filter(p=>!updates.some(u=>u.project===p.id)).map(scenario)
  const events=caseEvents(active,records)
  return [...events,...extra,...candidates,...active.flatMap(p=>samplesFor(p))].map(u=>({...u,id:u.id||u.project+'-'+u.key}))
}

export function seedNotices(projects,now=Date.now()){
  const base=entriesFor(projects,{}).filter(u=>updates.some(d=>d.key===u.key)).slice(0,3)
  return {checked:now,items:base.map((u,i)=>({...u,time:now-[4,26,72][i]*60000,read:i===2}))}
}

export function scan(state,projects,records,now=Date.now()){
  const pending=entriesFor(projects,records).filter(e=>analyze(e.description).status!=='ok')
  return addBatch(state,pending,now)
}

export function inboxFor(items,projectId){
  const notices=projectId==null?items:items.filter(n=>n.project===projectId)
  return {notices,unread:notices.filter(n=>!n.read).length}
}

export function markRead(items,projectId,id){
  return items.map(n=>(projectId==null||projectId===n.project)&&(id==null||id===n.id)?{...n,read:true}:n)
}

// The sample feed predates explicit case links. Keep these examples visible
// on the matching original reports without replacing those reports on submit.
const sampleCases={access:3,formwork:3,windows:1,crane:2,ventilation:3,loading:2}
export function groupByCase(notices,project,items){
  const groups=new Map()
  for(const notice of notices){
    if(notice.project!==project.id)continue
    const linked=relatedCase(notice,project,{[project.id]:items})
    const sample=items.find(c=>c.id===sampleCases[notice.key])
    const id=linked?.id??sample?.id??null
    if(!groups.has(id))groups.set(id,[])
    groups.get(id).push(notice)
  }
  return groups
}

export function relatedCase(event,project,records){
  const rows=records[project.id]??initialCases(project)
  return rows.find(c=>c.noticeId===event.id||c.id===event.caseId)
}

export function solutions(event){
  return event.options?.map(([title,detail,draft])=>({title,detail,draft}))||optionsFor(event.description)
}
