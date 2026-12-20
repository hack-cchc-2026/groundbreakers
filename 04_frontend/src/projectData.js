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
    next:'Revisar la red sanitaria y confirmar el espacio para acopiar materiales durante el cierre del acceso.',
    cost:'El cambio se estima en 17.800 UF con acopio anticipado. A un precio de 21.000 UF, el margen sería de 15,24 %.',
    timing:'Se estiman siete semanas adicionales con acopio. El límite del mandante es de ocho semanas.'
  },
  {
    id:'p02', name:'Clínica Los Andes', location:'Las Condes, Santiago', model:'clinica',stage:0,
    agent:'Nova',
    overview:'El diseño contempla un nuevo centro ambulatorio con tres niveles de consultas y una unidad de diagnóstico.',
    next:'Coordinar el trazado de climatización con las instalaciones eléctricas del segundo piso.',
    cost:'Se presupuestaron 86.000 UF para la obra. Queda pendiente la cotización de climatización.',
    timing:'El equipo tiene tres semanas para cerrar la coordinación de especialidades.'
  },
  {
    id:'p03', name:'Condominio El Arrayán', location:'Lo Barnechea, Santiago', model:'casas',stage:2,
    agent:'Lía',
    overview:'La primera etapa contempla 24 viviendas. La obra se encuentra en fase de terminaciones.',
    next:'Confirmar el despacho de las ventanas para las ocho viviendas del sector sur.',
    cost:'El presupuesto de la primera etapa es de 72.000 UF. La partida de ventanas considera 1.300 UF.',
    timing:'Las primeras ocho casas tienen entrega programada en seis semanas.'
  },
  {
    id:'p04', name:'Puente Río Maipo', location:'Buin, Región Metropolitana', model:'puente',stage:2,
    agent:'Atlas',favorite:true,
    overview:'El puente de dos pistas conectará las dos riberas. Se está preparando el montaje de las vigas del tramo central.',
    next:'Contrastar las fechas de montaje con el programa de desvíos de la vía de acceso.',
    cost:'Se han asignado 134.000 UF al puente y sus accesos. El valor del desvío sigue pendiente.',
    timing:'El montaje ocupará cuatro semanas una vez confirmado el acceso para la grúa.'
  },
  {
    id:'p05', name:'Centro Logístico Norte', location:'Quilicura, Santiago', model:'bodega',stage:1,
    agent:'Bruno',
    overview:'La propuesta considera una bodega de 6.400 m² con cuatro andenes y un patio de maniobras.',
    next:'Validar los radios de giro del patio y actualizar la cotización de los portones.',
    cost:'La estimación preliminar es de 46.500 UF. Falta confirmar el precio de los cuatro portones.',
    timing:'La revisión de la oferta termina en diez días. El montaje se estima en cinco meses.'
  },
  {
    id:'p06', name:'Torres del Pacífico', location:'Viña del Mar, Valparaíso', model:'torres',stage:3,
    agent:'Vera',
    overview:'Se completaron dos torres de oficinas con una plaza de acceso compartida.',
    next:'El proyecto está entregado. El informe de cierre reúne los costos finales y los planos de las dos torres.',
    cost:'El costo final registrado fue de 162.800 UF frente a 165.000 UF presupuestadas.',
    timing:'La entrega de ambas torres se completó en 18 meses.'
  }
]
export const normalize = text => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim()

export function matchProjects(projects, query, stage, starred) {
  const alternatives = normalize(query).split(/[,;]+/).map(s => s.trim()).filter(Boolean)
  return projects.filter(p => {
    if ((starred && !p.favorite) || (stage !== '' && Number(stage) !== p.stage)) return false
    const text = normalize([p.name, p.location, templates[p.model].type, stages[p.stage]].join(' '))
    return !alternatives.length || alternatives.some(q => q.split(/\s+/).every(word => text.includes(word)))
  })
}
