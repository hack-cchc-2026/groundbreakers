// Catálogo de transparencia: de dónde sale la información que usa cada agente.
// Refleja la base de conocimiento cargada en Neon (03_backend/domino/kb) y los datos de la demo (05_datos).
// Con la API en línea, la pestaña lo contrasta con /api/agents/data-sources.

export const origins={
  real:{label:'Fuente pública',hint:'Dato tomado de un documento o sitio público, con su cita.'},
  supuesto:{label:'Supuesto por validar',hint:'Valor razonable que todavía debe confirmar un experto.'},
  proyecto:{label:'Tus archivos',hint:'Sale de los documentos que sube el equipo; cada dato guarda archivo y página.'},
  simulado:{label:'Simulado',hint:'Inventado para la demostración y marcado como tal.'},
}

export const agents=[
  {
    id:'normativa',name:'Normativa',
    summary:'Revisa si el edificio respeta la altura, los pisos y la superficie que permite la zona.',
    sources:[
      {title:'Ordenanza Local Refundida PRCP 2007',publisher:'Municipalidad de Providencia',origin:'real',
        provides:'Zona EA5: hasta 5 pisos y 16 m de altura, constructibilidad 1,2, ocupación de suelo 0,3 (0,4 en pisos superiores) y subdivisión mínima de 800 m².',
        locator:'Art. 4.3.11, cuadro N°16, p. 49',date:'Versión de trabajo del 29-05-2025',
        url:'https://providencia.cl/provi/site/docs/20260105/20260105103237/ordenanza_refundida.pdf',
        note:'El propio PDF se rotula como documento de trabajo no oficial. Por eso cada resultado normativo cita el artículo y la página para que se pueda revisar.',
        api:'Ordenanza Local Refundida'},
      {title:'Incentivos de la ordenanza',publisher:'Municipalidad de Providencia',origin:'real',
        provides:'Excepciones de altura y constructibilidad (arts. 184 y 184 bis de la LGUC), que solo aplican dentro del polígono del plano.',
        locator:'Art. 4.2.28, p. 41',date:'Versión de trabajo del 29-05-2025',
        url:'https://providencia.cl/provi/site/docs/20260105/20260105103237/ordenanza_refundida.pdf'},
      {title:'Artículos de la ordenanza para consultas',publisher:'Municipalidad de Providencia',origin:'real',
        provides:'200 artículos cargados en la base de conocimiento. Cuando alguien pregunta por la norma, el agente responde citando el artículo.',
        locator:'Búsqueda por texto en la base de conocimiento'},
      {title:'Modificación N°9 al PRCP 2007',publisher:'Municipalidad de Providencia',origin:'real',
        provides:'Cambio al plan regulador en trámite. Se vigila porque podría cambiar la norma de la zona; todavía no se aplica.',
        locator:'Informe fundado y Ord. SEREMI MINVU N°18/2026',url:'https://providencia.cl/provi/modificacion-n-9'},
      {title:'Ordenanza General de Urbanismo y Construcciones (OGUC)',publisher:'MINVU',origin:'real',
        provides:'Reglas nacionales que la ordenanza local no fija: rasantes y adosamiento.',locator:'Arts. 2.6.2 y 2.6.3'},
      {title:'Zona del terreno del caso',publisher:'Caso de demostración',origin:'supuesto',
        provides:'Se supone que el terreno está en la zona EA5. En un proyecto real se confirma con el plano regulador y el certificado de informaciones previas.'},
      {title:'Superficie del terreno',publisher:'Expediente del proyecto',origin:'proyecto',
        provides:'Si el expediente no la trae, el agente no declara cumplimiento: informa la superficie mínima que haría falta.'},
    ],
  },
  {
    id:'costos',name:'Costos',
    summary:'Calcula cuánto cuesta cada alternativa y cuánta ganancia le queda a la constructora.',
    sources:[
      {title:'Valores UF 2026',publisher:'Servicio de Impuestos Internos (SII)',origin:'real',
        provides:'Valor de la UF del día para convertir montos a pesos.',date:'19-12-2026',
        url:'https://www.sii.cl/valores_y_fechas/uf/uf2026.htm',api:'Valores UF'},
      {title:'Margen mínimo de la constructora: 15 %',publisher:'Supuesto del proyecto',origin:'supuesto',
        provides:'Ganancia mínima aceptable. Define el costo máximo de cada alternativa.',
        note:'Pendiente de validar con un mentor.',api:'margen mínimo'},
      {title:'Costo de construcción sobre el valor de venta: 35 % a 50 %',publisher:'Supuesto del proyecto',origin:'supuesto',
        provides:'Rango para saber si el precio del contrato es razonable frente al mercado.',note:'Pendiente de validar con un mentor.'},
      {title:'Tabla de Costos Unitarios',publisher:'MINVU',origin:'supuesto',
        provides:'Referencia oficial para el costo por m² de una ampliación.',note:'Cargada como fuente, todavía sin valor: falta tomar el dato.'},
      {title:'Costos de las alternativas y del acopio',publisher:'Caso de demostración',origin:'simulado',
        provides:'Costo directo de las alternativas A a D y acopio entre 300 y 400 UF.'},
      {title:'Presupuesto del proyecto',publisher:'Excel del expediente o vinculado en Google Drive',origin:'proyecto',
        provides:'Partidas y totales. Si el Excel vinculado cambia, se recalculan el costo y el margen en una versión nueva.'},
    ],
  },
  {
    id:'plazos',name:'Plazos',
    summary:'Revisa si la obra alcanza a terminarse en el tiempo que pide el cliente.',
    sources:[
      {title:'Plazo del proyecto',publisher:'Expediente del proyecto',origin:'proyecto',
        provides:'Días de obra declarados. Si no vienen, el agente avisa que falta el dato.'},
      {title:'Plazo máximo del mandante: 8 semanas',publisher:'Caso de demostración',origin:'simulado',
        provides:'Límite que pide el cliente para el cambio.'},
      {title:'Avisos de cierres viales',publisher:'Bandeja del espacio de trabajo',origin:'simulado',
        provides:'Correos y publicaciones municipales que el agente lee y cruza con el calendario de entregas.'},
    ],
  },
  {
    id:'ingenieria',name:'Ingeniería',
    summary:'Revisa que estén todas las especialidades y qué hay que volver a revisar cuando algo cambia.',
    sources:[
      {title:'Especialidades y documentos del expediente',publisher:'Planos, memorias y especificaciones subidos',origin:'proyecto',
        provides:'Qué especialidades declara el proyecto (arquitectura, estructura, sanitario, eléctrico) y qué documentos trae.'},
      {title:'Hallazgo sanitario y estado de la excavación',publisher:'Caso de demostración',origin:'simulado',
        provides:'Situación de obra usada para mostrar cómo un cambio obliga a revisar otras especialidades.'},
    ],
  },
  {
    id:'match',name:'Match',
    summary:'Busca obras anteriores parecidas y cuenta qué problemas tuvieron.',
    sources:[
      {title:'Obras anteriores de la constructora',publisher:'Expedientes históricos subidos por el equipo',origin:'proyecto',
        provides:'Tipología, comuna, pisos, superficie, materialidad, plazo y ajustes que tuvo cada obra.',
        note:'Sin obras anteriores, Match no se activa ni inventa riesgos. En la demostración, las obras históricas son expedientes de prueba.'},
    ],
  },
  {
    id:'mercado',name:'Mercado',
    summary:'Mira los edificios y precios de venta del barrio para saber si el proyecto tiene sentido comercial.',
    sources:[
      {title:'Edificios cercanos en venta',publisher:'Portalinmobiliario.com',origin:'real',
        provides:'Pisos, superficies y precios publicados de 4 edificios cerca del caso.',date:'19-12-2026',api:'edificios'},
      {title:'Proyectos de inmobiliarias',publisher:'Inmobiliarias Almagro, Almahue y Paz',origin:'real',
        provides:'Precios “desde” por tipología y superficies publicadas de 4 edificios.',date:'19-12-2026'},
      {title:'Punto de referencia del caso',publisher:'Cruce Av. Pocuro con Av. Ricardo Lyon',origin:'real',
        provides:'Desde ahí se miden las distancias a cada edificio. No es el terreno exacto del proyecto.',
        locator:'−33,4354, −70,6047 · distancia en línea recta'},
      {title:'Ñuñoa y Las Condes',publisher:'Catastro de mercado de la demostración',origin:'simulado',
        provides:'Edificios, precios y valor de referencia por comuna, con órdenes de magnitud realistas.'},
      {title:'Cota y pendiente del terreno',publisher:'Modelo de elevación de la demostración',origin:'simulado',
        provides:'Altura y pendiente del predio. Falta tomarlas de un modelo de elevación público.'},
      {title:'Superficie vendible: 80 % de la construida',publisher:'Supuesto del proyecto',origin:'supuesto',
        provides:'Descuenta circulaciones y muros para estimar el valor de venta.'},
    ],
  },
]

