import React, { useState, useEffect, useLayoutEffect, useRef } from 'react'
import CoverPicker from "./CoverPicker"
import { Box, LayoutGrid, List, X, FolderKanban, Plus, MapPin, FolderOpen, Search,
  ChevronDown, Star, LogOut, SlidersHorizontal, SearchX, Trash2, Library } from 'lucide-react'
import { examples, stages, templates, matchProjects } from './projectData.js'
import './projects.css'
import {useCaseReviews,useLiveReviews} from './Cases'
import {notifyCase} from './demo-api.js'
import {initialCases} from './caseReview'
import {caseNotices,findings} from './expedienteCases.js'
import {evaluateDossier,sendReport} from './demo-api.js'
import {consolidate,reportable,reportMark,settleEvaluation,verified} from './informe.js'
import {getFile} from './deliveries/client.js'
import {readable,summary as evaluationSummary} from './expediente.js'
import {announce} from './activity.js'
import ActivityToasts from './ActivityToasts.jsx'
import Notices,{Alerts,useMonitor} from './Notices'
import {seedNotices,inboxFor,removeUnrelatedExampleNotices} from './monitor'
import Studio from './study/Studio'
import {DriveSync} from './drive/DriveSync'
import {seedStudy,reviewAlert} from './study/study'
import ProjectWizard from './ProjectWizard.jsx'
import Sources from './Sources.jsx'
import {LiveContext,useWorkspace,mergeProjects} from './live/LiveContext.js'
import {subscribe} from './live/client.js'
import {AgentActivity} from './live/Activity.jsx'
import PortfolioAgent from './live/PortfolioAgent.jsx'
import {portfolioPriorities} from './live/portfolioPriorities.js'
import {withoutProject,remember} from './projectRemoval.js'
import {removeFiles} from './deliveries/client.js'
import {prefersReducedMotion,useInk} from './live/Motion.jsx'
import './motion.css'

// La simulación local guarda en gb.demo.*; con la API, gb.live.* (lo que hizo el agente no se mezcla con lo simulado).
function useStored(key, fallback, space='gb.demo.'){
  const [data,update] = useState(()=>{
    try {return JSON.parse(localStorage.getItem(space+key)) ?? fallback}
    catch {return fallback}
  })
  const [error,setError]=useState(false)
  useEffect(()=>{
    try {localStorage.setItem(space+key,JSON.stringify(data));setError(false)}
    catch { setError(true) }
  },[key,data,space])
  return [data,update,error]
}

function theme(model){
  const {color,bg} = templates[model]
  return {'--accent':color,'--tint':bg}
}

function Header({view,tab,alerts}){
  const [menu,setMenu]=useState(false)
  const nav=useInk('[aria-current]')
  const ref=useRef(null)
  useEffect(()=>{
    const dismiss=e=>{if(e.key==='Escape'||!ref.current?.contains(e.target)) setMenu(false)}
    document.addEventListener('pointerdown',dismiss)
    document.addEventListener('keydown',dismiss)
    return ()=>{document.removeEventListener('pointerdown',dismiss);document.removeEventListener('keydown',dismiss)}
  },[])
  return <header className="top">
    <div className="top-inner">
      <button className="brand" onClick={()=>tab('all')}><img src="/mark.svg" alt=""/>GroundZero</button>
      <nav aria-label="Proyectos" ref={nav}>
        <button aria-current={view==='all'?'page':undefined} onClick={()=>tab('all')}><FolderKanban/>Proyectos</button>
        <button aria-current={view==='starred'?'page':undefined} onClick={()=>tab('starred')}><Star/>Favoritos</button>
        <button aria-current={view==='sources'?'page':undefined} onClick={()=>tab('sources')}><Library/>Fuentes</button>
      </nav>
      {alerts}
      <div className="profile" ref={ref}>
        <button aria-label="Menú de perfil" aria-expanded={menu} onClick={()=>setMenu(!menu)}>
          <span>LC</span><b>Luis-Felipe</b><ChevronDown size={16}/>
        </button>
        {menu && <div className="user-menu"><small>Oficina técnica · Demo</small>
          <button onClick={()=>{window.location.hash='/login'}}><LogOut size={17}/>Cerrar sesión</button>
        </div>}
      </div>
    </div>
  </header>
}

