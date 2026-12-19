import {originals,remote} from './deliveries/client'
import React, {useEffect, useRef, useState} from 'react'
import CoverPicker from './CoverPicker'
import {Check, ChevronDown, CloudUpload, FileText, Files, X, Plus, Trash2, ShieldCheck, ScanSearch, CircleAlert, FileX,
  DraftingCompass, FileSpreadsheet, CalendarDays, Layers, ClipboardList, LockKeyhole, FolderSync, Mail} from 'lucide-react'
import {stages, templates} from './projectData.js'
import {previewFiles} from './demo-api.js'
import Meeting from './Meeting'
import CloudFilePickers, {cloudSourceName} from './drive/CloudFilePickers'
import './wizard.css'

const guide = [
  [DraftingCompass, 'Planos y modelo BIM', 'Arquitectura, cálculo y especialidades'],
  [ClipboardList, 'Ficha y antecedentes técnicos', 'Nombre, comuna, superficies y especificaciones'],
  [FileSpreadsheet, 'Presupuesto', 'Partidas, cubicaciones y precios unitarios'],
  [CalendarDays, 'Programación', 'Carta Gantt, hitos y plazos de entrega'],
  [Layers, 'Estudios y permisos', 'Topografía, suelo y permisos, si corresponden']
]
// Archivos de ejemplo con datos sintéticos: pasan por la misma lectura que los archivos reales.
const exampleFiles = ['ficha-proyecto-ejemplo.xlsx','especificaciones-ejemplo.pdf']
// Solo en desarrollo, con ?ensayo=1. La compilación de producción excluye los PDF.
const samples=import.meta.env.DEV && new URLSearchParams(location.search).get('ensayo')==='1'
  ? ['PR-A01','NU-A02','LC-A03','PR-H09','PR-H10','PR-H11'] : []
async function loadFixture(code){
  if(import.meta.env.DEV && samples.includes(code)){
    const {loadTestFiles}=await import('./testFiles.js')
    return loadTestFiles(code)
  }
  throw new Error('El ensayo solo está disponible en desarrollo.')
}
const readable = /\.(xlsx|pdf)$/i
const MAX_READ_BYTES = 10 * 1024 * 1024  // el agente no lee archivos más grandes: no se suben a lectura
const count = n=>n===1?'1 archivo':n+' archivos'
const reference = ()=>({id:crypto.randomUUID(),name:'',files:[]})
const number = new Intl.NumberFormat('es-CL',{maximumFractionDigits:2})
const facts = [
  ['pisos','Pisos'],['subterraneos','Subterráneos'],['altura_m','Altura','m'],['altura_entrepiso_m','Altura de entrepiso','m'],
  ['terreno_m2','Superficie de terreno','m²'],['superficie_planta_m2','Superficie de planta','m²'],
  ['superficie_total_m2','Superficie total','m²'],['sup_media_unidad_m2','Superficie media por unidad','m²'],
  ['unidades','Unidades'],['estacionamientos','Estacionamientos'],['presupuesto_total_uf','Presupuesto total','UF'],
  ['plazo_dias','Plazo','días'],['location.zona_prc','Zona del plan regulador'],['location.direccion','Dirección'],
  ['estructura','Estructura'],['materialidad','Materialidad'],['especialidades','Especialidades']
]
const show = (value,unit)=>Array.isArray(value)?value.join(', '):typeof value==='number'?number.format(value)+(unit?' '+unit:''):value
// Tipología de la ficha → maqueta del catálogo. Equipamiento no basta para elegir una: la persona la indica.
function modelFor(fields){
  const typology=fields.typology?.valor,floors=fields.pisos?.valor
  if(typology==='oficinas')return 'torres'
  if(typology==='residencial')return floors!=null&&floors<=2?'casas':'obra'
  if(typology==='mixto')return 'obra'
  return null
}
function summary(fields,model,change){
  const value=key=>fields[key]?.valor
  const parts=[templates[model].type+(value('pisos')?' de '+value('pisos')+' pisos':''),
    value('superficie_total_m2')&&'con '+number.format(value('superficie_total_m2'))+' m² construidos',
    value('location.comuna')&&'en '+value('location.comuna')].filter(Boolean)
  const money=[change?.costo_cambio_uf&&'costo del cambio de '+number.format(change.costo_cambio_uf.valor)+' UF',value('presupuesto_total_uf')&&'presupuesto de '+number.format(value('presupuesto_total_uf'))+' UF',
    value('plazo_dias')&&'plazo de '+number.format(value('plazo_dias'))+' días'].filter(Boolean)
  return parts.join(' ')+'.'+(money.length?' Los archivos indican '+money.join(' y ')+'.':'')
}

