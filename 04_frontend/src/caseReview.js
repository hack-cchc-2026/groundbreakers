import {normalize} from './projectData.js'

// Casos ficticios de cada proyecto. Las mismas reglas se usan para los ejemplos
// y para los casos que se crean desde el panel.
const samples = {
  p01: [
    'Ampliación de 800 m². Sin acopio previo, la obra requiere 9 semanas y el límite es de 8 semanas.',
    'Cruce de la red sanitaria con una viga en el segundo piso.',
    'Compra anticipada de materiales. El costo es de 17.800 UF y el presupuesto es de 17.850 UF.'
  ],
  p02: [
    'Interferencia entre climatización y bandejas eléctricas en el segundo piso.',
    'Cotización pendiente del sistema de climatización.',
    'Coordinación de especialidades. Se requieren 2 semanas y hay 3 semanas disponibles.'
  ],
  p03: [
    'Despacho de ventanas del sector sur. La entrega demora 7 semanas y el límite es de 6 semanas.',
    'Ventanas de la primera etapa. La cotización es de 1.250 UF y el presupuesto es de 1.300 UF.'
  ],
  p04: [
    'Montaje de vigas con el acceso de la grúa bloqueado.',
    'Desvío temporal. Se requieren 4 semanas y se dispone de 5 semanas.'
  ],
  p05: [
    'Compra de cuatro portones. La cotización es de 950 UF y el presupuesto es de 820 UF.',
    'Revisión de la oferta. Se requieren 8 días y quedan 10 días.'
  ],
  p06: [
    'Costo final de las dos torres. El costo fue de 162.800 UF y el presupuesto era de 165.000 UF.',
    'Entrega de oficinas. La obra tomó 18 meses y el plazo máximo era de 18 meses.'
  ]
}
export const outcomes={ok:'Viable',blocked:'No viable',missing:'Faltan datos',pending:'En revisión'}
export const duration=6600
export const numberOf=id=>'Caso '+String(id).padStart(3,'0')

const format=n=>new Intl.NumberFormat('es-CL',{maximumFractionDigits:3}).format(n)
const amount=(n,unit)=>format(n)+' '+(unit==='UF'?'UF':unit==='mes'?(n===1?'mes':'meses'):(unit==='dia'?'día':unit)+(n===1?'':'s'))

function compare(text,unit,values){
  const cost=unit==='UF'
  const first=text.slice(Math.max(0,values[0].index-45),values[0].index).split(/[.,;] /).pop()
  const second=text.slice(values[0].index+values[0][0].length,values[1].index)
  const after=text.slice(values[1].index+values[1][0].length).trimStart()
  const limit=cost?/presupuesto|tope|limite|maximo|disponibl/ : /limite|maximo|tope|disponibl|quedan|dispone|plazo de entrega/
  const parse=match=>Number(match[1].replaceAll('.','').replace(',','.'))
  let [need,available]=values.map(parse)
  const request=/requiere|necesit|costo|cuesta|cotizacion|demora|estimad|duracion/
  const availableFirst=/^\s*disponibles?\b/.test(second)||/tenemos|contamos con/.test(first)
  const reversed=availableFirst||(limit.test(first)&&!request.test(first))||request.test(second)
  const swap=reversed&&!limit.test(second.replace(/^\s*disponibles?/,''))&&!/^disponibles?\b/.test(after)
  if(swap) [need,available]=[available,need]
  const comparison={need,available,unit,swap}
  const delta=Math.round((need-available)*1000)/1000
  const topic=cost?'Presupuesto':'Plazo'
  const reason=amount(need,unit)+(cost?' de costo frente a ':' de trabajo frente a ')+amount(available,unit)+' disponibles.'
  if(delta>0)return {topic,status:'blocked',reason,comparison,
    steps:cost?['Reducir la cotización en '+amount(delta,unit)+' o más.','Si se mantiene el alcance, solicitar aprobación para ajustar el presupuesto.']:
      ['Reprogramar las partidas para recuperar '+amount(delta,unit)+'.','Si el plazo se mantiene, proponer una entrega por etapas al mandante.']}
  const room=delta===0?'Sin holgura.':(delta===-1?'Queda ':'Quedan ')+amount(-delta,unit)+' de margen.'
  return {topic,status:'ok',comparison,reason:reason+' '+room,
    steps:cost?['Confirmar que la cotización incluya todas las partidas antes de aprobar la compra.']:
      ['Confirmar las fechas con los responsables y registrar los hitos en la carta Gantt.']}
}

