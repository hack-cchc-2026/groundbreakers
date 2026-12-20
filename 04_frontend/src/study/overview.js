// The project profile does not depend on the active design or its evaluation.
export function projectOverview(p,items,notices){
  const open=items.filter(c=>!c.closed)
  // Con la API, la ficha viene del espacio de trabajo (la de Providencia la arma el agente de Costos y plazos).
  const description=p.source==='api'?p.overview||'':
    p.id==='p01'?'El edificio tiene cuatro pisos de 400 m² cada uno, con una superficie construida de 1.600 m².':
    /^p0[2-6]$/.test(p.id)?p.overview:p.ficha?.resumen||''
  return {
    description,
    figures:p.source==='api'?[['Costo',p.cost],['Plazo',p.timing]].filter(([,text])=>text):[],
    computedBy:p.computed_by,
    open,
    closed:items.length-open.length,
    unread:notices.filter(n=>!n.read).length,
    latest:[...notices].sort((a,b)=>b.time-a.time).slice(0,3)
  }
}