function FilePicker({files,update,label,load,cloudBusy,setCloudBusy}){
  const [drag,setDrag]=useState(false)
  const [duplicates,warn]=useState(false)
  const [loading,setLoading]=useState(false)
  function add(selected,extra={}){
    const all=[...files]
    let repeated=false
    for(const f of selected){
      const key=[f.name,f.size,f.lastModified].join('/')
      if(all.some(item=>item.name===f.name)){repeated=true;continue}
      all.push({key,name:f.name,file:f instanceof File?f:null,...extra})
    }
    warn(repeated)
    update(all)
  }
  const [sampleError,setSampleError]=useState('')
  async function examples(loader){
    setSampleError('')
    setLoading(true)
    try{add(await loader(),{example:true})}
    catch{setSampleError('No se pudieron abrir los ejemplos. Intenta de nuevo.')}
    finally{setLoading(false)}
  }
  return <div className="picker">
    <label className={'drop'+(drag?' dragging':'')}
      onDragOver={e=>{e.preventDefault();if(!loading)setDrag(true)}}
      onDragLeave={()=>setDrag(false)}
      onDrop={e=>{e.preventDefault();setDrag(false);if(!loading)add(e.dataTransfer.files)}}>
      <input type="file" multiple disabled={loading} aria-label={label} onChange={e=>{add(e.target.files);e.target.value=''}}/>
      <CloudUpload size={26}/>
      <span>Arrastra archivos o <b>selecciónalos aquí</b></span>
      <small>PDF, DWG, IFC, RVT, Excel, MPP, ZIP y otros</small>
    </label>
    {setCloudBusy&&<CloudFilePickers busy={cloudBusy} setBusy={setCloudBusy} disabled={loading}
      onImport={(items,source)=>add(items,{source})}/>}
    {duplicates&&<small role="alert">Se omitieron los nombres repetidos. Asigna un nombre distinto a cada revisión.</small>}
    {files.length>0 && <div className="chosen" aria-label={label}>
      {files.map(f=><div key={f.key}>
        <FileText size={16}/><span title={f.name}>{f.name}{cloudSourceName[f.source]&&' · '+cloudSourceName[f.source]}</span>
        <button type="button" aria-label={'Quitar '+f.name} onClick={()=>update(files.filter(item=>item!==f))}><X size={16}/></button>
      </div>)}
    </div>}
    <div className="file-meta">
      <small aria-live="polite">{files.length?count(files.length):'Selecciona al menos un archivo.'}</small>
      {load&&!files.length&&<button type="button" className="text-action" disabled={loading||Boolean(cloudBusy)} onClick={()=>examples(load)}>{loading?'Cargando ejemplos…':'Usar archivos de ejemplo'}</button>}
    </div>
    {sampleError&&<small role="alert">{sampleError}</small>}
    {samples.length>0&&!files.length&&<div className="file-meta">Ensayo local
      {samples.filter(code=>code.includes(load?'-A':'-H')).map(code=>
        <button className="text-action" type="button" disabled={loading||Boolean(cloudBusy)} key={code}
          onClick={()=>examples(()=>loadFixture(code))}>{code}</button>)}
    </div>}
  </div>
}

async function loadExamples(){
  return Promise.all(exampleFiles.map(async name=>{
    const response=await fetch('/ejemplos/'+name)
    if(!response.ok)throw new Error('Sin ejemplos')
    return new File([await response.blob()],name,{lastModified:0})
  }))
}

function Source({item,missing='Falta en los archivos'}){
  return item?<small className="source" title={item.fuente.archivo+' · '+item.fuente.ubicacion}><FileText size={13}/>{item.fuente.ubicacion} · {item.fuente.archivo}</small>
    :<small className="source missing"><CircleAlert size={13}/>{missing}</small>
}

function problemCount(list){
  const errors=list.filter(p=>p.nivel==='error').length
  return errors?(errors===1?'1 problema':errors+' problemas')+' por corregir':(list.length===1?'1 aviso':list.length+' avisos')
}

