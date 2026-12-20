import React,{useState} from 'react'
import {ShieldCheck,FileText,Check,X,RefreshCw,GitCompareArrows,Scale,CircleAlert,FolderOpen} from 'lucide-react'
import {applySuggestion,evaluateDossier} from '../demo-api.js'
import {getFile,originals} from '../deliveries/client'
import {reevaluate,replaceFiles,fingerprint,tone,readable} from '../expediente.js'
import {caseFor,controlKey,suggestionKey} from '../expedienteCases.js'
import {numberOf} from '../caseReview.js'
import {date} from './study'
import {writeBack,approvalRecord} from '../drive/writeBack.js'
import {connected,currentToken} from '../drive/sync.js'
import {isLinked,writtenRef} from '../drive/googleSync.js'
import GoogleDrivePicker,{configured as driveConfigured} from '../drive/GoogleDrivePicker'
import './compliance.css'

const where=f=>[f.archivo,f.revision,f.ubicacion].filter(Boolean).join(' · ')
const pillFor={'CUMPLE':'green','NO CUMPLE':'red','NO VERIFICABLE':'amber'}

// Control determinista del expediente: norma de la comuna y zona, coherencia entre documentos y cambios
// propuestos. Cada sugerencia espera la decisión de una persona.
// Botón «Ver caso»: cada hallazgo vigente tiene su caso en Casos (lo crea la conciliación del portafolio).
function CaseLink({items,id,open}){
  const item=caseFor(items||[],id)
  if(!item||!open)return null
  return <button className="soft case-link" onClick={()=>open(item.id)}><FolderOpen size={15}/>Ver caso · {numberOf(item.id)}{item.closed?' · Cerrado':''}</button>
}

