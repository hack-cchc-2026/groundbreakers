import React,{useEffect,useState} from 'react'
import {readAudit,approveAudit,downloadAudit} from './demo-api.js'
import './audit.css'

export function AuditLinks({audit}){
  if(!audit)return null
  const files=audit.files.filter(file=>file.url)
  return <div className="audit-links">
    {audit.correo.estado==='enviado'&&<p>Informe PDF enviado al equipo.</p>}
    {audit.correo.estado==='error'&&<p role="status">La auditoría está disponible. El correo quedó pendiente.</p>}
    {files.length>0&&<ul aria-label="Casos de auditoría">{files.map(file=>
      <li key={file.url}><a href={new URL(file.url).hash}>Revisar auditoría de {file.name}</a></li>
    )}</ul>}
  </div>
}

export default function AuditCase({route}){
  const [, , id, position, token]=route.split('/')
  const [data,show]=useState(null)
  const [selected,select]=useState([])
  const [error,fail]=useState('')
  const [busy,working]=useState(false)
  useEffect(()=>{
    let active=true
    readAudit(id,position,token).then(result=>{if(active){show(result);select(result.approved||[])}})
      .catch(err=>{if(active)fail(err.message)})
    return ()=>{active=false}
  },[id,position,token])

  async function confirm(){
    if(busy||!selected.length)return
    working(true);fail('')
    try{show(await approveAudit(id,position,token,selected))}
    catch(err){fail(err.message)}
    finally{working(false)}
  }
  async function download(){
    working(true);fail('')
    try{
      const response=await downloadAudit(id,position,token)
      const url=URL.createObjectURL(await response.blob())
      const original=data.file.name
      const dot=original.lastIndexOf('.')
      const a=document.createElement('a')
      a.href=url
      a.download=original.slice(0,dot)+'-corregido'+original.slice(dot)
      a.click()
      setTimeout(()=>URL.revokeObjectURL(url),1000)
    }catch(err){fail(err.message)}
    finally{working(false)}
  }
  return <main className="audit-case">
    <header><a href="#/proyectos"><img src="/mark.svg" alt=""/>GroundZero</a></header>
    <section>
      <h1>{data?.file.name||'Caso de auditoría'}</h1>
      {error&&<p role="alert">{error}</p>}
      {!data&&!error&&<p role="status">Cargando auditoría…</p>}
      {data&&<>
        <p>{data.project} · {data.file.editable?'Formato editable':'Corrección en la herramienta de origen'}</p>
        <h2>Hallazgos y revisión</h2>
        {data.file.findings.length===0?<p>Sin hallazgos en los controles aplicados.</p>:
          <ul className="audit-findings">{data.file.findings.map(({nivel,donde,texto,correccion},i)=>
            <li key={i}><strong>{donde} · {nivel==='error'?'Problema':'Aviso'}</strong>
              <p>{texto}</p>{correccion&&<p>{correccion}</p>}</li>
          )}</ul>}
        {data.changes.length>0&&<fieldset disabled={busy||data.download_ready}>
          <legend>Cambios propuestos</legend>
          {data.changes.map(change=><label className="audit-change" key={change.id}>
            <input type="checkbox" checked={selected.includes(change.id)}
              onChange={event=>select(current=>event.target.checked?[...current,change.id]:current.filter(id=>id!==change.id))}/>
            <span><strong>{change.where}</strong><span>{change.reason}</span>
              <span className="audit-diff"><del>{String(change.before)}</del><ins>{String(change.after)}</ins></span></span>
          </label>)}
        </fieldset>}
        {data.download_ready?<button type="button" className="primary" disabled={busy} onClick={download}>Descargar versión corregida</button>:
          data.changes.length>0?<button type="button" className="primary" disabled={busy||!selected.length} onClick={confirm}>
            {busy?'Generando versión…':'Confirmar cambios seleccionados'}</button>:
            data.file.state!=='clean'&&<p>Revisa las acciones indicadas antes de generar una nueva revisión en la herramienta de origen.</p>}
      </>}
    </section>
  </main>
}