function Artwork({project:p,open,edit,remove}){
  const key=p.cover||p.model
  return <div className={'art model-'+key}>
    <button type="button" className="art-open" aria-label={'Abrir proyecto '+p.name} onClick={open}>
      <img src={templates[key].image} alt="" draggable="false"/>
    </button>
    {remove&&<button type="button" title="Eliminar proyecto" aria-label={'Eliminar '+p.name}
      className="project-delete" onClick={remove}><Trash2 size={17}/></button>}
    {edit&&<button type="button" title="Cambiar maqueta 3D" aria-label={'Cambiar maqueta de '+p.name}
      className="cover-edit" onClick={edit}><Box size={17}/></button>}
  </div>
}
function Stage({project:p}){
  return <span className={'stage-tag stage-'+p.stage}>{stages[p.stage]}</span>
}
function Project({project:p,open,openCases,toggle,edit,remove,count,unread,showNotices,working,index=0}){
  const label = (p.favorite?'Quitar de favoritos: ':'Agregar a favoritos: ')+p.name
  return <article className={'project'+(working?' agent-working':'')} style={{...theme(p.cover||p.model),'--i':Math.min(index,11)}}>
    {working&&<span className="agent-at-work" role="status"><i aria-hidden="true"/>Agente trabajando</span>}
    <Artwork project={p} open={open} edit={edit} remove={remove}/>
    <div className="project-info">
      <h2><button onClick={open}>{p.name}</button></h2>
      <p><MapPin size={15}/>{p.location}</p>
    </div>
    <Stage project={p}/>
    <button className="favorite" title={label} aria-label={label} aria-pressed={!!p.favorite}
      onClick={toggle}><Star size={18} fill={p.favorite?'currentColor':'none'}/></button>
    {unread>0&&<button className="project-unread" onClick={showNotices}
      title={unread+(unread===1?' notificación sin leer':' notificaciones sin leer')}
      aria-label={'Notificaciones de '+p.name+', '+unread+' sin leer'}>{unread}</button>}
    <button className="cases-link" onClick={openCases} title="Ver casos" aria-label={'Ver casos de '+p.name+', '+count+(count===1?' abierto':' abiertos')}>
      <FolderOpen size={18}/><span>Casos</span>{count>0&&<b>{count}</b>}
    </button>
  </article>
}

function EditCover({project,close,save}){
  const [cover,setCover]=useState(project.cover||project.model)
  return <Modal className="edit-cover" onClose={close}>
    <h2 id="modal-title">Cambiar maqueta</h2>
    <p>{project.name}</p>
    <CoverPicker value={cover} select={setCover}/>
    <button className="primary" onClick={()=>save(cover)}>Guardar portada</button>
  </Modal>
}

function DeleteProject({project,cases,close,confirm}){
  const [busy,setBusy]=useState(false)
  return <Modal className="delete-project" onClose={close}>
    <h2 id="modal-title">Eliminar proyecto</h2>
    <p><b>{project.name}</b>{project.location?' · '+project.location:''}</p>
    <p>Se borran de este navegador la obra, sus versiones, {cases===1?'su caso':cases+' casos'}, entregas, avisos y los archivos originales guardados. No se puede deshacer.</p>
    <div className="delete-actions">
      <button type="button" className="secondary" onClick={close} autoFocus>Cancelar</button>
      <button type="button" className="danger" disabled={busy} onClick={async()=>{setBusy(true);await confirm()}}>
        <Trash2 size={17}/>Eliminar proyecto</button>
    </div>
  </Modal>
}