function measurements(text){
  const measured=text.replace(/\buf\s*([\d.,]+\d|\d)/g,'$1 uf')
  const units=new Map()
  for(const m of measured.matchAll(/(\d[\d.]*\d|\d)(?:\b)\s*(uf|semanas?|dias?|meses|mes|horas?)\b/g)){
    const key=m[2]==='uf'?'UF':m[2].replace(/^meses$/,'mes').replace(/(semana|hora|dia)s$/,'$1')
    if(!units.has(key))units.set(key,[])
    units.get(key).push(m)
  }
  return {measured,units}
}

function inspect(description){
  const text=normalize(description)
  const findings=[]
  const add=(topic,status,reason,...steps)=>findings.push({topic,status,reason,steps})
  const {measured,units}=measurements(text)
  for(const [key,values] of units){
    const comparable=key==='UF'||[...units.keys()].filter(k=>k!=='UF').length===1
    const valid=values.every(v=>/^\d+(?:\.\d{3})*$/.test(v[1])&&Number(v[1].replaceAll('.',''))>0)
    if(comparable&&values.length===2&&valid&&!/\d,\d|[-−]\s*\d/.test(text)){
      findings.push(compare(measured,key,values))
    }
  }
  if(/\b(interferencia|choque|colision|cruce|incompatibilidad)\b/.test(text)&&
    !/sin (?:interferencias?|choques?|cruces?)|resuelt[oa]|corregid[oa]/.test(text)){
    add('Coordinación','blocked','Se reporta una interferencia entre especialidades que impide dar por coordinado el diseño.',
      'Identificar el cruce en la última versión de los planos.','Solicitar a los proyectistas una alternativa y volver a revisar el trazado.')
  }
  if(/acceso.{0,30}(bloqueado|cerrado)|sin acceso/.test(text)){
    add('Logística','blocked','La propuesta necesita un acceso que figura como cerrado o bloqueado.',
      'Confirmar con obra cuándo estará disponible el acceso.','Evaluar otra ruta o cambiar la fecha de montaje.')
  }
  if(/sin permiso|falta (el )?permiso|permiso pendiente/.test(text)){
    add('Permisos','missing','Falta confirmar el permiso indicado en el caso.','Pedir al responsable el estado del trámite y su fecha estimada de resolución.')
  }
  if(/cotizacion pendiente|falta (la )?cotizacion|sin cotizacion/.test(text)&&!findings.some(f=>f.topic==='Presupuesto')){
    add('Presupuesto','missing','La cotización pendiente impide comprobar el costo de esta partida.','Solicitar la cotización y compararla con el monto disponible en UF.')
  }
  const hasCost=/presupuesto|cotiza|costo|precio|\buf\b/.test(text)
  const hasTime=/plazo|demora|semana|\bdias?\b|\bmes(es)?\b|atraso|\bhoras?\b/.test(text)
  if(hasCost&&!findings.some(f=>f.topic==='Presupuesto'))add('Presupuesto','missing',
    'Falta una comparación clara entre costo y presupuesto.','Indicar primero el costo y luego el presupuesto, ambos en UF enteras.')
  if(hasTime&&!findings.some(f=>f.topic==='Plazo'))add('Plazo','missing',
    'Faltan dos plazos comparables.','Indicar primero la duración estimada y luego el límite, con la misma unidad en ambas cifras.')
  // Sin cifras ni tema reconocible no se suponen plazos ni costos: se pide precisar el cambio.
  if(!findings.length)add('Alcance','missing','La descripción no permite concluir si el cambio es viable.',
    'Precisar qué cambia, en qué documento o partida, y qué restricción debe respetar.','Si el cambio afecta la obra, indicar además su efecto en plazo o costo.')
  return findings
}

