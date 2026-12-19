// Las rutas se resuelven en Vite solo durante el ensayo. Se leen los PDF, sin usar el JSON de control.
const fixtures=import.meta.glob('./test-fixtures/*/*/*/*.pdf',{query:'?url',import:'default'})
export async function loadTestFiles(code){
  const docs=Object.entries(fixtures).filter(([path])=>path.split('/').pop().startsWith(code+'_'))
  if(!docs.length)throw new Error('Expediente de prueba no disponible.')
  return Promise.all(docs.map(async ([path,getUrl])=>{
    const response=await fetch(await getUrl())
    if(!response.ok)throw new Error('No se pudo abrir el expediente de prueba.')
    return new File([await response.blob()],path.split('/').pop(),{type:'application/pdf',lastModified:0})
  }))
}