// Rectángulo de la tarjeta de origen como recorte inicial (o final) del estudio.
function clipFrom(card){
  if(!card?.isConnected)return null
  const {top,left,right,bottom}=card.getBoundingClientRect()
  if(bottom<=0||right<=0||top>=innerHeight||left>=innerWidth)return null
  const insets=[top,innerWidth-right,innerHeight-bottom,left].map(value=>Math.max(0,value)+'px')
  return `inset(${insets.join(' ')} round 18px)`
}
function Modal({children,onClose,className,showClose=true,label="modal-title",from}){
  const ref=useRef(null)
  const exitTimer=useRef()
  const [exit,setExit]=useState(null)
  useLayoutEffect(()=>{
    const el=ref.current
    const clip=!prefersReducedMotion()&&clipFrom(from)
    if(clip){
      el.style.setProperty('--grow-from',clip)
      el.classList.add('grow')
    }
    el.showModal()
    return ()=>{
      clearTimeout(exitTimer.current)
      el.close()
    }
  },[])
  const finish=()=>{
    clearTimeout(exitTimer.current)
    exitTimer.current=undefined
    onClose()
  }
  const close=()=>{
    const el=ref.current
    if(exitTimer.current!==undefined)return
    if(prefersReducedMotion()){finish();return}
    const clip=clipFrom(from)
    const visibleClip=getComputedStyle(el).clipPath
    if(visibleClip!=='none')el.style.setProperty('--shrink-from',visibleClip)
    if(clip)el.style.setProperty('--grow-from',clip)
    setExit(clip?'shrink':'leaving')
    exitTimer.current=setTimeout(finish,440)
  }
  return <dialog aria-labelledby={label} className={className+(exit?' '+exit:'')} ref={ref}
    onCancel={e=>{e.preventDefault();close()}}
    onAnimationEnd={e=>{if(exit&&e.target===ref.current&&(e.animationName==='studioShrink'||e.animationName==='dialogOut'))finish()}}
    onClick={e=>{if(e.target===ref.current) close()}}>
    <div className="modal-body" inert={!!exit}>
      {showClose&&<button className="close-dialog" type="button" onClick={close} aria-label="Cerrar"><X size={21}/></button>}
      {typeof children==='function'?children(close):children}
    </div>
  </dialog>
}

export default function Projects(){
  const workspace=useWorkspace()
  if(workspace.status==='connecting')return <div className="workspace connecting" role="status">Conectando con los agentes…</div>
  return <Portfolio key={workspace.status} server={workspace.snapshot}/>
}