function Extracted({reading,files,details,setDetails,request,setRequest,cover,setCover}){
  if(reading.status==='loading')return <div className="reading" role="status">
    <ScanSearch size={26}/><b>Leyendo {count(files.length)}…</b>
    <small>El agente busca el nombre, la ubicación, las superficies y el presupuesto.</small>
    <div className="review-bar"><i/></div>
  </div>
  const result=reading.result
  const fields=result?.campos||{}
  const found=facts.filter(([key])=>fields[key])
  const absent=facts.filter(([key])=>!fields[key])
  const examples=files.length>0&&files.every(f=>f.example)
  const field=key=>({name:key,value:details[key],onChange:e=>setDetails({...details,[key]:e.target.value})})
  return <>
    <div><h3>Valida los datos del proyecto</h3>
      <p className="wizard-copy">{Object.keys(fields).length?'El agente los encontró en tus archivos. Revisa cada dato y corrige lo que no corresponda.':'Completa los datos que no se encontraron en los archivos.'}</p></div>
    {reading.error&&<p className="notice" role="alert"><CircleAlert size={17}/>{reading.error}</p>}
    {result?.archivos?.length>0&&<ul className="file-report" aria-label="Lectura de archivos">
      {result.archivos.map(a=><li key={a.archivo} className={a.estado+(a.problemas?.some(p=>p.nivel==='error')?' corregir':'')}>
        {a.problemas?.some(p=>p.nivel==='error')?<CircleAlert size={15}/>:a.estado==='leido'?<Check size={15}/>:<FileX size={15}/>}
        <span title={a.archivo}>{a.archivo}</span>
        <small>{a.problemas?.length?problemCount(a.problemas):a.estado==='leido'?(a.campos===1?'1 dato':a.campos+' datos')+(a.partidas?' · '+a.partidas+' partidas':''):a.detalle}</small>
      </li>)}
    </ul>}
    {!!result?.faltantes?.length&&<p className="notice" role="status">Documentos pendientes · {result.faltantes.join(' · ')}</p>}
    {!!result?.conflictos?.length&&<p className="notice" role="alert">Revisa los datos en conflicto antes de continuar · {result.conflictos.map(c=>c.campo).join(', ')}</p>}
    {mailNotice(result?.correo)}
    <div className="data-fields">
      <div className="data-field"><label>Nombre del proyecto<input required pattern=".*\S.*" maxLength={55} placeholder="Ej. Edificio Alameda" {...field('name')}/></label>
        <Source item={fields.name}/></div>
      <div className="wizard-pair">
        <div className="data-field"><label>Ubicación<input required pattern=".*\S.*" maxLength={58} placeholder="Comuna, ciudad" {...field('location')}/></label>
          <Source item={fields['location.comuna']}/></div>
        <div className="data-field"><label>Tipo de proyecto<div className="wizard-select">
          <select name="model" value={details.model} onChange={e=>{setDetails({...details,model:e.target.value});setCover(null)}}>
            {Object.entries(templates).map(([id,t])=><option key={id} value={id}>{t.type}</option>)}
          </select><ChevronDown size={17}/></div></label>
          <Source item={fields.typology} missing="Elígelo: los archivos no lo indican"/></div>
      </div>
    </div>
    {found.length>0&&<div className="facts">
      <h4>Datos técnicos encontrados</h4>
      <dl>{found.map(([key,title,unit])=><div key={key}><dt>{title}</dt><dd>{show(fields[key].valor,unit)}</dd>
        <Source item={fields[key]}/></div>)}
        {result.cambio?.costo_cambio_uf&&<div><dt>Costo del cambio</dt><dd>{show(result.cambio.costo_cambio_uf.valor,'UF')}</dd>
          <Source item={result.cambio.costo_cambio_uf}/></div>}
        {result.partidas_presupuesto>0&&<div><dt>Partidas de presupuesto</dt><dd>{result.partidas_presupuesto}</dd>
          <small className="source"><FileSpreadsheet size={13}/>Para evaluar costos</small></div>}
      </dl>
      {absent.length>0&&<small className="absent">Sin dato en los archivos: {absent.map(([,title])=>title.toLowerCase()).join(', ')}.</small>}
    </div>}
    <small className="privacy"><LockKeyhole size={14}/>{examples?'Datos sintéticos de los archivos de ejemplo.':(Object.keys(fields).length?'Cada dato indica el archivo y la celda o página de donde salió. ':'')+'Nada queda guardado hasta que confirmes.'}</small>
    <details className="more-options">
      <summary>Etapa, portada y agente</summary>
      <div className="data-fields">
        <div className="wizard-pair">
          <label>Etapa<div className="wizard-select"><select {...field('stage')}>{stages.map((s,i)=><option key={s} value={i}>{s}</option>)}</select><ChevronDown size={17}/></div></label>
          <label>Nombre del agente<input maxLength={20} placeholder="Ej. Aurora" {...field('agent')}/></label>
        </div>
        <label>Solicitud del mandante<input value={request} maxLength={400} placeholder="Ej. Ampliar la superficie en 800 m²" onChange={e=>setRequest(e.target.value)}/></label>
        <CoverPicker value={cover||details.model} select={setCover}/>
      </div>
    </details>
  </>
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

// Aviso del correo de feedback: en cola (API local), enviado o con error (Vercel envía dentro de la petición).
function mailNotice(mail){
  if(!mail||mail.estado==='desactivado')return null
  const failed=mail.estado==='error'||!!mail.ultimo_error
  const text=mail.estado==='enviado'?'Enviamos la revisión de los archivos al correo del grupo «'+mail.grupo+'».'
    :mail.estado==='error'?'No salió el correo con la revisión: '+mail.detalle
    :mail.ultimo_error?'El correo anterior no salió: '+mail.ultimo_error+' Este también fallará hasta corregirlo.'
    :'Enviando la revisión de los archivos al correo del grupo «'+mail.grupo+'».'
  return <p className={'mail-sent'+(failed?' failed':'')} role={failed?'alert':'status'}><Mail size={15}/>{text}</p>
}

export default function ProjectWizard({create,close}){
  const [error,fail]=useState('')
  const saving=useRef(false)
  const [step,go]=useState(0)
  const [details,setDetails]=useState({name:'',location:'',model:'obra',stage:0,agent:'Aurora'})
  const [request,setRequest]=useState('')
  const [cover,setCover]=useState(null)
  const [files,setFiles]=useState([])
  const [reading,setReading]=useState({status:'idle',signature:null,result:null,error:''})
  const [cloudBusy,setCloudBusy]=useState('')
  const [previous,setPrevious]=useState([])
  const [compare,setCompare]=useState(false)
  const [checking,setChecking]=useState(false)
  const [reviewed,setReviewed]=useState([])
  const heading=useRef(null)
  const attempt=useRef(0)
  useEffect(()=>{
    if(!heading.current)return
    heading.current.closest('dialog').scrollTop=0
    heading.current.focus({preventScroll:true})
  },[step])
  const historic=compare?previous.filter(item=>item.files.length):[]
  const addProject=()=>setPrevious([...previous,reference()])
  function change(id,patch){
    setPrevious(previous.map(item=>item.id===id?{...item,...patch}:item))
  }
  // Lee los archivos al salir del primer paso; si no cambiaron, conserva la lectura y lo que la persona corrigió.
  async function read(){
    const signature=files.map(f=>f.key).join('|')
    if(signature===reading.signature)return
    const current=++attempt.current
    const big=f=>f.file?.size>MAX_READ_BYTES
    const sendable=files.filter(f=>f.file&&readable.test(f.name)&&!big(f)).map(f=>f.file)
    const skipped=files.filter(f=>!f.file||!readable.test(f.name)||big(f))
      .map(f=>({archivo:f.name,estado:'sin_lectura',detalle:big(f)?'Supera los 10 MiB: no se envió a lectura.':'Sin lectura automática: el agente lee archivos XLSX y PDF.'}))
    const fill=result=>{
      const fields=result?.campos||{}
      const model=modelFor(fields)
      setDetails(d=>({...d,name:fields.name?.valor||'',location:fields['location.comuna']?.valor||'',model:model||d.model}))
      setCover(null)
    }
    if(!sendable.length){
      fill(null)
      setReading({status:'done',signature,result:{campos:{},archivos:skipped},
        error:'Ninguno de los archivos se puede leer automáticamente. Completa los datos a mano.'})
      return
    }
    setReading({status:'loading',signature,result:null,error:''})
    try{
      const result=await previewFiles(sendable,{otros:skipped.map(f=>f.archivo)})
      if(current!==attempt.current)return
      fill(result)
      setReading({status:'done',signature,result:{...result,archivos:[...result.archivos,...skipped]},
        error:Object.keys(result.campos).length?'':'Los archivos no traen datos reconocibles. Completa los datos a mano.'})
    }catch(problem){
      if(current!==attempt.current)return
      fill(null)
      setReading({status:'done',blocked:problem.status===422,signature:null,result:null,error:problem instanceof TypeError?'No se pudo conectar con el agente. Vuelve a intentarlo.':problem.message})
    }
  }
  async function checkHistory(){
    setChecking(true)
    fail('')
    const fields=reading.result?.campos||{}
    const compareWith={typology:fields.typology?.valor,comuna:details.location.trim(),
      pisos:fields.pisos?.valor,superficie_total_m2:fields.superficie_total_m2?.valor,
      materialidad:fields.materialidad?.valor}
    const records=[]
    try{
      for(const item of historic){
        const docs=item.files.filter(f=>f.file&&readable.test(f.name)).map(f=>f.file)
        if(!docs.length)throw new Error('Adjunta la ficha histórica en PDF o XLSX.')
        const result=await previewFiles(docs,{compareWith})
        const record=result.historico
        if(result.archivos.some(a=>a.estado==='sin_datos'||a.estado==='sin_lectura'))
          throw new Error('Hay documentos sin lectura. Revisa el expediente histórico.')
        if(!record)throw new Error('Falta la ficha con nombre, tipología y superficie o pisos.')
        if(records.some(r=>r.id===record.id||record.cambio?.codigo&&r.code===record.cambio.codigo.valor))
          throw new Error('Esta obra ya está incluida en las referencias.')
        const match=result.comparacion?.matches?.[0]
        records.push({id:record.id,code:record.cambio?.codigo?.valor,name:item.name.trim()||record.nombre,
          files:item.files.map(f=>f.name),area:record.superficie_total_m2,floors:record.pisos,
          days:record.plazo_dias,adjustment:record.ajuste_sanitario_uf,source:record.evidence,
          score:match?.score,reason:result.comparacion?.excluded?.[0]?.reason})
      }
      setReviewed(records)
      go(3)
    }catch(err){fail('Proyecto anterior '+(records.length+1)+' · '+err.message)}
    finally{setChecking(false)}
  }
  async function finish(){
    if(saving.current)return
    saving.current=true
    const id=crypto.randomUUID()
    let projectFiles
    try{projectFiles=await originals(id,files)}
    catch(err){saving.current=false;fail('No se pudieron guardar los archivos. '+err.message);go(0);return}
    const fields={...reading.result?.campos}
    for(const [key,value] of [['name',details.name.trim()],['location.comuna',details.location.trim()]]){
      if(fields[key]?.valor!==value)fields[key]={valor:value,fuente:{archivo:'Revisión humana',ubicacion:'Formulario'}}
    }
    const ficha=Object.keys(fields).length?{campos:fields,partidas_presupuesto:reading.result?.partidas_presupuesto||0,
      data_origin:reading.result?.data_origin,faltantes:reading.result?.faltantes,cambio:reading.result?.cambio,resumen:summary(fields,details.model,reading.result?.cambio)}:null
    create({...details,id,projectFiles,ficha,request:request.trim(),documents:files.map(f=>f.name),previous:reviewed,cover:cover||details.model,name:details.name.trim(),location:details.location.trim(),
      stage:Number(details.stage),agent:details.agent.trim()||'Asistente',favorite:false,
      overview:ficha?.resumen||'Archivos del proyecto en la demo: '+files.length+'. Proyectos anteriores: '+historic.length+'.',
      next:'Revisa los antecedentes seleccionados con el equipo antes de confirmar la planificación.'})
    go(4)
  }
  if(step===3)return <Review matched={!!historic.length} finish={finish}/>
  if(step===4)return <div className="review success" role="status">
    <div className="seal"><Check size={45}/></div>
    <h2 id="modal-title" tabIndex={-1} ref={heading}>Proyecto creado</h2>
    <p className="wizard-copy"><strong>{details.name}</strong> ya está en Mis proyectos.</p>
    <div className="summary">
      <span><Files size={19}/>{count(files.length)} del proyecto</span>
      {Object.keys(reading.result?.campos||{}).length>0&&<span><ScanSearch size={19}/>{Object.keys(reading.result.campos).length} datos extraídos</span>}
      {historic.length>0&&<span><FolderSync size={19}/>{historic.length===1?'1 proyecto anterior':historic.length+' proyectos anteriores'}</span>}
    </div>
    {!!reading.result?.faltantes?.length&&<p className="notice">Pendiente · {reading.result.faltantes.join(', ')}</p>}
    {reviewed.map(r=><small key={r.id}>{r.name} · {r.score!=null?'Similitud '+number.format(r.score*100)+' %':'Excluido · '+r.reason}</small>)}
    <small>Resultado de demostración. No acredita una revisión técnica.</small>
    <button className="primary" onClick={close}>Ver mis proyectos</button>
  </div>
  const disabled=step===0?!files.length||Boolean(cloudBusy):step===1?reading.status==='loading'||reading.blocked||!!reading.result?.conflictos?.length||!details.name.trim()||!details.location.trim():checking||compare&&historic.length!==previous.length
  function next(){
    if(disabled)return
    fail('')
    if(step===2)return checkHistory()
    if(step===0)read()
    go(step+1)
  }
  return <>
    <h2 id="modal-title" tabIndex={-1} ref={heading}>Nuevo proyecto</h2>
    {error&&(step===0||step===2)&&<p role="alert">{error}</p>}
    <ol className="wizard-steps">{['Archivos','Datos','Referencias'].map((title,i)=>
      <li key={title} aria-current={step===i?'step':undefined} className={step>=i?'current':''}>
        <span>{step>i?<Check size={15}/>:i+1}</span>{title}
      </li>)}</ol>
    <form onSubmit={e=>{e.preventDefault();next()}}>
      {step===0&&<>
        <div><h3>Archivos del proyecto</h3>
          <p className="wizard-copy">Sube los antecedentes. El agente leerá el nombre, la ubicación y los datos técnicos para que no tengas que escribirlos.</p></div>
        <div className="guide">{guide.map(([Icon,title,desc])=><div key={title}>
          <Icon size={18}/><div><b>{title}</b><small>{desc}</small></div></div>)}</div>
        <FilePicker files={files} update={setFiles} label="Archivos del proyecto actual" load={loadExamples}
          cloudBusy={cloudBusy} setCloudBusy={setCloudBusy}/>
      </>}
      {step===1&&<Extracted reading={reading} files={files} details={details} setDetails={setDetails}
        request={request} setRequest={setRequest} cover={cover} setCover={setCover}/>}
      {step===2&&<>
        <div><h3>¿Quieres subir proyectos anteriores?</h3>
          <p className="wizard-copy">Este paso es opcional.</p></div>
        <div className="compare-info"><FolderSync size={25}/><div><b>Encuentra coincidencias entre obras</b>
          <p>Agrega una obra por grupo, con su ficha y acta de cierre. Match compara tipología, superficie, pisos, comuna y materialidad según los datos disponibles.</p></div></div>
        <div className="choices">
          <button type="button" disabled={checking} aria-pressed={compare} onClick={()=>{setCompare(true);if(!previous.length)addProject()}}>Sí, subir proyectos</button>
          <button type="button" disabled={checking} aria-pressed={!compare} onClick={()=>setCompare(false)}>Omitir este paso</button>
        </div>
        {compare&&<fieldset className="references" disabled={checking} style={{border:0,margin:0,padding:0,minWidth:0}}>
          {previous.map((item,i)=><fieldset key={item.id}>
            <div className="reference-title"><label htmlFor={item.id}>Proyecto anterior {i+1}</label>
              {previous.length>1&&<button type="button" aria-label={'Eliminar proyecto anterior '+(i+1)} onClick={()=>setPrevious(previous.filter(x=>x.id!==item.id))}><Trash2 size={17}/></button>}
            </div>
            <input id={item.id} placeholder="Nombre de la obra (opcional)" maxLength={60} value={item.name} onChange={e=>change(item.id,{name:e.target.value})}/>
            <FilePicker label={'Archivos del proyecto anterior '+(i+1)} files={item.files} update={files=>change(item.id,{files})}/>
          </fieldset>)}
          <button type="button" className="text-action" onClick={addProject}><Plus size={17}/>Agregar otro proyecto</button>
        </fieldset>}
      </>}
      {step!==1&&<small className="privacy"><LockKeyhole size={14}/>{step===0?(remote?'Se subirán los originales al servicio configurado.':'Los originales se conservan en este navegador. El agente solo lee los XLSX y PDF para proponer los datos.'):'Las referencias y su comparación se guardan en este navegador. No se agregan al historial general.'}</small>}
      <footer>
        {step>0&&<button type="button" className="back" disabled={checking} onClick={()=>{fail("");go(step-1)}}>Atrás</button>}
        {step===1&&reading.status==='done'&&!reading.signature&&<button type="button" className="back" onClick={read}>Reintentar lectura</button>}
        <button type="submit" className="primary" disabled={disabled}>{step===1?<><Check size={18}/>Confirmar datos</>:step===2?<><ShieldCheck size={18}/>{checking?'Leyendo antecedentes…':'Crear proyecto'}</>:'Continuar'}</button>
      </footer>
    </form>
  </>
}
