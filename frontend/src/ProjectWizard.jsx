import {originals,remote} from './deliveries/client'
import React, {useEffect, useRef, useState} from 'react'
import CoverPicker from './CoverPicker'
import {Check, ChevronDown, CloudUpload, FileText, Files, X, Plus, Trash2, ShieldCheck,
  DraftingCompass, FileSpreadsheet, CalendarDays, Layers, ClipboardList, LockKeyhole, FolderSync} from 'lucide-react'
import {stages, templates} from './projectData.js'
import Meeting from './Meeting'
import GoogleDrivePicker from './drive/GoogleDrivePicker'
import './wizard.css'

const guide = [
  [DraftingCompass, 'Planos y modelo BIM', 'Arquitectura, cálculo y especialidades'],
  [ClipboardList, 'Antecedentes técnicos', 'Bases, especificaciones y memorias de cálculo'],
  [FileSpreadsheet, 'Presupuesto', 'Partidas, cubicaciones y precios unitarios'],
  [CalendarDays, 'Programación', 'Carta Gantt, hitos y plazos de entrega'],
  [Layers, 'Estudios y permisos', 'Topografía, suelo y permisos, si corresponden']
]
const examples = ['Planos generales.pdf','Modelo.ifc','Especificaciones.pdf','Presupuesto.xlsx','Carta Gantt.mpp','Estudio de suelo.pdf']
const pastExamples = ['Planos finales.pdf','Plazos y costos reales.xlsx']
const count = n=>n===1?'1 archivo':n+' archivos'
const reference = ()=>({id:crypto.randomUUID(),name:'',files:[]})

function FilePicker({files,update,label,sample=examples,onDriveBusy}){
  const [drag,setDrag]=useState(false)
  const [duplicates,warn]=useState(false)
  function add(selected,source){
    const all=[...files]
    let repeated=false
    for(const f of selected){
      const key=[f.name,f.size,f.lastModified].join('/')
      if(all.some(item=>item.name===f.name)){repeated=true;continue}
      all.push({key,name:f.name,file:f instanceof File?f:null,source})
    }
    warn(repeated)
    update(all)
  }
  return <div className="picker">
    <label className={'drop'+(drag?' dragging':'')}
      onDragOver={e=>{e.preventDefault();setDrag(true)}}
      onDragLeave={()=>setDrag(false)}
      onDrop={e=>{e.preventDefault();setDrag(false);add(e.dataTransfer.files)}}>
      <input type="file" multiple aria-label={label} onChange={e=>{add(e.target.files);e.target.value=''}}/>
      <CloudUpload size={26}/>
      <span>Arrastra archivos o <b>selecciónalos aquí</b></span>
      <small>PDF, DWG, IFC, RVT, Excel, MPP, ZIP y otros</small>
    </label>
    {onDriveBusy&&<GoogleDrivePicker onBusy={onDriveBusy} onImport={items=>add(items,'drive')}/>}
    {duplicates&&<small role="alert">Se omitieron los nombres repetidos. Asigna un nombre distinto a cada revisión.</small>}
    {files.length>0 && <div className="chosen" aria-label={label}>
      {files.map(f=><div key={f.key}>
        <FileText size={16}/><span title={f.name}>{f.name}{f.source==='drive'&&' · Google Drive'}</span>
        <button type="button" aria-label={'Quitar '+f.name} onClick={()=>update(files.filter(item=>item!==f))}><X size={16}/></button>
      </div>)}
    </div>}
    <div className="file-meta">
      <small aria-live="polite">{files.length?count(files.length):'Selecciona al menos un archivo.'}</small>
      {!files.length&&<button type="button" className="text-action" onClick={()=>add(sample.map(name=>({name:name+' · Ejemplo'})))}>Usar archivos de ejemplo</button>}
    </div>
  </div>
}

