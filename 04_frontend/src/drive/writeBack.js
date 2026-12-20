// Actualiza en Google Drive el original de una corrección aprobada. Usa el permiso drive.file: solo alcanza a los
// archivos que la persona eligió con el selector. Nunca se llama sin una aprobación explícita en la interfaz.
import {sha256} from '../expediente.js'
import {ORIGIN} from './googleApi.js'

const API=ORIGIN+'/drive/v3/files/'
const UPLOAD=ORIGIN+'/upload/drive/v3/files/'
export const FIELDS='id,name,mimeType,parents,webViewLink,headRevisionId,version,modifiedTime,trashed,size,sha256Checksum,capabilities(canEdit),lastModifyingUser(displayName,emailAddress)'

const fail=(message,extra={})=>Object.assign(new Error(message),extra)

async function call(url,token,{method='GET',body,headers={},signal,fetchImpl=fetch}={}){
  const response=await fetchImpl(url,{method,body,signal,cache:'no-store',headers:{Authorization:'Bearer '+token,...headers}})
  if(response.status===401)throw fail('La autorización de Google Drive venció. Reconecta Drive y vuelve a aprobar.',{expired:true})
  if(response.status===403)throw fail('Drive no permite modificar este archivo con tu cuenta.')
  if(response.status===404)throw fail('Drive no encontró el archivo original o ya no está compartido con GroundZero.')
  if(!response.ok)throw fail('Drive no respondió como se esperaba ('+response.status+').')
  return response
}
const url=(base,id,params)=>{
  const u=new URL(base+encodeURIComponent(id))
  for(const [k,v] of Object.entries({supportsAllDrives:'true',...params}))u.searchParams.set(k,v)
  return u
}
export async function fileMetadata(id,token,options){
  return (await call(url(API,id,{fields:FIELDS}),token,options)).json()
}
async function contentHash(id,meta,token,options){
  if(meta.sha256Checksum)return meta.sha256Checksum
  return sha256(await (await call(url(API,id,{alt:'media'}),token,options)).blob())
}
// Respaldo en Drive: la revisión vigente queda guardada para siempre y no se purga con el tiempo.
export async function pinRevision(id,revisionId,token,options){
  const response=await call(new URL(API+encodeURIComponent(id)+'/revisions/'+encodeURIComponent(revisionId)+'?fields=id,keepForever'),token,
    {...options,method:'PATCH',body:JSON.stringify({keepForever:true}),headers:{'Content-Type':'application/json'}})
  const revision=await response.json()
  if(!revision.keepForever)throw fail('Drive no confirmó el respaldo de la revisión anterior.')
  return revision
}
// files.update con contenido nuevo: conserva fileId, carpeta y enlace.
export async function uploadRevision(id,file,mimeType,token,options){
  return (await call(url(UPLOAD,id,{uploadType:'media',keepRevisionForever:'true',fields:FIELDS}),token,
    {...options,method:'PATCH',body:file,headers:{'Content-Type':mimeType||file.type||'application/octet-stream'}})).json()
}

// Revisión hecha por el propio agente: el monitoreo la reconoce y no la trata como un cambio externo.
export const ownRevision=(project,driveId,revision)=>(project.driveWrites||[]).some(w=>w.driveId===driveId&&w.revision===revision)

/**
 * 1. Lee el archivo en Drive y comprueba que su contenido es el que se evaluó (SHA-256).
 * 2. Fija la revisión vigente como respaldo permanente.
 * 3. Sube la corrección con files.update.
 * 4. Comprueba fileId, carpeta, revisión nueva y huella del contenido subido.
 * Si algo falla después de escribir, vuelve a subir el original y lo informa.
 */
export async function writeBack({driveId,original,corrected,expectedSha,token,signal,fetchImpl=fetch}){
  const options={signal,fetchImpl}
  const before=await fileMetadata(driveId,token,options)
  if(before.trashed)throw fail('El original está en la papelera de Drive. No se modificó.')
  if(before.mimeType?.startsWith('application/vnd.google-apps.'))throw fail('Drive guarda este archivo en un formato de Google. Corrígelo en Drive.')
  if(before.capabilities&&before.capabilities.canEdit===false)throw fail('Tu cuenta no puede editar este archivo en Drive. No se modificó.')
  if(await contentHash(driveId,before,token,options)!==expectedSha)
    throw fail('El archivo cambió en Drive después de la evaluación. No se modificó: vuelve a importarlo y evalúa el expediente.',{conflict:true})
  const backup=await pinRevision(driveId,before.headRevisionId,token,options)
  const target=await sha256(corrected)
  let after
  try{
    after=await uploadRevision(driveId,corrected,before.mimeType,token,options)
    const parents=JSON.stringify([...(after.parents||[])].sort())===JSON.stringify([...(before.parents||[])].sort())
    if(after.id!==driveId||!parents||!after.headRevisionId||after.headRevisionId===before.headRevisionId)
      throw fail('Drive no confirmó la revisión nueva en el mismo archivo.')
    if(await contentHash(driveId,after,token,options)!==target)throw fail('El contenido en Drive no coincide con la corrección aprobada.')
  }catch(error){
    // Si la escritura alcanzó a ocurrir, se restituye el contenido evaluado como revisión nueva.
    let restored=false
    const now=await fileMetadata(driveId,token,options).catch(()=>null)
    if(now&&now.headRevisionId!==before.headRevisionId){
      restored=await uploadRevision(driveId,original,before.mimeType,token,options).then(()=>true,()=>false)
    }
    throw Object.assign(error,{restored,written:Boolean(now&&now.headRevisionId!==before.headRevisionId)})
  }
  return {before,after,backup:backup.id,revision:after.headRevisionId,link:after.webViewLink||before.webViewLink,
    user:after.lastModifyingUser||null,sha:{antes:expectedSha,despues:target}}
}

// Registro de la aprobación: quién, cuándo, qué archivo y revisión, y los valores antes y después.
export function approvalRecord(suggestion,{at=Date.now(),approver,drive,error}={}){
  return {id:suggestion.id+'-'+at,at,archivo:suggestion.documento,codigo:suggestion.codigo,
    revision:{antes:suggestion.revision,despues:suggestion.revision_propuesta},origen:suggestion.origen,agente:suggestion.agente,
    cambios:suggestion.cambios.map(c=>({campo:c.campo,nombre:c.nombre,ubicacion:c.ubicacion,antes:c.valor_actual,despues:c.valor_propuesto})),
    aprobadoPor:approver,destino:drive?'drive':'local',
    ...(drive?{drive:{fileId:drive.after?.id||drive.fileId,respaldo:drive.backup,revision:drive.revision,enlace:drive.link,sha:drive.sha}}:{}),
    ...(error?{estado:'error',error}:{estado:'aplicado'})}
}
