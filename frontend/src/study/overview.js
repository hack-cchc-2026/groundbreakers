// The project profile does not depend on the active design or its evaluation.
export function projectOverview(p,items,notices){
  const open=items.filter(c=>!c.closed)
  const description=p.id==='p01'?'El edificio tiene cuatro pisos de 400 m² cada uno, con una superficie construida de 1.600 m².':
    /^p0[2-6]$/.test(p.id)?p.overview:''
  return {
    description,
    open,
    closed:items.length-open.length,
    unread:notices.filter(n=>!n.read).length,
    latest:[...notices].sort((a,b)=>b.time-a.time).slice(0,3)
  }
}
