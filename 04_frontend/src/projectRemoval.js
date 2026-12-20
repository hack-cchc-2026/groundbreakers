// Eliminar un proyecto de este navegador: la obra, sus casos, entregas y avisos.
// Los originales guardados en IndexedDB se borran aparte (deliveries/client.js → removeFiles).
export function omit(map,id){
  if(!map||!(id in map))return map
  const {[id]:_,...rest}=map
  return rest
}

export function withoutProject(state,id){
  return {
    projects:state.projects.filter(p=>p.id!==id),
    records:omit(state.records,id),
    deliveries:omit(state.deliveries,id),
    feed:{...state.feed,items:state.feed.items.filter(n=>n.project!==id)},
  }
}

// Con la API, la obra vuelve en cada sincronización: se recuerda como eliminada en este navegador.
export function remember(removed,id){
  return removed.includes(id)?removed:[...removed,id]
}