export default function Compliance({p,commit,saveProject,items,openCase,drive}){
  const [busy,setBusy]=useState('')
  const [error,fail]=useState('')
  const e=p.expediente?.actual
  const decisions=p.expediente?.decisiones||{}
  const files=(p.projectFiles||[]).filter(f=>readable(f.name))
  if(!e&&!files.length)return null
  const deps={getFile,evaluate:evaluateDossier}
  async function run(label,task){
    setBusy(label);fail('')
    try{await task()}catch(err){fail(err.message||'No se pudo completar la revisión.')}
    finally{setBusy('')}
  }
  const evaluate=()=>run('evaluar',async()=>{
    // Documentos vinculados a Google Drive: primero se traen las revisiones pendientes. Si Drive sincronizó y evaluó,
    // esa evaluación ya es la vigente. Si no se pudo consultar, se evalúa la copia guardada y se advierte.
    let copiaLocal=null
    if(drive&&isLinked(p)){
      const sync=await drive.syncNow(p)
      if(sync.ok&&sync.changed)return
      if(!sync.ok)copiaLocal={motivo:sync.error||'No se pudo consultar Google Drive.',at:Date.now()}
    }
    let next=await reevaluate(p,deps)
    next={...next,expediente:{...next.expediente,actual:{...next.expediente.actual,copiaLocal}}}
    const print=fingerprint(next.expediente.actual)
    // Sin documentos nuevos no hay versión nueva del estudio: solo se actualiza la evaluación.
    if(JSON.stringify(print)===JSON.stringify(p.versions?.at(-1)?.data?.fingerprint))saveProject(next)
    else commit({fingerprint:print},'Evaluación del expediente','summary',null,{expediente:next.expediente})
  })
  const fromDrive=s=>Boolean(p.projectFiles?.find(f=>f.name===s.documento)?.driveId)
  // Aprobación humana explícita: genera la revisión corregida y, si el original vive en Drive, lo actualiza ahí.
  const approve=s=>run(s.id,async()=>{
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
    const [stored]=await originals(p.id,[{name:ref.name,file:corrected,source:ref.source}])
    const kept=written?writtenRef(stored,ref,written,at):stored
    const swap=replaceFiles(p,[kept],'Sugerencia aprobada · '+(s.codigo||s.documento)+' '+(s.revision_propuesta||''))
    const approver=written?.user?{nombre:written.user.displayName,cuenta:written.user.emailAddress}:{nombre:'Usuario de la sesión'}
    const record=approvalRecord(s,{at,approver,drive:written})
    const decision={estado:'aprobada',at,revision:s.revision_propuesta,origen:s.origen?.codigo,registro:record.id}
    let next={...p,...swap,driveWrites:written?[...(p.driveWrites||[]),{driveId:ref.driveId,revision:written.revision,at}]:p.driveWrites,
      expediente:{...p.expediente,decisiones:{...decisions,[s.id]:decision},registro:[...(p.expediente?.registro||[]),record]}}
    next=await reevaluate(next,deps)
    commit({fingerprint:fingerprint(next.expediente.actual)},'Corrección aprobada · '+(s.codigo||s.documento)+(written?' · Google Drive':''),'summary',null,
      {projectFiles:next.projectFiles,fileVersions:next.fileVersions,driveWrites:next.driveWrites,expediente:next.expediente})
  })
  const reject=s=>saveProject({...p,expediente:{...p.expediente,decisiones:{...decisions,[s.id]:{estado:'rechazada',at:Date.now()}}}})
  if(!e)return <section className="panel compliance">
    <div className="intro-line"><h3><ShieldCheck/>Control del expediente</h3>
      <button className="primary" disabled={!!busy} onClick={evaluate}><RefreshCw size={16}/>{busy?'Evaluando…':'Evaluar expediente'}</button></div>
    <p>Compara los documentos con la norma de su comuna y zona y revisa que coincidan entre sí.</p>
    {error&&<p className="bad" role="alert">{error}</p>}
  </section>
  const n=e.normativa||{}
  const changed=(e.cambios?.documentos||[]).filter(d=>d.estado!=='sin_cambios')
  return <section className="panel compliance" aria-labelledby="compliance-title">
    <div className="intro-line">
      <h3 id="compliance-title"><ShieldCheck/>Control del expediente</h3>
      <button className="soft" disabled={!!busy} onClick={evaluate}><RefreshCw size={16}/>{busy==='evaluar'?'Evaluando…':'Volver a evaluar'}</button>
    </div>
    <div className="compliance-status">
      <span className={'pill '+tone(e.estado)}>{e.estado}</span>
      <p><strong>{e.resumen.normativas}</strong> {e.resumen.normativas===1?'discrepancia normativa':'discrepancias normativas'} · <strong>{e.resumen.documentales}</strong> {e.resumen.documentales===1?'discrepancia documental':'discrepancias documentales'}{e.resumen.no_verificables>0&&<> · <strong>{e.resumen.no_verificables}</strong> sin verificar</>}</p>
      <div className="maturity" title={e.madurez.controles_cumplidos+' de '+e.madurez.controles+' controles'}>
        <small>Madurez {e.madurez.porcentaje} %</small><i style={{'--value':e.madurez.porcentaje+'%'}}/></div>
    </div>
    <small className="compliance-note">{e.aviso} Evaluado el {date(e.at)}.</small>
    {e.copiaLocal&&<p className="bad" role="alert"><strong>Resultado con una copia anterior:</strong> {e.copiaLocal.motivo} Los documentos de Google Drive pueden tener revisiones más nuevas; este resultado no está actualizado.</p>}
    {error&&<p className="bad" role="alert">{error}</p>}

    <h4><Scale size={16}/>Normativa{n.comuna?' · '+n.comuna+' · zona '+n.zona:''}</h4>
    <p>{n.resumen}{n.reutilizado?' Sus datos no cambiaron: se conserva el resultado anterior.':''}</p>
    {n.norma&&<small className="source"><FileText size={13}/>{n.norma.url?<a href={n.norma.url+(n.norma.pagina?'#page='+n.norma.pagina:'')} target="_blank" rel="noreferrer">{n.norma.cita}</a>:n.norma.cita} · {n.norma.base}</small>}
    {n.controles?.length>0&&<div className="study-scroll"><table className="compliance-table">
      <thead><tr><th>Control</th><th>Proyecto</th><th>Límite</th><th>Estado</th><th>Dato de origen</th></tr></thead>
      <tbody>{n.controles.map(c=><tr key={c.regla} className={c.estado==='NO CUMPLE'?'changed':''}>
        <th>{c.nombre}</th><td>{c.valor==null?'Sin dato':c.detalle.split(' frente')[0]}</td><td>{c.limite.toLocaleString('es-CL')}{c.unidad&&' '+c.unidad}</td>
        <td><span className={'pill '+pillFor[c.estado]}>{c.estado}</span></td>
        <td>{c.fuentes.map(f=><small key={f.archivo+f.texto} className="source" title={f.texto||''}><FileText size={13}/>{where(f)}</small>)}
          {c.correccion&&<p className="fix">{c.correccion}</p>}{c.estado==='NO VERIFICABLE'&&<p className="fix">{c.detalle}</p>}
          {c.estado!=='CUMPLE'&&<CaseLink items={items} id={controlKey(c)} open={openCase}/>}</td>
      </tr>)}</tbody></table></div>}

    <h4><GitCompareArrows size={16}/>Coherencia entre documentos</h4>
    {!e.discrepancias.length&&<p>Los documentos coinciden en los datos que comparten.</p>}
    {e.discrepancias.map(s=>{
      const decision=s.decision||decisions[s.id]
      return <article className="suggestion" key={s.id}>
        <header><CircleAlert size={17}/><div><strong>{s.descripcion}</strong>
          <small>Agente de {s.agente}{s.origen?' · Origen '+(s.origen.codigo||s.origen.archivo)+(s.origen.revision?' '+s.origen.revision:''):''} · {s.edicion}</small></div></header>
        {s.cambios.length>0&&<div className="study-scroll"><table className="compliance-table">
          <thead><tr><th>Documento</th><th>Ubicación</th><th>Valor actual</th><th>Valor propuesto</th><th>Motivo</th></tr></thead>
          <tbody>{s.cambios.map((c,i)=><tr key={i}><td>{s.codigo||s.documento}{s.revision?' '+s.revision:''}</td><td>{c.ubicacion}{c.texto_actual?' · «'+c.texto_actual.trim()+'»':''}</td>
            <td>{c.valor_actual}</td><td><strong>{c.valor_propuesto}</strong></td><td>{c.motivo}</td></tr>)}</tbody>
        </table></div>}
        {s.sin_rector?.map((c,i)=><p key={i} className="fix">{c.nombre}: {c.valor_actual} en {c.ubicacion}. {c.motivo}</p>)}
        <div className="tools">
          {decision?.estado==='rechazada'&&<span className="pill amber">Rechazada · la discrepancia sigue abierta</span>}
          {s.aplicable&&fromDrive(s)&&!connected()?<GoogleDrivePicker disabled={!!busy} onBusy={()=>{}} onReconnect={()=>fail('')}/>
            :s.aplicable&&<button className="primary" disabled={!!busy} onClick={()=>approve(s)}><Check size={16}/>{busy===s.id?'Aplicando…':fromDrive(s)?'Aprobar y actualizar en Drive':'Aprobar y corregir '+(s.codigo||s.documento)}</button>}
          {decision?.estado!=='rechazada'&&<button className="soft" disabled={!!busy} onClick={()=>reject(s)}><X size={16}/>Rechazar</button>}
          <CaseLink items={items} id={suggestionKey(s)} open={openCase}/>
        </div>
        {s.aplicable&&fromDrive(s)&&<small className="compliance-note">{connected()?'Se actualizará el mismo archivo de Drive (mismo enlace y carpeta). La revisión anterior queda respaldada en su historial.':driveConfigured?'El original está en Google Drive. Reconecta tu cuenta para aprobar la corrección.':'El original está en Google Drive, pero este entorno no tiene configurada la conexión (VITE_GOOGLE_DRIVE_*). No se modificará ningún archivo.'}</small>}
      </article>})}

    {(p.expediente?.registro||[]).length>0&&<details className="compliance-changes">
      <summary>Registro de correcciones · {p.expediente.registro.length}</summary>
      <ul className="agent-runs">{[...p.expediente.registro].reverse().map(r=><li key={r.id} className={r.estado==='aplicado'?'ran':''}>
        <b>{date(r.at)} · {r.codigo||r.archivo} {r.revision.antes||''}{r.revision.despues?' → '+r.revision.despues:''}</b> · {r.estado==='aplicado'?'Aprobada por '+r.aprobadoPor.nombre+(r.aprobadoPor.cuenta?' ('+r.aprobadoPor.cuenta+')':''):'Error: '+r.error}
        {' · '}{r.cambios.filter(c=>!['revision','referencia'].includes(c.campo)).map(c=>c.nombre.toLowerCase()+' '+c.antes+' → '+c.despues).join(', ')}
        {r.drive&&r.estado==='aplicado'&&<> · Drive rev. {r.drive.revision} (respaldo {r.drive.respaldo}){r.drive.enlace&&<> · <a href={r.drive.enlace} target="_blank" rel="noreferrer">Abrir en Drive</a></>}</>}
      </li>)}</ul>
    </details>}

    {(changed.length>0||e.agentes)&&<details className="compliance-changes">
      <summary>{e.cambios?.primera?'Primera evaluación':'Cambios desde la evaluación anterior'} · {e.agentes.filter(a=>a.ejecutado).length} de {e.agentes.length} agentes ejecutados</summary>
      {!e.cambios?.primera&&changed.map(d=><p key={d.archivo}><strong>{d.archivo}</strong> · {d.estado}{d.revision?' · '+(d.revision_anterior||'?')+' → '+d.revision:''}
        {Array.isArray(d.campos)&&d.campos.length>0&&typeof d.campos[0]==='object'?': '+d.campos.map(c=>c.nombre.toLowerCase()+' '+c.antes+' → '+c.despues).join(', '):''}</p>)}
      <ul className="agent-runs">{e.agentes.map(a=><li key={a.agente} className={a.ejecutado?'ran':''}><b>{a.agente}</b> {a.ejecutado?'ejecutado':'sin cambios'} · {a.motivo}</li>)}</ul>
      {[...(e.sin_lectura||[]),...(e.superpuestos||[])].map(x=><p key={x.archivo} className="fix">{x.archivo}: {x.detalle}</p>)}
      {(p.fileVersions||[]).length>0&&<p className="fix">Versiones anteriores conservadas: {p.fileVersions.map(f=>f.name).join(', ')}.</p>}
    </details>}
  </section>
}
