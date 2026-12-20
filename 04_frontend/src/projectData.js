export const stages = ['En diseño', 'En revisión', 'En ejecución', 'Finalizado']

export const templates = {
  obra:   { type: 'Edificio', image: '/models/obra.webp', color: '#345cea', bg: '#dae8ff' },
  clinica:{ type: 'Salud', image: '/models/clinica.webp', color: '#008975', bg: '#d5efe9' },
  casas:  { type: 'Vivienda', image: '/models/casas.webp', color: '#d36621', bg: '#ffead4' },
  puente: { type: 'Infraestructura vial', image: '/models/puente.webp', color: '#7652d4', bg: '#e6e3ff' },
  bodega: { type: 'Industrial', image: '/models/bodega.webp', color: '#207398', bg: '#d6ebf7' },
  torres: { type: 'Oficinas', image: '/models/torres.webp', color: '#b14982', bg: '#f7deea' }
}

// Datos ilustrativos. Cada obra tiene un identificador independiente del nombre del agente.
export const examples = [
  {
    id:'p01', name:'Edificio Providencia', location:'Providencia, Santiago', model:'obra', stage:1,
    agent:'Alba', favorite:true,
    overview:'El mandante pidió ampliar el edificio en 800 m². Se estudia agregar un piso y ampliar las plantas existentes.',
    next:'Solicitar el CIP y la superficie del predio. Revisar el cruce sanitario y confirmar el espacio para acopiar materiales durante el cierre simulado del acceso.',
    cost:'El cambio se estima en 17.800 UF con acopio anticipado. A un precio de 21.000 UF, el margen sería de 15,24 %.',
    timing:'Se estiman siete semanas adicionales con acopio. El límite del mandante es de ocho semanas.'
  },
  {
    id:'p02', name:'Clínica Los Andes', location:'Las Condes, Santiago', model:'clinica',stage:0,
    agent:'Nova',
    overview:'Centro ambulatorio de tres pisos en el sector de El Golf, cerca de avenida Apoquindo. El programa contempla consultas y una unidad de diagnóstico, con acceso peatonal y un ingreso de servicio para equipos.',
    next:'Resolver el cruce de los ductos de climatización con las bandejas eléctricas del segundo piso antes de cerrar los cielos.',
    cost:'Se presupuestaron 86.000 UF para la obra. Queda pendiente la cotización de climatización.',
    timing:'El equipo tiene tres semanas para cerrar la coordinación de especialidades.'
  },
  {
    id:'p03', name:'Condominio El Arrayán', location:'Lo Barnechea, Santiago', model:'casas',stage:2,
    agent:'Lía',
    overview:'Primera etapa de 24 viviendas en el sector de El Arrayán. La obra está en terminaciones y el programa prioriza el cierre de fachadas de las ocho primeras casas del sector sur.',
    next:'Confirmar el despacho de ventanas y comprobar los drenajes de las áreas exteriores antes de la entrega del sector sur.',
    cost:'El presupuesto de la primera etapa es de 72.000 UF. La partida de ventanas considera 1.300 UF.',
    timing:'Las primeras ocho casas tienen entrega programada en seis semanas.'
  },
  {
    id:'p04', name:'Puente Río Maipo', location:'Buin, Región Metropolitana', model:'puente',stage:2,
    agent:'Atlas',favorite:true,
    overview:'Paso local ficticio de dos pistas sobre el río Maipo en el sector de Buin. El montaje de las vigas del tramo central depende de contar con acceso para la grúa y espacio de maniobra en la ribera.',
    next:'Cruzar el plan de izaje con el programa de desvíos y confirmar la ventana de llegada de la grúa.',
    cost:'Se han asignado 134.000 UF al puente y sus accesos. El valor del desvío sigue pendiente.',
    timing:'El montaje ocupará cuatro semanas una vez confirmado el acceso para la grúa.'
  },
  {
    id:'p05', name:'Centro Logístico Norte', location:'Quilicura, Santiago', model:'bodega',stage:1,
    agent:'Bruno',
    overview:'Bodega de 6.400 m² junto al corredor Camino Lo Echevers, con cuatro andenes de carga y un patio de maniobras para camiones articulados.',
    next:'Validar los radios de giro con el vehículo de diseño y ajustar la oferta de portones antes de cerrar la licitación.',
    cost:'La estimación preliminar es de 46.500 UF. Falta confirmar el precio de los cuatro portones.',
    timing:'La revisión de la oferta termina en diez días. El montaje se estima en cinco meses.'
  },
  {
    id:'p06', name:'Torres del Pacífico', location:'Viña del Mar, Valparaíso', model:'torres',stage:3,
    agent:'Vera',
    overview:'Dos torres de oficinas entregadas en el sector de avenida San Martín, en Viña del Mar. Comparten una plaza de acceso y el expediente de cierre incluye el plan de mantención de fachadas para el entorno costero.',
    next:'Consolidar el cierre con el presupuesto final, los planos conforme a obra y el plan de mantención que recibe la administración.',
    cost:'El costo final registrado fue de 162.800 UF frente a 165.000 UF presupuestadas.',
    timing:'La entrega de ambas torres se completó en 18 meses.'
  }
]
export const normalize = text => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim()

export function modelFor(fields){
  const type=normalize(fields.typology?.valor||''),floors=fields.pisos?.valor
  if(type==='oficinas')return 'torres'
  if(type==='residencial')return Number.isFinite(floors)&&floors<=2?'casas':'obra'
  if(type==='mixto')return 'obra'
  const name=normalize(fields.name?.valor||'')
  if(/\b(puente|viaducto|pasarela)\b/.test(name))return 'puente'
  if(/\b(clinica|hospital|cesfam|salud|ambulatorio)\b/.test(name))return 'clinica'
  if(/\b(bodega|galpon|industrial|logistic[oa]|centro de distribucion)\b/.test(name))return 'bodega'
  if(/\b(oficinas|corporativo)\b/.test(name))return 'torres'
  if(/\b(casas|viviendas unifamiliares)\b/.test(name))return 'casas'
  if(/\b(edificio)\b/.test(name))return 'obra'
  return ''
}

export function matchProjects(projects, query, stage, starred) {
  const alternatives = normalize(query).split(/[,;]+/).map(s => s.trim()).filter(Boolean)
  return projects.filter(p => {
    if ((starred && !p.favorite) || (stage !== '' && Number(stage) !== p.stage)) return false
    const text = normalize([p.name, p.location, templates[p.model].type, stages[p.stage]].join(' '))
    return !alternatives.length || alternatives.some(q => q.split(/\s+/).every(word => text.includes(word)))
  })
}