function Review({matched,finish}){
  const [part,setPart]=useState(0)
  const messages=['Revisando los archivos del proyecto…',matched?'Buscando coincidencias con obras anteriores…':'Contrastando planos, costos y plazos…','Acordando la planificación inicial…']
  useEffect(()=>{
    const timer=setTimeout(()=>part===2?finish():setPart(part+1),2200)
    return ()=>clearTimeout(timer)
  },[part,finish])
  return <div className="review">
    <h2 id="modal-title">Mesa de revisión</h2>
    <p className="wizard-copy">El equipo está revisando tu proyecto.</p>
    <Meeting/>
    <p role="status">{messages[part]}</p>
    <div className="review-bar"><i/></div>
    <small>Simulación de revisión técnica</small>
  </div>
}

export default function ProjectWizard({create,close}){
  const [error,fail]=useState('')
  const saving=useRef(false)
  const [step,go]=useState(0)
  const [details,setDetails]=useState({name:'',location:'',model:'obra',stage:0,agent:'Aurora'})
  const [request,setRequest]=useState('')
  const [cover,setCover]=useState(null)
  const [files,setFiles]=useState([])
  const [driveBusy,setDriveBusy]=useState(false)
  const [previous,setPrevious]=useState([])
  const [compare,setCompare]=useState(false)
  const heading=useRef(null)
  useEffect(()=>{
    if(!heading.current)return
    heading.current.closest('dialog').scrollTop=0
    heading.current.focus({preventScroll:true})
  },[step])
  const field=key=>({name:key,value:details[key],onChange:e=>setDetails({...details,[key]:e.target.value})})
  const historic=compare?previous.filter(item=>item.files.length):[]
  const addProject=()=>setPrevious([...previous,reference()])
  function change(id,patch){
    setPrevious(previous.map(item=>item.id===id?{...item,...patch}:item))
  }
  async function finish(){
    if(saving.current)return
    saving.current=true
    const id=crypto.randomUUID()
    let projectFiles
    try{projectFiles=await originals(id,files)}
    catch(err){saving.current=false;fail('No se pudieron guardar los archivos. '+err.message);go(1);return}
    create({...details,id,projectFiles,request:request.trim(),documents:files.map(f=>f.name),previous:historic.map(h=>({name:h.name,files:h.files.map(f=>f.name)})),cover:cover||details.model,name:details.name.trim(),location:details.location.trim(),
      stage:Number(details.stage),agent:details.agent.trim()||'Asistente',favorite:false,
      overview:'Archivos del proyecto en la demo: '+files.length+'. Proyectos anteriores: '+historic.length+'.',
      next:'Revisa los antecedentes seleccionados con el equipo antes de confirmar la planificación.'})
    go(4)
  }
  if(step===3)return <Review matched={!!historic.length} finish={finish}/>
  if(step===4)return <div className="review success" role="status">
    <div className="seal"><Check size={45}/></div>
    <h2 id="modal-title" tabIndex={-1} ref={heading}>Válido</h2>
    <p className="wizard-copy"><strong>{details.name}</strong> ya está en Mis proyectos.</p>
    <div className="summary">
      <span><Files size={19}/>{count(files.length)} del proyecto</span>
      {historic.length>0&&<span><FolderSync size={19}/>{historic.length===1?'1 proyecto anterior':historic.length+' proyectos anteriores'}</span>}
    </div>
    <small>Resultado de demostración. No acredita una revisión técnica.</small>
    <button className="primary" onClick={close}>Ver mis proyectos</button>
  </div>
  const disabled=step===1?(!files.length||driveBusy):step===2&&compare&&historic.length!==previous.length
  return <>
    <h2 id="modal-title" tabIndex={-1} ref={heading}>Nuevo proyecto</h2>
    {error&&step===1&&<p role="alert">{error}</p>}
    <ol className="wizard-steps">{['Datos','Archivos','Referencias'].map((title,i)=>
      <li key={title} aria-current={step===i?'step':undefined} className={step>=i?'current':''}>
        <span>{step>i?<Check size={15}/>:i+1}</span>{title}
      </li>)}</ol>
    <form onSubmit={e=>{e.preventDefault();if(!disabled)go(step+1)}}>
      {step===0&&<div className="first-step">
        <CoverPicker value={cover||details.model} select={setCover}/>
        <div className="project-fields">
        <label>Nombre del proyecto<input required pattern=".*\S.*" maxLength={55} placeholder="Ej. Edificio Alameda" {...field('name')}/></label>
        <div className="wizard-pair">
          <label>Ubicación<input required pattern=".*\S.*" maxLength={58} placeholder="Comuna, ciudad" {...field('location')}/></label>
          <label>Etapa<div className="wizard-select"><select {...field('stage')}>{stages.map((s,i)=><option key={s} value={i}>{s}</option>)}</select><ChevronDown size={17}/></div></label>
        </div>
        <label>Tipo de proyecto<div className="wizard-select">
          <select name="model" value={details.model} onChange={e=>setDetails({...details,model:e.target.value})}>
            {Object.entries(templates).map(([id,t])=><option key={id} value={id}>{t.type}</option>)}
          </select><ChevronDown size={17}/></div></label>
        <label>Solicitud del mandante<input value={request} maxLength={400} placeholder="Ej. Ampliar la superficie en 800 m²" onChange={e=>setRequest(e.target.value)}/></label>
        <label>Nombre del agente<input maxLength={20} placeholder="Ej. Aurora" {...field('agent')}/></label>
      </div></div>}
      {step===1&&<>
        <div><h3>Archivos del proyecto</h3>
          <p className="wizard-copy">Adjunta los antecedentes disponibles para esta etapa.</p></div>
        <div className="guide">{guide.map(([Icon,title,desc])=><div key={title}>
          <Icon size={18}/><div><b>{title}</b><small>{desc}</small></div></div>)}</div>
        <FilePicker files={files} update={setFiles} label="Archivos del proyecto actual" onDriveBusy={setDriveBusy}/>
      </>}
      {step===2&&<>
        <div><h3>¿Quieres subir proyectos anteriores?</h3>
          <p className="wizard-copy">Este paso es opcional.</p></div>
        <div className="compare-info"><FolderSync size={25}/><div><b>Encuentra coincidencias entre obras</b>
          <p>El agente puede encontrar obras similares por tipo, superficie y partidas. Sus plazos y costos reales sirven de referencia para planificar el nuevo proyecto.</p></div></div>
        <div className="choices">
          <button type="button" aria-pressed={compare} onClick={()=>{setCompare(true);if(!previous.length)addProject()}}>Sí, subir proyectos</button>
          <button type="button" aria-pressed={!compare} onClick={()=>setCompare(false)}>Omitir este paso</button>
        </div>
        {compare&&<div className="references">
          {previous.map((item,i)=><fieldset key={item.id}>
            <div className="reference-title"><label htmlFor={item.id}>Proyecto anterior {i+1}</label>
              {previous.length>1&&<button type="button" aria-label={'Eliminar proyecto anterior '+(i+1)} onClick={()=>setPrevious(previous.filter(x=>x.id!==item.id))}><Trash2 size={17}/></button>}
            </div>
            <input id={item.id} placeholder="Nombre de la obra (opcional)" maxLength={60} value={item.name} onChange={e=>change(item.id,{name:e.target.value})}/>
            <FilePicker sample={pastExamples} label={'Archivos del proyecto anterior '+(i+1)} files={item.files} update={files=>change(item.id,{files})}/>
          </fieldset>)}
          <button type="button" className="text-action" onClick={addProject}><Plus size={17}/>Agregar otro proyecto</button>

        </div>}
      </>}
      {step>0&&<small className="privacy"><LockKeyhole size={14}/>{step===1?(remote?'Se subirán los originales al servicio configurado.':'Los originales se conservan en este navegador para preparar entregas. Usa archivos de prueba.'):'De las obras anteriores solo se guardan los nombres de los archivos.'}</small>}
      <footer>
        {step>0&&<button type="button" className="back" disabled={driveBusy} onClick={()=>go(step-1)}>Atrás</button>}
        <button type="submit" className="primary" disabled={disabled}>{step===2?<><ShieldCheck size={18}/>Validar proyecto</>:'Continuar'}</button>
      </footer>
    </form>
  </>
}