export const principles=[
  ['Cada dato guarda su origen','Archivo, página o artículo, y fecha de consulta. Sin eso, el dato no entra.'],
  ['Desconocido no es cero','Un dato que falta queda como pendiente; el agente no supone que todo está bien.'],
  ['Las cuentas no las hace la IA','Los cálculos usan siempre las mismas fórmulas. La inteligencia artificial lee, explica y redacta, y cada número que escribe se compara con estas fuentes.'],
  ['Lo inventado se marca','Los datos simulados para la demostración llevan su etiqueta y nunca se presentan como reales.'],
]

export function counts(list=agents){
  const total=Object.fromEntries(Object.keys(origins).map(key=>[key,0]))
  for(const agent of list)for(const source of agent.sources)total[source.origin]++
  return total
}

export function filterBy(origin,list=agents){
  if(!origin)return list
  return list.map(agent=>({...agent,sources:agent.sources.filter(s=>s.origin===origin)})).filter(agent=>agent.sources.length)
}

// Cruza el catálogo con lo que la API dice que cada agente está usando ahora.
export function confirmedBy(server,agentName,source){
  if(!server||!source.api)return false
  const row=server.agentes?.find(a=>a.agente===agentName)
  const needle=source.api.toLowerCase()
  return !!row?.datos_reales?.some(item=>[item.dato,item.cita].some(text=>String(text||'').toLowerCase().includes(needle)))
}
