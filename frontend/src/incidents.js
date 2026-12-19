// Fixtures for the local demonstration. Weeks refer to the project's sample schedule.
export const externalSources={
  steel:{sender:'Javiera Ríos',subject:'Actualización de oferta de acero para la estructura'},
  permit:{url:'https://permisos.example/expedientes/observaciones-214'},
  change:{sender:'María Paz Díaz',subject:'Solicitud de ajuste al plano de acceso principal'},
  weather:{url:'https://clima.example/pronostico/lluvias-intensas'},
  equipment:{sender:'Claudio Vera',subject:'Equipo de izaje reservado en otra obra'},
  electric:{sender:'Andrea Vera',subject:'Nueva revisión de planos eléctricos'},
  inspection:{url:'https://inspecciones.example/calendario/visitas'},
  concrete:{sender:'Pablo Moreno',subject:'Nueva cotización de hormigón y bombeo'}
}

const scenarios=[
  {key:'steel',category:'Costos',priority:'Alta',weeks:[3,4],source:'Proveedor de acero',title:'Subió el precio del acero',
    finding:'El proveedor actualizó la cotización de las barras de refuerzo de 2.400 a 2.580 UF.',
    impact:'La partida supera el presupuesto en 180 UF. La compra aún no está confirmada.',
    description:'Compra de acero. El costo es de 2.580 UF y el presupuesto es de 2.400 UF.',
    options:[
      ['Cotizar con otro proveedor','Comparar una oferta de 2.380 UF y confirmar la misma especificación.','Acero equivalente de otro proveedor. El costo es de 2.380 UF y el presupuesto es de 2.400 UF.'],
      ['Negociar el volumen','Consolidar los pedidos para pedir una rebaja de 180 UF.','Compra conjunta de acero. El costo es de 2.400 UF y el presupuesto es de 2.400 UF.']
    ]},
  {key:'permit',category:'Permisos',priority:'Alta',weeks:[2,3],source:'Portal de permisos',title:'Observación pendiente en el permiso',
    finding:'La ficha del expediente indica que falta la lámina actualizada de accesos.',
    impact:'El inicio de las partidas sujetas al permiso queda condicionado a la respuesta del revisor.',
    description:'Permiso pendiente por falta de la lámina de accesos. La revisión demora 7 días y hay 4 días disponibles.',
    options:[
      ['Completar el expediente','Solicitar la lámina y confirmar la respuesta antes de liberar la partida.','Entrega de lámina actualizada. Permiso pendiente. Se requieren 3 días y hay 4 días disponibles.'],
      ['Adelantar tareas independientes','Revisar con la oficina técnica qué tareas se pueden adelantar mientras se espera.','Reprogramación de tareas independientes. Permiso pendiente. Se requieren 7 días y hay 8 días disponibles.']
    ]},
  {key:'change',category:'Diseño',priority:'Media',weeks:[4,5],source:'Solicitud del mandante',title:'El mandante solicita cambiar el acceso',
    finding:'El mandante pidió mover la entrada principal y actualizar el plano de circulación.',
    impact:'La coordinación de planos requiere cinco días. Quedan tres antes del envío a revisión.',
    description:'Actualización de los planos de acceso. Se requieren 5 días y hay 3 días disponibles.',
    options:[
      ['Coordinar en paralelo','Revisar arquitectura y especialidades en una misma sesión.','Revisión paralela de los planos de acceso. Se requieren 3 días y hay 3 días disponibles.'],
      ['Dividir la entrega','Solicitar al mandante una entrega parcial y dos días para el plano definitivo.','Entrega parcial del plano de acceso. Se requieren 5 días y el límite propuesto es de 5 días.']
    ]},
  {key:'weather',category:'Clima',priority:'Media',weeks:[4],source:'Pronóstico local',title:'Lluvia prevista durante trabajos exteriores',
    finding:'El pronóstico de ejemplo anticipa lluvias intensas durante tres jornadas de trabajo exterior.',
    impact:'El programa reserva un día de holgura. Si se suspenden las tres jornadas, faltarían dos días.',
    description:'Suspensión de faenas exteriores por lluvia. Se requieren 3 días y hay 1 día disponible.',
    options:[
      ['Intercambiar partidas','Evaluar el avance de tareas interiores durante dos jornadas de lluvia.','Reordenar las partidas interiores. Se requiere 1 día y hay 1 día disponible.'],
      ['Reprogramar la faena','Pedir al mandante dos días adicionales y revisar el pronóstico antes de retomar.','Ajustar el calendario de exteriores. Se requieren 3 días y el plazo propuesto es de 3 días.']
    ]},
  {key:'equipment',category:'Recursos',priority:'Alta',weeks:[5,6],source:'Coordinación de equipos',title:'La grúa está reservada en otra obra',
    finding:'La central de equipos confirmó una reserva simultánea de la grúa asignada al montaje.',
    impact:'La grúa quedará disponible en seis días y el montaje debe comenzar en dos.',
    description:'Liberación de la grúa compartida. Se requieren 6 días y hay 2 días disponibles.'},
  {key:'electric',category:'Diseño',priority:'Alta',weeks:[3],source:'Equipo de especialidades',title:'Cruce entre bandeja eléctrica y ducto',
    finding:'El coordinador informó una interferencia entre el nuevo recorrido eléctrico y un ducto en la lámina de instalaciones.',
    impact:'El equipo debe revisar ambos trazados antes de liberar la instalación.',
    description:'Interferencia entre bandeja eléctrica y ducto de ventilación en la lámina de instalaciones.'},
  {key:'inspection',category:'Permisos',priority:'Media',weeks:[6],source:'Agenda de inspecciones',title:'La inspección cambió de fecha',
    finding:'La agenda de inspección movió la visita a la próxima semana.',
    impact:'La recepción de la partida podría superar en dos días la fecha prevista.',
    description:'Nueva fecha de visita. Se requieren 5 días y hay 3 días disponibles.'},
  {key:'concrete',category:'Costos',priority:'Media',weeks:[2,3],source:'Proveedor de hormigón',title:'El bombeo se cotizó por separado',
    finding:'El proveedor actualizó el precio del suministro e incorporó el servicio de bombeo.',
    impact:'La partida sube de 900 a 970 UF. Faltan 70 UF para cubrir la oferta.',
    description:'Suministro de hormigón y bombeo. El costo es de 970 UF y el presupuesto es de 900 UF.'}
]
const initial={
  p01:['steel','permit','change','weather'],
  p02:['electric','inspection'],
  p03:['weather','change'],
  p04:['steel','weather'],
  p05:['equipment','permit']
}
export function samplesFor(p,optional=false){
  if(p.stage===3)return []
  const base=initial[p.id]||['weather','change']
  return scenarios.filter(s=>base.includes(s.key)!==optional).map(s=>({...s,project:p.id,id:p.id+'-'+s.key}))
}