// A free proposal starts blank. Reuse the original caps when only a new
// estimate is supplied, keeping the comparison visible in the saved report.
export function ownOption(description){
  const limits=inspect(description).filter(f=>f.comparison).map(f=>f.comparison)
  const [first]=limits
  const example=!first?'Ej. Cambiar el trazado. El trabajo requiere 3 días y tenemos 4 días disponibles.':
    first.unit==='UF'?'Ej. Comprar directamente al fabricante por '+amount(first.available,'UF')+'.':
    'Ej. Reorganizar los turnos para terminar en '+amount(first.available,first.unit)+'.'
  return {custom:true,title:'Propuesta propia',detail:description,draft:'',limits,example}
}

export function proposalText(text,option){
  const draft=text.trim()
  if(!option?.custom||!draft)return draft
  const normalized=normalize(draft)
  const {units}=measurements(normalized)
  const lines=[draft]
  for(const {unit,available} of option.limits){
    const values=units.get(unit)||[]
    if(values.length>=2)continue
    // A saving, extension or new cap alone is not a total estimate.
    const before=values.length?normalized.slice(0,values[0].index):''
    if(/(?:ahorr\w*|reduc\w*|acort\w*|prorroga|limite|tope|presupuesto|ampliar)(?:\s+\w+){0,3}\s*$/.test(before)||
      /(?:dias?|semanas?|meses|mes|horas?|uf) (?:menos|mas|adicionales?|extra|de ahorro|de margen)\b/.test(normalized))continue
    lines.push((unit==='UF'?'Presupuesto disponible de ':'Plazo máximo de ')+amount(available,unit)+'.')
  }
  return lines.join('\n')
}

export function analyze(description){
  const findings=inspect(description)
  const result=findings.find(f=>f.status==='blocked')||findings.find(f=>f.status==='missing')||findings[0]
  return {status:result.status,topic:result.topic,reason:findings.map(f=>f.reason).join(' '),
    steps:findings.filter(f=>f.status===result.status||f.status==='missing').flatMap(f=>f.steps)}
}

export function initialCases(project){
  if(project.assessment){
    return project.assessment.cases.map((entry,index)=>({
      id:index+1,description:entry.description,evidence:entry.evidence,closed:false,history:[],
      report:{status:'missing',topic:entry.topic,reason:entry.reason,steps:entry.steps},
      options:entry.options.map(option=>({...option,author:'Agente de revisión',topic:entry.topic,draft:option.detail.slice(0,900)}))
    }))
  }
  const rows=samples[project.id]||[]
  return rows.map((description,index)=>{
    const report=analyze(description)
    return {id:rows.length-index,description,report,closed:report.status==='ok',history:[]}
  })
}

export function suggestions(project){
  return initialCases(project).map((item,index)=>[item.report.topic+' · '+(index+1),item.description])
}

// Each alternative changes only one constraint. Keep the rest of the case intact.
function comparisonOptions(description,{need,available,unit,swap}){
  const cost=unit==='UF'
  const diff=amount(need-available,unit)
  const cap=amount(available,unit)
  const estimate=amount(need,unit)
  const pattern=cost?/\bUF\s*[\d.]*\d|\d[\d.]*\s*UF\b/gi:/\d[\d.]*\s*(?:semanas?|d[ií]as?|meses|mes|horas?)\b/gi
  function draft(target,value){
    let index=0
    return description.replace(pattern,match=>index++===target?amount(value,unit):match)
  }
  const changeNeed=value=>draft(swap?1:0,value)
  const changeLimit=value=>draft(swap?0:1,value)
  if(need>available){
    return cost?[
      {title:'Renegociar la cotización',detail:'Reducir el costo en '+diff+' para respetar el tope de '+cap+'.',draft:changeNeed(available)},
      {title:'Ampliar el presupuesto',detail:'Mantener el alcance y solicitar autorización para subir el tope a '+estimate+'.',draft:changeLimit(need)}
    ]:[
      {title:'Reprogramar las partidas',detail:'Recuperar '+diff+' para entregar en '+cap+' sin cambiar la fecha límite.',draft:changeNeed(available)},
      {title:'Solicitar una prórroga',detail:'Mantener la duración de '+estimate+' y pedir al mandante '+diff+(need-available===1?' adicional.':' adicionales.'),draft:changeLimit(need)}
    ]
  }
  const extra=cost?Math.ceil(need*.05):1
  return [
    {title:cost?'Mantener la cotización':'Mantener el programa',
      detail:cost?'Revisar el alcance con el costo actual de '+estimate+'.':'Revisar los hitos con la duración prevista de '+estimate+'.',draft:description},
    {title:cost?'Simular un alza del 5 %':'Simular un atraso',
      detail:'Probar qué pasaría al sumar '+amount(extra,unit)+' sin modificar el límite de '+cap+'.',draft:changeNeed(need+extra)}
  ]
}