// Con la API, la cartera, los casos y los avisos vienen del espacio de trabajo del agente.
function useLiveWorkspace(server,setProjects,setRecords,monitorRef,removedRef){
  const [live,setLive]=useState(()=>server&&{mode:server.mode,feed:server.feed,activity:server.activity,
    running:server.running,reading:server.reading,cases:server.cases,documents:server.documents||[],online:true})
  const handlers=useRef({})
  const lingering=useRef(new Map())
  handlers.current={
    activity:item=>{
      // En replay el agente responde en milisegundos: la tarea sigue a la vista al menos 1,8 s para que se note.
      if(item.phase==='end'){
        const started=lingering.current.get(item.id)??Date.now()
        lingering.current.delete(item.id)
        setTimeout(()=>setLive(prev=>({...prev,running:prev.running.filter(r=>r.id!==item.id)})),Math.max(0,1800-(Date.now()-started)))
      }
      if(item.phase==='start')lingering.current.set(item.id,Date.now())
      setLive(prev=>item.phase==='step'?{...prev,running:prev.running.map(r=>r.id===item.id?{...r,steps:[...(r.steps||[]),item.step]}:r)}:({...prev,
      running:item.phase==='start'?[...prev.running.filter(r=>r.id!==item.id),item]:prev.running.map(r=>r.id===item.id?{...r,done:true}:r),
      activity:item.phase==='end'?[item,...prev.activity.filter(a=>a.id!==item.id)].slice(0,60):prev.activity}))
    },
    inbox:item=>setLive(prev=>({...prev,reading:[...prev.reading.filter(r=>r.id!==item.id),item]})),
    notice:notice=>{
      setLive(prev=>({...prev,reading:prev.reading.filter(r=>r.id!==notice.id)}))
      monitorRef.current?.arrive(notice)
    },
    case:({project,case:row})=>{
      setLive(prev=>({...prev,cases:{...prev.cases,[project]:(prev.cases[project]||[]).map(c=>c.id===row.id?row:c)}}))
      // Si el caso ya está en este navegador y seguía en revisión, toma la revisión del agente.
      setRecords(prev=>prev[project]?{...prev,[project]:prev[project].map(c=>c.id===row.id&&c.source==='api'&&c.pending?{...c,...row}:c)}:prev)
    },
    document:document=>setLive(prev=>({...prev,documents:[document,...prev.documents.filter(item=>item.id!==document.id)]})),
    reset:()=>window.location.reload(),
    offline:()=>setLive(prev=>prev&&{...prev,online:false}),
    online:()=>setLive(prev=>prev&&{...prev,online:true})
  }
  useEffect(()=>{
    if(!server)return
    setProjects(rows=>mergeProjects(rows,server.projects,removedRef.current))
    return subscribe(handlers,server.cursor)
  },[server,setProjects])
  return live
}

