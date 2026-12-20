// View models for the offline demonstration. No uploaded document is parsed.
export const fmt=n=>new Intl.NumberFormat('es-CL',{maximumFractionDigits:2}).format(n)
export const uf=n=>fmt(n)+' UF'
export const pct=n=>n.toLocaleString('es-CL',{minimumFractionDigits:2,maximumFractionDigits:2})+' %'
export const date=t=>new Date(t).toLocaleString('es-CL',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
export const checks={
  plan:'Plano de especialidades disponible',
  engineering:'Estructura y redes revisadas',
  rules:'Condiciones del predio verificadas',
  storage:'Espacio de acopio confirmado'
}
export const fields={
  name:'Nombre del proyecto',profile:'Descripción de la obra',location:'Ubicación',stage:'Etapa',brief:'Solicitud del mandante',
  goal:'Superficie adicional (m²)',deadline:'Plazo máximo (semanas)',sale:'Precio de venta (UF)',floor:'Margen mínimo (%)',
  base:'Costo base de B (UF)',duration:'Duración de B (semanas)',levels:'Pisos de B',plate:'Área por piso de B (m²)',
  height:'Altura máxima (m)',maxLevels:'Pisos permitidos',extra:'Costo de acopio (UF)',closure:'Cierre vial',start:'Desde la semana',end:'Hasta la semana',
  strategy:'Logística',docs:'Documentos',fingerprint:'Contenido de los documentos',custom:'Diseño propio',baseArea:'Superficie existente (m²)',declaredHeight:'Altura declarada (m)',declaredLevels:'Pisos declarados',...checks
}
// Dato extraído de los documentos del proyecto, si existe. Los proyectos importados no usan cifras de la demo.
const extracted=(p,key)=>{const v=p.ficha?.campos?.[key]?.valor;return Number.isFinite(v)&&v>0?v:null}
const ruleLimit=(p,rule)=>p.expediente?.actual?.normativa?.controles?.find(c=>c.regla===rule)?.limite??null
export function seedStudy(p,now=Date.now()){
  const demo=p.id==='p01'
  const [base,duration]=({p02:[2300,3],p03:[1250,5],p04:[3000,4],p05:[820,3],p06:[6400,6]})[p.id]||[17500,6]
  const levels=extracted(p,'pisos'),plate=extracted(p,'superficie_planta_m2'),total=extracted(p,'superficie_total_m2')
  const imported=!demo&&Boolean(p.ficha?.campos)
  const meta=p.ficha?.cambio?.meta_m2?.valor
  const data={name:p.name,location:p.location,stage:p.stage,brief:demo?'Ampliar el edificio de cuatro pisos sin superar el plazo ni bajar del margen acordado.':p.request||'Comparar propuestas de ampliación para esta obra.',
    goal:imported?(Number.isFinite(meta)?meta:0):800,deadline:demo?8:duration+2,sale:demo?21000:Math.ceil(base*1.25),floor:15,base,duration,
    levels:levels??5,plate:plate??480,height:ruleLimit(p,'altura')??16,maxLevels:ruleLimit(p,'pisos')??5,closure:false,start:3,end:4,extra:300,strategy:'early',
    plan:demo,engineering:false,rules:false,storage:false,docs:p.documents||[],custom:null,
    ...(imported?{baseArea:total??(levels&&plate?levels*plate:1600),declaredHeight:extracted(p,'altura_m'),declaredLevels:levels}:{})}
  const initial={id:1,at:now-(demo?3600000:0),source:'Evaluación inicial',data,changes:Object.keys(data),actions:[]}
  return demo?[initial,version(initial,{...data,closure:true},'Aviso vial · Acceso norte',now)]:[initial]
}
export function version(prior,data,source,at=Date.now()){
  const before=prior.data
  const changed=keys=>keys.some(k=>JSON.stringify(before[k])!==JSON.stringify(data[k]))
  const newDesign=evaluate(before).focus.id!==evaluate(data).focus.id
  const technical=newDesign||changed(['levels','plate','location','goal','brief','custom','docs'])
  if(technical) data={...data,rules:false,engineering:false,storage:false}
  if(changed(['height','maxLevels'])) data={...data,rules:false}
  if(!data.plan) data={...data,engineering:false}
  const changes=Object.keys(data).filter(key=>JSON.stringify(prior.data[key])!==JSON.stringify(data[key]))
  return {id:prior.id+1,at,source,data,changes,newDesign,actions:[]}
}
export const deliveryWeeks=[3,4]
export const closedIn=(d,n)=>d.closure&&n>=d.start&&n<=d.end
export const blockedDeliveries=d=>deliveryWeeks.filter(n=>closedIn(d,n))
export const overlap=d=>blockedDeliveries(d).length>0
export const maxCost=d=>Math.round(d.sale*(100-d.floor))/100
export function metrics(d,cost,time){
  const margin=100*(d.sale-cost)/d.sale
  const room=Math.round((maxCost(d)-cost)*100)/100
  return {cost,time,margin,room,economy:room<0?'Bajo el mínimo':room===0?'En el límite':'Sobre el mínimo'}
}
export function logistics(d){
  return [
    {id:'normal',label:'Sin cierre',...metrics(d,d.base,d.duration)},
    {id:'wait',label:'Esperar el desvío',...metrics(d,d.base+600,d.duration+3)},
    {id:'early',label:'Anticipar y acopiar',...metrics(d,d.base+d.extra,d.duration+1)}
  ]
}
export const logisticsFor=d=>logistics(d).find(r=>r.id===(overlap(d)?d.strategy:'normal'))
export const geometry=d=>[
  {id:'A',label:'Dos pisos más',levels:6,plate:400,base:Math.round(d.base*16/17.5),duration:d.duration+2},
  {id:'B',label:'Piso y planta ampliada',levels:d.levels,plate:d.plate,base:d.base,duration:d.duration},
  {id:'C',label:'Redistribución',levels:4,plate:400,base:Math.round(d.base*12/17.5),duration:Math.max(1,d.duration-1)},
  {id:'D',label:'Ampliación horizontal',levels:4,plate:600,base:Math.round(d.base*19/17.5),duration:d.duration+3},
  ...(d.custom?[{...d.custom,id:'E'}]:[])
]
export function scenarios(d){
  return geometry(d).map(o=>{
    const area=o.levels*o.plate-(d.baseArea??1600)
    // La altura declarada manda. Sin ella se estima con la altura media de piso del proyecto o, en la demo, 3 m.
    const storey=d.declaredHeight&&d.declaredLevels?d.declaredHeight/d.declaredLevels:3
    const height=d.declaredHeight&&o.id==='B'&&o.levels===d.declaredLevels?d.declaredHeight:Math.round(o.levels*storey*100)/100
    const m=o.id==='B'?logisticsFor(d):metrics(d,o.base,o.duration)
    const reasons=[]
    if(o.levels>d.maxLevels||height>d.height)reasons.push('Excede la altura o los pisos permitidos')
    if(area<d.goal)reasons.push('Faltan '+fmt(d.goal-area)+' m²')
    if(m.time>d.deadline)reasons.push('Excede el plazo')
    if(m.room<0)reasons.push('Margen bajo el mínimo')
    return {...o,...m,id:o.id,label:o.label,area,height,reasons}
  })
}
export function evaluate(d){
  const options=scenarios(d)
  const ranked=options.filter(o=>!o.reasons.length).sort((a,b)=>b.margin-a.margin||a.time-b.time)
  const best=ranked[0]
  const focus=best||options[1]
  const required=['plan','engineering','rules']
  if(focus.id==='B'&&overlap(d)&&d.strategy==='early')required.push('storage')
  const pending=required.filter(k=>!d[k])
  const status=!best?'Requiere ajustes':pending.length?'En revisión':focus.room===0?'En el límite':'Para aprobar'
  const reason=!best?'Ningún diseño cumple todos los límites. Ajusta el diseño o solicita nuevas condiciones.':
    'La opción '+best.id+' suma '+fmt(best.area)+' m² en '+best.time+' semanas. '+(pending.length?'Falta confirmar '+pending.length+(pending.length===1?' antecedente.':' antecedentes.'):'Cumple los controles registrados.')
  return {best,focus,options,ranked,pending,required,status,reason}
}

export const roles=['Match','Arquitectura','Ingeniería','Normativa','Costos','Plazos','Orquestador']
export const edges=[[0,2],[1,2],[1,3],[2,4],[2,5],[3,6],[4,6],[5,6]]
const starts={
  name:[6],stage:[6],location:[0,3],goal:[0,1],brief:[0,1],levels:[0,1],plate:[0,1],custom:[0,1],
  plan:[2],engineering:[2],rules:[3],height:[3],maxLevels:[3],docs:[0,1],fingerprint:[1,2,3],
  sale:[4],floor:[4],base:[4],extra:[4],duration:[5],deadline:[5],start:[4,5],end:[4,5],closure:[4,5],strategy:[4,5],storage:[5]
}
export function affected(keys,newDesign=false){
  if(newDesign)return roles.map(()=>true)
  const included=new Set(keys.flatMap(k=>starts[k]||[6]))
  for(const [a,b] of edges)if(included.has(a))included.add(b)
  return roles.map((_,i)=>included.has(i))
}
export function traces(p,v){
  const d=v.data,r=evaluate(d),o=r.focus
  const active=affected(v.changes,v.newDesign)
  const ref=p.id==='p01'
  const lines=[
    [ref?'7 de 10 obras tuvieron ajustes sanitarios. Revisar las bajadas.':'No hay comparables verificados para esta simulación.',ref?'Historial H01–H10':'Referencias del proyecto','match'],
    ['El diseño '+o.id+' propone '+o.levels+' pisos de '+fmt(o.plate)+' m². Aporta '+fmt(o.area)+' m² sobre la base de 1.600 m².','ARQ-01 · Lámina 1','alternatives'],
    [!d.plan?'Falta el plano de especialidades. Solicitar cotas de conexión.':!d.engineering?'Confirmar estructura y compatibilidad de redes antes de validar.':'Revisión de estructura y redes registrada.','SAN-02 · Especialidades','docs'],
    ['Máximo de '+d.maxLevels+' pisos y '+d.height+' m. '+r.options.filter(a=>a.height>d.height||a.levels>d.maxLevels).map(a=>a.id+' excede el límite.').join(' ')+(d.rules?' Condiciones verificadas.':' Falta validar las condiciones del predio.'),ref?'EA5 · Art. 4.3.11 · Escenario de ejemplo':'Restricciones del ejercicio','docs'],
    [uf(o.cost)+' de costo sobre una venta de '+uf(d.sale)+'. Margen de '+pct(o.margin)+'. '+o.economy+'.','Oferta.xlsx · C12 y C18','alternatives'],
    [o.time+' semanas frente a '+d.deadline+' disponibles. '+(overlap(d)?'El cierre interfiere con las entregas de B.':'El acceso está libre durante la entrega.'),'Programa.mpp · Hito 03','monitor'],
    [r.reason+' '+r.status+'.','Informe · V'+v.id,'report']
  ]
  return lines.map(([text,source,page],i)=>({role:roles[i],active:active[i],text,source,page}))
}
export function reviewAlert(p,v){
  const d=v.data,r=evaluate(d),m=r.focus
  const source=v.source+' · V'+v.id
  return {id:'revision-'+p.id+'-'+v.id,project:p.id,version:v.id,time:v.at,read:false,source,
    title:'V'+v.id+' · '+(!r.best?'Se requiere otra alternativa':m.room===0?'Se alcanzó el margen mínimo':v.source),
    finding:'Cambio en '+v.changes.map(k=>fields[k]).join(', ')+'. '+r.reason,
    impact:'Opción '+m.id+' · '+uf(m.cost)+' · '+m.time+' semanas · '+pct(m.margin)+' de margen. '+m.economy+'.',
    description:'Costo de '+uf(m.cost)+' y presupuesto de '+uf(Math.floor(maxCost(d)))+'. Duración de '+m.time+' semanas y plazo máximo de '+d.deadline+' semanas.'}
}