const alternatives={
  'Coordinación':[
    ['Revisar el trazado','Comparar un recorrido distinto con los planos de las especialidades.','Evaluar un trazado alternativo en la zona afectada.'],
    ['Reubicar la instalación','Pedir a los proyectistas otra ubicación y revisar el espacio disponible.','Evaluar la reubicación de la instalación con los proyectistas.']
  ],
  'Logística':[
    ['Cambiar la ruta','Estudiar un acceso alternativo para mantener la fecha de montaje.','Revisar una ruta alternativa para el montaje.'],
    ['Reprogramar el montaje','Coordinar la nueva fecha con la reapertura del acceso.','Evaluar una nueva fecha tras la reapertura del acceso.']
  ],
  'Permisos':[
    ['Revisar el trámite','Confirmar el estado y la fecha de respuesta con el responsable.','Revisar el estado del trámite con el responsable.'],
    ['Ajustar la secuencia','Identificar las partidas independientes del permiso.','Estudiar las partidas que no dependen del trámite.']
  ],
  'Presupuesto':[
    ['Completar el presupuesto','Comparar la cotización con el monto disponible en UF.','El costo es de ___ UF y el presupuesto es de ___ UF.'],
    ['Cotizar otra alternativa','Contrastar una segunda oferta con el mismo presupuesto.','La segunda oferta es de ___ UF y el presupuesto es de ___ UF.']
  ],
  'Plazo':[
    ['Completar los plazos','Comparar la duración estimada con la fecha límite.','La obra requiere ___ semanas y el límite es de ___ semanas.'],
    ['Evaluar una primera etapa','Comprobar si una entrega parcial cumple el plazo.','La primera etapa requiere ___ semanas y el límite es de ___ semanas.']
  ],
  'Alcance':[
    ['Precisar el cambio','Indicar qué documento o partida cambia y qué restricción debe respetar.','El cambio consiste en ___ y debe respetar ___.'],
    ['Evaluar su efecto en la obra','Solo si el cambio afecta la ejecución: comparar plazo o costo con sus límites.','La obra requiere ___ semanas y el límite es de ___ semanas.']
  ]
}

function buildDraft(description,topic,line){
  if(description.includes(line))return description
  const cost=topic==='Presupuesto'
  const measure=cost?/\bUF\s*[\d.]*\d|\d[\d.]*\s*UF\b/gi:/\d[\d.]*\s*(?:semanas?|d[ií]as?|meses|mes|horas?)\b/gi
  if(line.includes('___')&&topic!=='Alcance'&&measure.test(description)){
    // Keep existing numbers editable without silently adding a third value.
    return description
  }
  return description+'\n'+line
}

export function optionsFor(description){
  const findings=inspect(description)
  const unresolved=findings.filter(f=>f.status!=='ok')
  return (unresolved.length?unresolved:findings).flatMap(f=>{
    if(f.comparison)return comparisonOptions(description,f.comparison).map(o=>({...o,topic:f.topic}))
    return alternatives[f.topic].map(([title,detail,line])=>({
      title,detail,topic:f.topic,draft:buildDraft(description,f.topic,line)
    }))
  })
}
