// Versiones de los documentos y evaluación del expediente. Funciones puras salvo las que reciben sus dependencias.
export const readable = name=>/\.(pdf|xlsx|xlsm)$/i.test(name)

export async function sha256(blob){
  const digest=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())
  return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('')
}

// Lo que la API necesita de la evaluación anterior para detectar cambios y repetir solo los agentes afectados.
export function slim(evaluation){
  if(!evaluation)return null
  return {documentos:(evaluation.documentos||[]).map(({archivo,codigo,revision,sha256,campos})=>({archivo,codigo,revision,sha256,campos})),
    vigentes:evaluation.vigentes,normativa:evaluation.normativa}
}

export function summary(evaluation){
  return {at:evaluation.at,estado:evaluation.estado,resumen:evaluation.resumen,madurez:evaluation.madurez,
    documentos:(evaluation.documentos||[]).map(({archivo,revision,sha256})=>({archivo,revision,sha256}))}
}

// Clasifica archivos nuevos frente a los guardados. Mismo nombre y misma huella: sin cambios. Mismo nombre y
// otra huella: nueva revisión que reemplaza a la anterior, que se conserva.
export async function classify(files,saved,{hashOf,known={}}){
  const result={added:[],replaced:[],unchanged:[]}
  for(const file of files){
    const previous=saved.find(ref=>ref.name===file.name)
    if(!previous){result.added.push(file);continue}
    const [before,after]=await Promise.all([known[file.name]||hashOf(previous),sha256(file)])
    if(before===after)result.unchanged.push(file.name)
    else result.replaced.push(file)
  }
  return result
}

// Sustituye las referencias reemplazadas y conserva las anteriores en el historial de versiones.
// Con replacesId (sincronización con Drive), reemplaza esa referencia aunque el archivo haya cambiado de nombre.
export function replaceFiles(project,uploaded,reason,at=Date.now()){
  const ids=new Set(uploaded.map(f=>f.replacesId).filter(Boolean))
  const names=new Set(uploaded.map(f=>f.name))
  const replaced=f=>ids.has(f.id)||names.has(f.name)
  const previous=(project.projectFiles||[]).filter(replaced)
  return {
    projectFiles:[...(project.projectFiles||[]).filter(f=>!replaced(f)),...uploaded.map(({replacesId,...f})=>f)],
    fileVersions:[...(project.fileVersions||[]),...previous.map(f=>({...f,replacedAt:at,reason}))]
  }
}

export const fingerprint = evaluation=>(evaluation?.documentos||[]).map(d=>d.archivo+'@'+d.sha256.slice(0,12))

// Lee los originales vigentes, los evalúa y guarda el resultado junto al anterior. Una sola llamada por cambio:
// las sugerencias nunca se aplican solas, así que no hay reevaluaciones en cadena.
// `motivo` registra qué originó la evaluación (Drive, corrección, documentos): el informe consolidado lo usa.
export async function reevaluate(project,{getFile,evaluate,at=Date.now(),motivo=null}){
  const refs=(project.projectFiles||[]).filter(ref=>readable(ref.name))
  if(!refs.length)return project
  const files=await Promise.all(refs.map(async ref=>{
    const blob=await getFile(project.id,ref)
    return new File([blob],ref.name,{type:blob.type})
  }))
  const previous=project.expediente?.actual
  const result=await evaluate(files,{anterior:slim(previous),decisiones:project.expediente?.decisiones})
  return {...project,expediente:{...project.expediente,actual:{...result,at,...(motivo?{motivo}:{})},
    historial:previous?[...(project.expediente.historial||[]),summary(previous)].slice(-20):[]}}
}

export const tone = estado=>estado==='NO CUMPLE'?'red':estado==='REQUIERE CORRECCIÓN'||estado==='NO VERIFICABLE'?'amber':'green'