function Portfolio({server}){
  const space=server?'gb.live.':'gb.demo.'
  const [removed,setRemoved]=useStored('removed',[],space)
  const removedRef=useRef(removed)
  removedRef.current=removed
  const [projects,setProjects,projectError]=useStored('portfolio',
    (server?server.projects:examples).filter(p=>!removed.includes(p.id)),space)
  useEffect(()=>{
    if(projects.some(p=>!p.versions)){
      const now=Date.now()
      setProjects(rows=>rows.map(p=>p.versions?p:{...p,versions:seedStudy(p,now)}))
    }
  },[projects,setProjects])
  const [list,setList]=useStored('list',false)
  // Vista de la barra superior: todos, favoritos o fuentes (#/proyectos/fuentes abre directo la de fuentes).
  const [view,setView]=useState(()=>window.location.hash==='#/proyectos/fuentes'?'sources':'all')
  const starred=view==='starred'
  const [agentOrder,setAgentOrder]=useStored('agent-order',true)
  const [stage,setStage]=useState('')
  const [search,setSearch]=useState('')
  const [modal,setModal]=useState(null)
  const [records,setRecords,caseError]=useStored('cases',{},space)
  const [deliveries,setDeliveries,storageError]=useStored('deliveries',{},space)
  const monitorRef=useRef(null)
  const live=useLiveWorkspace(server,setProjects,setRecords,monitorRef,removedRef)
  const names=useRef({})
  names.current=Object.fromEntries(projects.map(p=>[p.id,p.name]))
  // Correo de feedback de cada caso revisado, por el agente o por las reglas locales (MAIL_FEEDBACK=1).
  const caseMail=(project,c,result)=>notifyCase({
    proyecto_id:String(project),proyecto:names.current[project]||String(project),caso:c.id,inicio:Math.round(c.started||0),
    descripcion:c.description.slice(0,900),estado:result.report.status,tema:result.report.topic?String(result.report.topic).slice(0,80):null,
    motivo:String(result.report.reason||'').slice(0,2000),pasos:(result.report.steps||[]).map(s=>String(s).trim().slice(0,300)).filter(Boolean).slice(0,12),
    origen:result.fallback?'reglas':'agente'})
  useCaseReviews(records,setRecords,!live,caseMail)
  useLiveReviews(records,setRecords,!!live,caseMail)
  const [initialFeed]=useState(()=>live?{checked:Date.now(),items:server.notices}:seedNotices(projects))
  const [feed,setFeed]=useStored('notifications',initialFeed,space)
  useEffect(()=>setFeed(removeUnrelatedExampleNotices),[setFeed])
  useEffect(()=>{
    if(!server)return
    setFeed(prev=>{
      const ids=new Set(prev.items.map(n=>n.id))
      return {...prev,items:[...server.notices.filter(n=>!ids.has(n.id)),...prev.items]}
    })
  },[server,setFeed])
  const monitor=useMonitor(projects,records,feed,setFeed,live)
  monitorRef.current=monitor
  function updateProject(next,v){
    setProjects(prev=>prev.map(p=>p.id===next.id?next:p))
    if(next.id==='p01'&&v&&v.changes.some(k=>['closure','strategy','extra','start','end','sale','base','floor','deadline','duration'].includes(k))){
      setFeed(prev=>({...prev,items:[reviewAlert(next,v),...prev.items]}))
    }
  }
  function startFromNotice(event,related,option){
    monitor.close()
    setModal({project:event.project,page:'cases',notice:event.id,scope:monitor.scope,caseId:related?.id,option,launch:crypto.randomUUID()})
  }
  function cancelNotice(){
    monitor.open(modal.notice,modal.scope)
    setModal({project:modal.project,page:'cases'})
  }
  const casesFor=p=>records[p.id]??live?.cases[p.id]??initialCases(p)
  const latestProjects=useRef(projects)
  latestProjects.current=projects
  const verifying=useRef(new Set())
  // Informe consolidado por correo: uno por proyecto, versión, evaluación y evento. Sale después de conciliar los
  // casos, así el correo, el PDF y la app muestran lo mismo. La marca evita repetirlo por renderizados o reintentos.
  const [informes,setInformes]=useStored('informes',{},space)
  const informesRef=useRef(informes)
  informesRef.current=informes
  function sendInforme({p,items,evaluation=null,failure=null}){
    const motivo=evaluation?.motivo||failure?.motivo
    const audit=(p.audits||[]).find(a=>a?.id&&a.id===motivo?.auditoria)||null
    const report=consolidate({project:p,evaluation,cases:items,motivo,failure,audit})
    const marca=reportMark(report)
    if(informesRef.current[p.id]?.marca===marca)return
    const entry={marca,estado:report.estado,huella:report.evaluacion.huella,evento:report.evento.tipo,at:Date.now(),envio:'enviando'}
    informesRef.current={...informesRef.current,[p.id]:entry}
    setInformes(prev=>({...prev,[p.id]:entry}))
    const done=result=>setInformes(prev=>prev[p.id]?.marca!==marca?prev:{...prev,[p.id]:{...prev[p.id],...result}})
    sendReport(report).then(r=>done({envio:r?.correo?.estado||'error',asunto:r?.asunto||null,detalle:r?.correo?.detalle||null,estado:r?.estado||entry.estado}),
      error=>done({envio:'error',detalle:error.message}))
  }
  // Cuando se resuelven todos los casos del expediente, el sistema hace una iteración más: evalúa de nuevo todos
  // los documentos desde cero (todos los agentes) y, si no queda nada, avisa que el proyecto está bien.
  async function verifyProject(p,items){
    if(verifying.current.has(p.id))return
    verifying.current.add(p.id)
    try{
      const refs=(p.projectFiles||[]).filter(ref=>readable(ref.name))
      const files=await Promise.all(refs.map(async ref=>{const blob=await getFile(p.id,ref);return new File([blob],ref.name,{type:blob.type})}))
      const result=await evaluateDossier(files,{anterior:null,decisiones:p.expediente?.decisiones})
      const current=latestProjects.current.find(x=>x.id===p.id)
      if(!current||current.expediente?.actual?.at!==p.expediente?.actual?.at)return
      const at=Date.now()
      const prev=current.expediente.actual
      // La verificación conserva el motivo y lo que cambió en la evaluación previa: el informe sale con ella.
      updateProject({...current,expediente:{...current.expediente,actual:verified(prev,result,at),
        historial:[...(current.expediente.historial||[]),evaluationSummary(prev)].slice(-20)}})
      if(!findings(result).length){
        announce({kind:'allgood',project:p.name,detail:'La verificación completa con todos los agentes no encontró casos ni discrepancias.'})
        setFeed(prev=>({...prev,items:[{id:'verificado-'+p.id+'-'+at,project:p.id,expediente:true,time:at,read:false,source:'Control del expediente',
          title:'Proyecto verificado · todo está bien',finding:'Se resolvieron todos los casos y una verificación completa de los '+files.length+' documentos con todos los agentes no encontró discrepancias.',
          impact:'Estado: '+result.estado+'.',description:''},...prev.items]}))
      }
    }catch{
      // La verificación es adicional: si falla, se conserva la evaluación vigente y el informe sale con ella.
      const current=latestProjects.current.find(x=>x.id===p.id)
      if(current?.expediente?.actual?.at===p.expediente?.actual?.at&&reportable(p.expediente.actual))sendInforme({p:current,items,evaluation:current.expediente.actual})
    }
    finally{verifying.current.delete(p.id)}
  }
  // Cada evaluación del expediente (al crear, al cambiar documentos, al sincronizar Drive o al reevaluar)
  // se concilia una sola vez con los casos del proyecto. También cubre proyectos evaluados antes de esta integración.
  const [synced,setSynced]=useStored('expediente-sync',{},space)
  useEffect(()=>{
    // El prefijo de la marca obliga a conciliar una vez más todo proyecto cuando cambian las reglas (v2: recupera casos sin vínculo).
    const mark=p=>{const e=p.expediente?.actual,f=p.expediente?.fallo
      return e?.estado?'v2|'+String(e.at??e.documentos?.map(d=>d.sha256).join()):f&&!e?'v2|fallo|'+f.at:null}
    // Espera a que la obra tenga sus versiones (se crean justo después de agregarla) para registrar en cuál se detectó.
    const due=projects.filter(p=>p.versions&&mark(p)&&synced[p.id]!==mark(p))
    if(!due.length)return
    const changed={},notices=[],reports=[]
    for(const p of due){
      // La evaluación no terminó (por ejemplo, al crear el proyecto): el informe lo dice y no concluye nada.
      if(!p.expediente.actual){reports.push({p,items:casesFor(p),failure:p.expediente.fallo});continue}
      const at=p.expediente.actual.at??Date.now()
      const version=p.versions?.at(-1)?.id??null
      // Si se cerraron todos los casos, el informe espera la verificación completa para no anunciar antes de tiempo.
      const {items,events,verify,report}=settleEvaluation(casesFor(p),p.expediente.actual,{project:p.id,version,at})
      if(verify)verifyProject(p,items)
      else if(report)reports.push({p,items,evaluation:p.expediente.actual})
      if(!events.length)continue
      changed[p.id]=items
      notices.push(...caseNotices(p,events,{version,at}))
    }
    if(Object.keys(changed).length)setRecords(prev=>({...prev,...changed}))
    if(notices.length)setFeed(prev=>{
      const ids=new Set(prev.items.map(n=>n.id))
      return {...prev,items:[...notices.filter(n=>!ids.has(n.id)),...prev.items]}
    })
    setSynced(prev=>({...prev,...Object.fromEntries(due.map(p=>[p.id,mark(p)]))}))
    for(const report of reports)sendInforme(report)
  },[projects,synced])  // eslint-disable-line react-hooks/exhaustive-deps
  const input=useRef(null)
  const matched=matchProjects(projects,search,stage,starred)
  const priorities=portfolioPriorities(matched,casesFor,feed.items,live)
  const filtered=agentOrder?priorities.map(row=>row.project):matched
  const active=projects.find(p=>p.id===modal?.project)
  const alerts=<><AgentActivity/><Alerts monitor={monitor} projects={projects} project={active} act={startFromNotice}/></>
  const working=new Set(live?[...live.running.filter(r=>!r.done).map(r=>r.project),...live.reading.map(r=>r.project)]:[])
  const origin=useRef(null)
  const from=e=>{origin.current=e?.currentTarget?.closest?.('article')||null}
  useEffect(()=>{if(!active)origin.current=null},[active])
  const editing=projects.find(p=>p.id===modal?.editing)
  const deleting=projects.find(p=>p.id===modal?.deleting)
  async function removeProject(p){
    const next=withoutProject({projects,records,deliveries,feed},p.id)
    setProjects(next.projects);setRecords(next.records);setDeliveries(next.deliveries);setFeed(next.feed)
    setSynced(prev=>{const {[p.id]:_,...rest}=prev;return rest})
    setInformes(prev=>{const {[p.id]:_,...rest}=prev;return rest})
    if(server)setRemoved(prev=>remember(prev,p.id))
    setModal(null)
    await removeFiles(p.id).catch(()=>{})  // si falla, los originales quedan huérfanos pero la obra ya no aparece
  }
  function tab(value){
    setView(value);setStage('');setSearch('')
    const hash=value==='sources'?'#/proyectos/fuentes':'#/proyectos'
    if(window.location.hash!==hash)history.replaceState(null,'',hash)
  }
  useEffect(()=>{
    const focus=e=>{
      if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!modal&&!monitor.screen&&input.current&&document.activeElement!==input.current){
        e.preventDefault();input.current.focus()
      }
    }
    window.addEventListener('keydown',focus)
    return ()=>window.removeEventListener('keydown',focus)
  },[modal,monitor.screen])
  function create(p){
    setProjects(prev=>[p,...prev])
    tab('all');window.scrollTo(0,0)
  }
  return <LiveContext.Provider value={live}><DriveSync projects={projects} save={updateProject} notify={n=>setFeed(prev=>prev.items.some(x=>x.id===n.id)?prev:{...prev,items:[n,...prev.items]})}><div className="workspace"><ActivityToasts/>
    <Header view={view} tab={tab} alerts={modal?null:alerts}/>
    {view==='sources'?<Sources/>:<main className="catalog">
      <div className="heading">
        <h1>{starred?'Favoritos':'Mis proyectos'} <span className="project-total" aria-live="polite"><b key={filtered.length} className="count-pop">{filtered.length}</b></span></h1>
        <button className="primary" onClick={()=>setModal('new')}><Plus size={19}/>Nuevo proyecto</button>
      </div>
      {!starred&&<PortfolioAgent priorities={priorities} live={live} ordered={agentOrder} setOrdered={setAgentOrder}
        open={row=>row.reason.noticeId?monitor.open(row.reason.noticeId,row.project.id):
          setModal({project:row.project.id,page:row.reason.page,caseId:row.reason.caseId})}/>}
      <div className="toolbar">
        <div className="search-field">
          <Search size={19}/><input aria-label="Buscar proyectos" ref={input} value={search}
            placeholder="Buscar por proyecto o ubicación" onChange={e=>setSearch(e.target.value)}
            onKeyDown={e=>{if(e.key==='Escape') setSearch('')}} />
          {search?<button aria-label="Borrar búsqueda" onClick={()=>{setSearch('');input.current.focus()}}><X size={18}/></button>:<kbd>/</kbd>}
          <span className="hint">Para buscar varios, sepáralos con comas.</span>
        </div>
        <div className="filter">
          <SlidersHorizontal size={17}/><select aria-label="Filtrar por etapa" value={stage} onChange={e=>setStage(e.target.value)}>
            <option value="">Todas las etapas</option>{stages.map((s,i)=><option key={s} value={i}>{s}</option>)}
          </select><ChevronDown size={16}/>
        </div>
        <div className="switcher" role="group" aria-label="Vista de proyectos">
          <button title="Vista de cuadrícula" aria-label="Vista de cuadrícula" aria-pressed={!list} onClick={()=>setList(false)}><LayoutGrid size={19}/></button>
          <button title="Vista de lista" aria-label="Vista de lista" aria-pressed={list} onClick={()=>setList(true)}><List size={21}/></button>
        </div>
      </div>
      {filtered.length ? <div className={list?'results list':'results tiles'} key={(list?'list':'tiles')+(starred?'-fav':'')}>
        {filtered.map((p,index)=><Project key={p.id} index={index} project={p} working={working.has(p.id)} count={casesFor(p).filter(c=>!c.closed).length} open={e=>{from(e);setModal({project:p.id})}} openCases={e=>{from(e);setModal({project:p.id,page:'cases'})}} edit={()=>setModal({editing:p.id})} remove={()=>setModal({deleting:p.id})}
          unread={inboxFor(feed.items,p.id).unread} showNotices={()=>monitor.open(null,p.id)}
          toggle={()=>setProjects(old=>old.map(item=>item.id===p.id?{...item,favorite:!item.favorite}:item))}/>)}
      </div>:<div className="empty"><SearchX size={36}/>
        <h2>{starred&&!search&&!stage?'Aún no tienes favoritos':'No encontramos proyectos'}</h2>
        <p>{starred&&!search&&!stage?'Marca la estrella de un proyecto para verlo aquí.':'Prueba con otro nombre o ubicación.'}</p>
        <button className="link" onClick={()=>tab('all')}>Ver todos los proyectos</button>
      </div>}
    </main>}
    {modal==='new' && <Modal onClose={()=>setModal(null)} className="create-project">
      {close=><ProjectWizard create={create} close={close}/>}
    </Modal>}
    {deleting&&<DeleteProject project={deleting} cases={casesFor(deleting).length}
      close={()=>setModal(null)} confirm={()=>removeProject(deleting)}/>}
    {editing&&<EditCover project={editing} close={()=>setModal(null)} save={cover=>{
      setProjects(old=>old.map(p=>p.id===editing.id?{...p,cover}:p))
      setModal(null)
    }}/>}
    {active&&<Modal className="cases" showClose={false} onClose={()=>{origin.current=null;setModal(null)}} from={origin.current}>
      {close=><Studio key={modal.launch||active.id} project={active} save={updateProject} exit={close}
        storageError={storageError||projectError||caseError} deliveries={deliveries[active.id]||[]}
        discardDelivery={id=>setDeliveries(prev=>({...prev,[active.id]:prev[active.id].filter(d=>d.id!==id||d.caseId||d.revision)}))}
        saveDelivery={row=>setDeliveries(prev=>({...prev,[active.id]:[row,...(prev[active.id]||[]).filter(d=>d.id!==row.id)]}))}
        alerts={alerts} items={casesFor(active)} informe={informes[active.id]} notices={inboxFor(feed.items,active.id).notices}
        monitor={monitor} initialEvent={modal.event} initialPage={modal.page} initialVersion={modal.version} openNotice={id=>monitor.open(id,active.id)}
        initialCase={modal.notice||modal.caseId!=null?modal:null} cancelNotice={cancelNotice}
        saveCases={items=>setRecords(old=>({...old,[active.id]:items}))}/>}
    </Modal>}
    {monitor.screen&&<Modal className="cases" label="notice-title" showClose={false} onClose={monitor.close}>
      {close=><Notices monitor={monitor} projects={projects} records={records} act={startFromNotice} close={close}
        openStudy={event=>{monitor.close();setModal({project:event.project,event:event.id,version:event.version,page:event.version?'versions':event.expediente?'summary':'monitor',launch:crypto.randomUUID()})}}/>}
    </Modal>}
  </div></DriveSync></LiveContext.Provider>
}
