// Acciones humanas sobre una sugerencia del expediente, compartidas por Control del expediente y Casos.
// Aprobar: genera la revisión corregida del PDF, y si el original vive en Google Drive lo actualiza ahí (mismo
// fileId, revisión anterior respaldada y verificada); conserva el historial y vuelve a evaluar el expediente.
import {applySuggestion,evaluateDossier} from '../demo-api.js'
import {getFile,originals} from '../deliveries/client'
import {reevaluate,replaceFiles,fingerprint} from '../expediente.js'
import {writeBack,approvalRecord} from '../drive/writeBack.js'
import {currentToken} from '../drive/sync.js'
import {writtenRef} from '../drive/googleSync.js'
import {announce} from '../activity.js'

export const deps={getFile,evaluate:evaluateDossier}
export const fromDrive=(p,s)=>Boolean(p.projectFiles?.find(f=>f.name===s.documento)?.driveId)

/** Devuelve {next, label, patch} para guardar como versión; ante un error de Drive guarda el registro con saveProject y lanza. */
export async function approveSuggestion(p,s,{saveProject}){
  const decisions=p.expediente?.decisiones||{}
  const ref=p.projectFiles.find(f=>f.name===s.documento)
  if(!ref)throw new Error('Falta el original de '+s.documento+'. Vuelve a adjuntarlo en Documentos.')
  const blob=await getFile(p.id,ref)
  const original=new File([blob],ref.name,{type:blob.type||'application/pdf'})
  const corrected=await applySuggestion(original,s)
  const at=Date.now()
  let written=null
  if(ref.driveId){
    const token=currentToken()
    if(!token)throw new Error('Reconecta Google Drive para actualizar el original. No se modificó ningún archivo.')
    try{written=await writeBack({driveId:ref.driveId,original,corrected,expectedSha:s.sha256,token})}
    catch(err){
      const message=err.message+(err.written?(err.restored?' Se restituyó el contenido original en Drive.':' No se pudo restituir el original en Drive: revisa su historial de versiones.'):'')
      const record=approvalRecord(s,{at,approver:{nombre:'Usuario de la sesión'},drive:{fileId:ref.driveId},error:message})
      saveProject({...p,expediente:{...p.expediente,registro:[...(p.expediente?.registro||[]),record]}})
      throw new Error(message)
    }
  }
  if(written)announce({kind:'upload',provider:'Google Drive',files:[ref.name+(s.revision_propuesta?' · '+s.revision_propuesta:'')]})
  const [stored]=await originals(p.id,[{name:ref.name,file:corrected,source:ref.source}])
  const kept=written?writtenRef(stored,ref,written,at):stored
  const swap=replaceFiles(p,[kept],'Sugerencia aprobada · '+(s.codigo||s.documento)+' '+(s.revision_propuesta||''))
  const approver=written?.user?{nombre:written.user.displayName,cuenta:written.user.emailAddress}:{nombre:'Usuario de la sesión'}
  const record=approvalRecord(s,{at,approver,drive:written})
  const decision={estado:'aprobada',at,revision:s.revision_propuesta,origen:s.origen?.codigo,registro:record.id}
  let next={...p,...swap,driveWrites:written?[...(p.driveWrites||[]),{driveId:ref.driveId,revision:written.revision,at}]:p.driveWrites,
    expediente:{...p.expediente,decisiones:{...decisions,[s.id]:decision},registro:[...(p.expediente?.registro||[]),record]}}
  next=await reevaluate(next,{...deps,motivo:{tipo:'correccion',at,archivos:[ref.name],clave:s.id}})
  return {next,label:'Corrección aprobada · '+(s.codigo||s.documento)+(written?' · Google Drive':''),
    patch:{fingerprint:fingerprint(next.expediente.actual)},
    projectPatch:{projectFiles:next.projectFiles,fileVersions:next.fileVersions,driveWrites:next.driveWrites,expediente:next.expediente}}
}

export const rejectSuggestion=(p,s)=>({...p,expediente:{...p.expediente,decisiones:{...(p.expediente?.decisiones||{}),[s.id]:{estado:'rechazada',at:Date.now()}}}})

// Abre el original guardado de un documento del proyecto en otra pestaña.
export async function openDocument(p,name){
  const ref=p.projectFiles?.find(f=>f.name===name||f.name.includes(name))
  if(!ref)throw new Error('No hay una copia de '+name+' en este navegador.')
  const blob=await getFile(p.id,ref)
  const url=URL.createObjectURL(new File([blob],ref.name,{type:blob.type||'application/pdf'}))
  window.open(url,'_blank','noopener')
  setTimeout(()=>URL.revokeObjectURL(url),60000)
}