const legacy={
  access:['Logística','Alta',[3,4]],formwork:['Recursos','Media',[4]],
  windows:['Costos','Alta',[3]],loading:['Costos','Media',[5]],
  crane:['Logística','Alta',[3,4]],ventilation:['Suministros','Alta',[2,3]],dispatch:['Suministros','Media',[2]]
}
export function incidentInfo(n,d){
  const [category,priority,weeks]=legacy[n.key]||[n.category||'Casos',n.priority||'Media',n.weeks||[]]
  if(n.key!=='access'||!d)return {...n,category,priority,weeks}
  const dates=d.closure?Array.from({length:8},(_,i)=>i+1).filter(i=>i>=d.start&&i<=d.end):[]
  const clash=dates.filter(w=>w===3||w===4)
  const effect=clash.length?'El cierre coincide con la entrega de acero en '+(clash.length===1?'la ':'las ')+weekLabel(clash).toLowerCase()+'.':'El escenario vigente deja libres las entregas de acero de las semanas 3 y 4.'
  return {...n,category,priority:clash.length?priority:'Media',weeks:dates,impact:effect,
    finding:d.closure?'Una obra vecina tiene previsto cerrar el acceso norte. '+weekLabel(dates)+' del programa actual.':'El cierre está desactivado en la simulación vigente.'}
}
export function weekLabel(weeks){
  return weeks.length===0?'Sin fecha':weeks.length===1?'Semana '+weeks[0]:'Semanas '+weeks[0]+'–'+weeks.at(-1)
}
export function filterIncidents(events,view,category='',week=null){
  return events.filter(n=>(view==='all'||(view==='resolved'?!!n.resolvedAt:!n.resolvedAt))&&
    (!category||n.category===category)&&(!week||n.weeks.includes(week)))
    .sort((a,b)=>Number(!!a.resolvedAt)-Number(!!b.resolvedAt)||Number(b.priority==='Alta')-Number(a.priority==='Alta')||b.time-a.time)
}
export function busiestWeeks(events){
  const counts=new Map()
  for(const n of events)if(!n.resolvedAt)for(const w of n.weeks)counts.set(w,1+(counts.get(w)||0))
  return [...counts].filter(([,count])=>count>1).sort(([a],[b])=>a-b)
}
export function toggleIncident(items,project,id,now=Date.now()){
  return items.map(n=>n.project===project&&n.id===id?{...n,read:true,resolvedAt:n.resolvedAt?null:now}:n)
}
export function addBatch(state,entries,now=Date.now()){
  const known=new Set(state.items.map(e=>e.id))
  const added=[]
  for(const entry of entries){
    if(known.has(entry.id))continue
    known.add(entry.id)
    added.push({...entry,time:now,read:false})
  }
  return {...state,checked:now,items:added.length?[...added,...state.items]:state.items}
}
