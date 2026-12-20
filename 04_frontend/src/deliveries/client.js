import {compose,source,approve,issues} from './engine.js'
import {template} from './catalog.js'
import {sha256} from '../expediente.js'

// Only the local adapter is selected unless a backend URL is explicitly configured.
const base=import.meta.env?.VITE_ENTREGAS_API?.replace(/\/$/,'')
export const remote=!!base
function access(storeFile,id,file){
  return new Promise((resolve,reject)=>{
    const db=indexedDB.open('groundzero-files',1)
    db.onupgradeneeded=()=>db.result.createObjectStore('files')
    db.onerror=()=>reject(db.error)
    db.onsuccess=()=>{
      const tx=db.result.transaction('files',storeFile?'readwrite':'readonly')
      const store=tx.objectStore('files')
      const req=storeFile?store.put(file,id):store.get(id)
      tx.oncomplete=()=>{db.result.close();resolve(req.result)}
      tx.onabort=()=>{db.result.close();reject(tx.error)}
    }
  })
}
async function request(project,path,body){
  const response=await fetch(base+'/projects/'+encodeURIComponent(project)+'/'+path,body?
    {method:'POST',...(body instanceof FormData?{body}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})}:{})
  if(!response.ok)throw new Error('El servicio no pudo completar la operación ('+response.status+'). Revisa los antecedentes y vuelve a intentar.')
  return response
}
export async function putFile(project,file){
  if(!file.size)throw new Error('El archivo está vacío.')
  let id=crypto.randomUUID()
  if(remote){
    const data=new FormData()
    data.append('file',file)
    const result=await (await request(project,'files',data)).json()
    if(typeof result.id!=='string'||!result.id)throw new Error('Falta el identificador del archivo.')
    id=result.id
  }else await access(true,project+'/'+id,file)
  return {id,name:file.name,size:file.size,remote}
}
// Borra todos los originales locales de un proyecto (las claves son «proyecto/id»).
export function removeFiles(project){
  if(remote)return Promise.resolve()
  return new Promise((resolve,reject)=>{
    const db=indexedDB.open('groundzero-files',1)
    db.onupgradeneeded=()=>db.result.createObjectStore('files')
    db.onerror=()=>reject(db.error)
    db.onsuccess=()=>{
      const tx=db.result.transaction('files','readwrite')
      tx.objectStore('files').delete(IDBKeyRange.bound(project+'/',project+'/\uffff'))
      tx.oncomplete=()=>{db.result.close();resolve()}
      tx.onabort=()=>{db.result.close();reject(tx.error)}
    }
  })
}
export async function getFile(project,ref){
  if(!!ref.remote!==remote)throw new Error('Vuelve a adjuntar '+ref.name+' en este entorno.')
  const file=remote?await (await request(project,'files/'+encodeURIComponent(ref.id))).blob():await access(false,project+'/'+ref.id)
  if(!file||file.size!==ref.size)throw new Error('No se encontró el respaldo '+ref.name+'. Vuelve a adjuntarlo.')
  return file
}
export async function originals(project,entries){
  return Promise.all(entries.filter(entry=>entry.file).map(async entry=>{
    const original=await putFile(project,entry.file)
    if(entry.source==='drive' && entry.file.driveId) original.driveId=entry.file.driveId
    // Vínculo de OneDrive: identificadores, etiquetas de versión, huella y fecha de sincronización.
    if(entry.source==='onedrive' && entry.file.oneDrive) original.oneDrive={...entry.file.oneDrive,sha256:await sha256(entry.file),syncedAt:Date.now()}
    return entry.source ? {...original,source:entry.source} : original
  }))
}
export async function generate(a,ctx){
  if(a.project!==ctx.p.id||a.version!==ctx.current.id||issues(a).length)throw new Error('Revisa los controles pendientes.')
  const checked=new Set()
  for(const item of Object.values(a.evidence)){
    if(!item.file||item.skip||checked.has(item.file.id))continue
    if(!!item.file.remote!==remote)throw new Error('Vuelve a adjuntar '+item.file.name+' en este entorno.')
    if(!remote)await getFile(a.project,item.file)
    checked.add(item.file.id)
  }
  const snapshot=compose(a,ctx)
  if(!remote)return snapshot
  const payload={schema:1,draft:a,template:template(a.type),source:source(ctx,a.type)}
  const result=await (await request(a.project,'deliveries/generate',payload)).json()
  if(typeof result.token!=='string'||!result.token||!Array.isArray(result.sections)||!result.sections.length||!result.sections.every(row=>Array.isArray(row)&&row.length===2&&row.every(x=>typeof x==='string')))throw new Error('El servicio devolvió una vista previa incompleta.')
  return {...snapshot,token:result.token,sections:result.sections}
}
export async function review(a,ctx,by){
  const updated=approve(a,ctx,by)
  if(remote){
    if(!a.snapshot.token)throw new Error('Regenera el documento en el entorno actual.')
    await request(a.project,'deliveries/review',{token:a.snapshot.token,approval:updated.snapshot.approval})
  }
  return updated
}
