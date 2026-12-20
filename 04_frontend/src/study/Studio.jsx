import React,{useState,useEffect,useRef} from 'react'
import {FileOutput,UsersRound,LayoutDashboard,Files,GitCompareArrows,Boxes,ScanSearch,Radio,ClipboardCheck,FolderOpen,ChevronLeft,MapPin,PencilLine,Check,Layers,CalendarDays,Coins,Percent,CircleCheck,History,Bell,ChevronRight,Plus,PanelLeftOpen,PanelLeftClose,Upload,TrendingUp,X} from 'lucide-react'
import {templates,stages} from '../projectData'
import {seedStudy,version,checks,fmt,uf,pct,date,maxCost,evaluate} from './study'
import {Comparisons,Alternatives,Matches,Monitoring,StudyReview} from './Views'
import {MonitorBar,alertRows} from './MonitorPanel'
import {ProjectReport,CaseReport} from './Reports.jsx'
import {Numeric} from './Numeric'
import Model from './Model'
import Cases from '../Cases'
import {groupByCase} from '../monitor'
import {numberOf} from '../caseReview'
import {useDriveDocs} from '../drive/DriveSync'
import {DrivePanel} from '../drive/DriveDocuments.jsx'
import {approveSuggestion,rejectSuggestion,openDocument} from './expedienteActions.js'
import {designCase,subject} from './provenance'
import {projectOverview} from './overview'
import './studio.css'
import Deliveries from '../deliveries/Deliveries'
import Coordination from '../coordination/Coordination.jsx'
import {stale} from '../deliveries/engine'
import {useLive} from '../live/LiveContext.js'
import {DocsTab,DocsDrawer} from './DocsDrawer'
import Compliance from './Compliance'
import VersionsStrip from './VersionsStrip'
import {usePauseDrive} from '../drive/DriveSync'
import {CountUp,Sparkline,useInk} from '../live/Motion.jsx'
import './rail.css'

// Prueba: el informe general vive dentro del Resumen. Con false vuelve a ser una sección propia de la barra lateral.
const REPORT_IN_SUMMARY=true
// Documentos y Versiones no son secciones: se abren como panel lateral y franja inferior.
const sections=[
 ['summary','Resumen',LayoutDashboard],['cases','Casos',FolderOpen],['coordination','Mesa de agentes',UsersRound],
 ['alternatives','Alternativas',Boxes],['match','Coincidencias',ScanSearch],['report','Informe general',ClipboardCheck]
].filter(([key])=>!(REPORT_IN_SUMMARY&&key==='report'))
const sectionGroups={summary:'Proyecto',alternatives:'Evaluación'}
const pages={summary:Overview,coordination:Coordination,profile:Editor,edit:Editor,versions:Comparisons,alternatives:Alternatives,match:Matches,monitor:Monitoring,report:ProjectReport,caseReport:CaseReport,studyReview:StudyReview,deliveries:Deliveries}
export default function Studio({project:p,save,exit,alerts,deliveries,saveDelivery,discardDelivery,storageError,monitor,initialEvent,initialCase,saveCases,cancelNotice,items,openNotice,notices,initialPage,initialVersion,informe}){
  const live=useLive()
  const agentMode=!live?'Simulación local':!live.online?'Conexión interrumpida':live.mode==='replay'?'Respuestas grabadas':'Agentes en vivo'
  const [initial]=useState(()=>seedStudy(p))
  const versions=p.versions||initial
  const current=versions.at(-1),d=current.data
  const [page,setPage]=useState(initialPage==='monitor'&&!initialEvent?'cases':initialPage==='docs'||initialPage==='versions'||(REPORT_IN_SUMMARY&&initialPage==='report')?'summary':initialPage||'summary')
  const [versionsOpen,setVersionsOpen]=useState(initialPage==='versions')
  const [versionFocus,setVersionFocus]=useState(initialVersion||null)
  const [railOpen,setRailOpen]=useState(false)
  const [jump,setJump]=useState(null)
  const [incoming,setIncoming]=useState(null)
  const [dragging,setDragging]=useState(false)
  const drags=useRef(0)
  const rail=useInk('[aria-current]')
  // Documentos no es una sección: es un panel que entra desde la derecha sobre la página actual.
  const [docsOpen,setDocsOpen]=useState(initialPage==='docs')
  const [launch,setLaunch]=useState(initialCase)
  const [comparison,setComparison]=useState(null)
  const [caseView,resetCaseView]=useState(0)
  const [feedback,notify]=useState('')
  const [selected,select]=useState(initialPage==='monitor'?initialEvent:versions.some(v=>v.id===initialVersion)?initialVersion:null)
  const top=useRef(null)
  const result=evaluate(d)
  const go=(key,id=null)=>{
    setRailOpen(false)
    if(key==='docs'){setVersionsOpen(false);setDocsOpen(true);return}
    if(key==='versions'){setDocsOpen(false);setVersionFocus(id||current.id);setVersionsOpen(true);return}
    setDocsOpen(false);setVersionsOpen(false)
    if(REPORT_IN_SUMMARY&&key==='report'){key='summary';setJump({id:'informe-general',at:Date.now()})}
    if(key==='monitor'&&id==null)key='cases'
    if(key==='alternatives'&&page!=='cases')setComparison(null)
    if(page==='cases'&&key==='cases')resetCaseView(n=>n+1)
    setLaunch(null)
    select(id)
    setPage(key)
    notify('')
  }
  function showCases(options=null){
    go('cases')
    setLaunch(options)
  }
  function openCase(caseId,option=null){
    showCases({caseId,option})
  }
  function compareCase(id){
    go('alternatives')
    setComparison(id)
  }
  useEffect(()=>{
    top.current.closest('dialog').scrollTop=0
    if(page!=='cases')top.current.querySelector('h2')?.focus({preventScroll:true})
    const side=top.current.closest('.studio').querySelector('.side-panel')
    side.querySelector('[aria-current=page]')?.scrollIntoView({block:'nearest',inline:'nearest'})
    side.scrollLeft=0
  },[page,current.id,selected])
  useEffect(()=>{
    if(!jump)return
    const timer=setTimeout(()=>document.getElementById(jump.id)?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'}),80)
    return ()=>clearTimeout(timer)
  },[jump])
  // Arrastrar archivos a cualquier parte de la obra los deja listos en Documentos.
  const hasFiles=e=>Array.from(e.dataTransfer?.types||[]).includes('Files')
  const drop={
    onDragEnter:e=>{if(!hasFiles(e))return;e.preventDefault();drags.current++;setDragging(true)},
    onDragOver:e=>{if(hasFiles(e))e.preventDefault()},
    onDragLeave:e=>{if(!hasFiles(e))return;drags.current=Math.max(0,drags.current-1);if(!drags.current)setDragging(false)},
    onDrop:e=>{if(!hasFiles(e))return;e.preventDefault();drags.current=0;setDragging(false)
      const files=Array.from(e.dataTransfer.files||[]);if(!files.length)return
      setIncoming({files,at:Date.now()});setVersionsOpen(false);setDocsOpen(true)}
  }
  function commit(patch,source,next='versions',target=null,projectPatch={}){
    const data={...d,...patch}
    const v=version(current,data,source)
    if(!v.changes.length){notify('No hay cambios para guardar.');return}
    save({...p,...projectPatch,name:data.name,location:data.location,stage:data.stage,versions:[...versions,v]},v)
    go(next,target)
    notify('Versión '+v.id+' guardada · '+source)
  }
  // Acciones sobre las sugerencias del expediente desde un caso: misma lógica que Control del expediente.
  const expediente={
    async apply(s,caseId){
      const {label,patch,projectPatch}=await approveSuggestion(p,s,{saveProject:save})
      commit(patch,label,'cases',null,projectPatch)
      setLaunch({caseId})
    },
    reject:s=>save(rejectSuggestion(p,s)),
    openDocument:name=>openDocument(p,name),
    openDocuments:()=>go('coordination'),
  }
  function decide(action){
    const updated={...current,actions:[...current.actions,{...action,at:Date.now()}]}
    save({...p,versions:[...versions.slice(0,-1),updated]})
    notify('Decisión registrada en la versión '+current.id+'.')
  }
  const Page=pages[page]
  const design=designCase(p,items)
  const editing=page==='profile'||page==='edit'
  usePauseDrive(p.id,editing)
  const context=<div className="overline"><span>Versión {current.id}</span> · Etapa del proyecto · {stages[d.stage]}</div>
  const scopedCurrent=design?{...current,actions:current.actions.filter(a=>(a.revision??0)===design.history.length)}:current
  const saveAssessment=assessment=>save({...p,assessment})
  const saveAudits=audits=>save({...p,audits})
  const props={p,d,saveProject:save,deliveries,saveDelivery,discardDelivery,monitor,versions,current:scopedCurrent,result,go,commit,decide,selected,items,notices,openNotice,openCase,comparison,setComparison,saveCases,saveAssessment,saveAudits,showCases,profile:page==='profile',design,informe}
  const oldCount=deliveries.filter(a=>stale(a,props)).length
  const groups=groupByCase(notices,p,items)
  const loose=groups.get(null)||[]
  // Los avisos del expediente (Google Drive, casos) no son alertas de monitoreo.
  const alertEvents=loose.filter(n=>!n.version&&!n.expediente)
  groups.set(null,loose.filter(n=>n.version||n.expediente))
  const openAlerts=alertEvents.filter(n=>!n.resolvedAt).length
  const alertCount={open:openAlerts,closed:alertEvents.length-openAlerts}
  return <div className="studio" {...drop}>
    <header className="studio-top">
      <button className="studio-logo" onClick={exit}><img src="/mark.svg" alt=""/>GroundZero</button>
      <button className="studio-back" onClick={exit}><ChevronLeft size={17}/>Proyectos</button>
      <span className="crumb">{p.name}</span>
      {alerts}<button type="button" className="studio-close" onClick={exit} aria-label="Cerrar obra"><X size={20}/></button>
    </header>
    <div className="studio-layout">
      <nav aria-label="Secciones del proyecto" className={'side'+(railOpen?' open':'')}>
        <div className="side-panel" ref={rail}>
          <button className="rail-toggle" aria-expanded={railOpen} onClick={()=>setRailOpen(!railOpen)}>
            {railOpen?<PanelLeftClose size={19}/>:<PanelLeftOpen size={19}/>}<span className="side-label">{railOpen?'Contraer menú':'Fijar menú abierto'}</span>
          </button>
          {sections.map(([key,label,Icon])=>{
            const count=key==='cases'?items.filter(c=>!c.closed).length+openAlerts:0
            return <React.Fragment key={key}>
              {sectionGroups[key]&&<small><span className="side-label">{sectionGroups[key]}</span></small>}
              <button aria-current={page===key||(page==='caseReport'||page==='monitor')&&key==='cases'||page==='studyReview'&&key==='alternatives'||editing&&key===(page==='edit'&&design?'cases':'summary')?'page':undefined}
                onClick={()=>key==='alternatives'?(setRailOpen(false),compareCase(comparison)):go(key)} title={label}>
                <Icon size={19}/><span className="side-label">{label}</span>
                {count>0&&<><b className="side-dot" aria-hidden="true">{count}</b><b className="side-count">{count}</b></>}
              </button>
            </React.Fragment>})}
          <div className="demo-label" title={agentMode}><Radio size={16}/><span className="side-label">{agentMode}</span></div>
        </div>
      </nav>
      <main className="studio-main" ref={top}>
        {page==='cases'?<Cases key={caseView} project={p} items={items} save={saveCases} expediente={expediente} openMatches={()=>go('match')} openDelivery={id=>go('deliveries',id)} openReport={id=>go('caseReport',id)} openControl={()=>{go('summary');setJump({id:'compliance-title',at:Date.now()})}} launch={launch} onCaseChange={setComparison} compareCase={compareCase} context={context}
          designId={design?.id} study={design&&<DesignStudy {...props} caseId={design.id} compareCase={compareCase}/>}
          notices={groups} openNotice={openNotice} cancelNotice={launch?.viaMonitor?()=>go('monitor',launch.notice):cancelNotice}
          monitorBar={<MonitorBar p={p} events={notices.filter(n=>!n.version&&!n.expediente)} monitor={monitor}/>}
          alerts={closed=>alertRows({d,events:alertEvents,closed,go})} alertCount={alertCount}/>:<>
          <div className="studio-title" key={'title-'+page+(selected||'')}>
            <div>{context}
              <h2 id="modal-title" tabIndex={-1}>{page==='summary'?p.name:page==='report'?'Informe general':page==='caseReport'?'Informe del '+numberOf(selected).toLowerCase():page==='studyReview'?'Evaluación de ejemplo':editing?page==='profile'?'Editar proyecto':design?'Editar ampliación':'Editar evaluación':page==='monitor'?'Alerta de monitoreo':page==='deliveries'?'Entrega del expediente':sections.find(s=>s[0]===page)[1]}</h2>
              {(page==='report'||page==='deliveries')&&<p className="place">{p.name}</p>}
              {page==='summary'&&<p className="place"><MapPin size={15}/>{p.location}</p>}</div>
            {['deliveries','coordination','report','caseReport'].includes(page)?null:page==='monitor'?<button className="soft" onClick={()=>openNotice(null)}><Bell size={16}/>Notificaciones</button>:!editing&&<div className="tools">
              {page==='summary'?<>
                <button className="soft" onClick={()=>go('profile')}><PencilLine size={16}/>Editar proyecto</button>
                <button className="primary" onClick={()=>showCases({newCase:true})}><Plus size={17}/>Nuevo caso</button>
                </>:page==='alternatives'&&(p.id!=='p01'||comparison!=null&&comparison!==design?.id)?null:<>
                <button className="soft" onClick={()=>go('edit')}><PencilLine size={16}/>{design?'Editar ampliación':'Editar evaluación'}</button>
                <button className="primary" onClick={()=>go('report')}><ClipboardCheck size={17}/>Informe general</button>
              </>}
            </div>}
          </div>
          {storageError&&<p className="bad" role="alert">El navegador no pudo guardar todos los cambios. Conserva una copia antes de cerrar.</p>}
          {oldCount>0&&page!=='deliveries'&&page!=='coordination'&&<button className="textlink" onClick={()=>go('coordination')}><FileOutput size={17}/>{oldCount===1?'Una entrega necesita actualizarse':oldCount+' entregas necesitan actualizarse'} <ChevronRight size={15}/></button>}
          {feedback&&!docsOpen&&<div className="saved" role="status"><Check size={17}/>{feedback}</div>}
          <Page key={current.id+'-'+page+(page==='deliveries'?(selected||''):'' )} {...props}/>
        </>}
        <DocsTab count={d.docs.length} open={docsOpen} onOpen={()=>{setVersionsOpen(false);setDocsOpen(true)}}/>
        <DocsDrawer open={docsOpen} onClose={()=>setDocsOpen(false)} feedback={docsOpen?feedback:''} docsProps={{...props,incoming,editing}}/>
        <VersionsStrip p={p} versions={versions} current={current} open={versionsOpen} focus={versionFocus||current.id} go={go}
          setOpen={(value,id)=>{if(value){setDocsOpen(false);if(id)setVersionFocus(id)}setVersionsOpen(value)}}/>
        <footer className="studio-note">{live?agentMode+' · Datos simulados. Las cifras las calculan los agentes de dominio. Requiere revisión profesional.':'Demo local · Datos de ejemplo y cálculos preliminares. Requiere revisión profesional.'}</footer>
      </main>
    </div>
    {dragging&&<div className="drop-overlay" aria-hidden="true"><div><Upload size={30}/><strong>Suelta para agregar a Documentos</strong><small>Los archivos quedan listos para guardar en {p.name}.</small></div></div>}
  </div>
}
function Overview(props){
  const {p,d,items,versions,go,notices,openNotice,openCase,showCases,design,commit,saveProject,informe}=props
  const drive=useDriveDocs()
  const {description,open,closed,unread,latest,figures,computedBy}=projectOverview(p,items,notices)
  const margins=design?versions.map(v=>evaluate(v.data).focus.margin):[]
  const cover=templates[p.cover||p.model]
  const counters=[
    [FolderOpen,'Casos abiertos',open.length,()=>showCases()],
    [CircleCheck,'Casos cerrados',closed,()=>showCases({closed:true})],
    [Bell,'Avisos sin leer',unread,()=>openNotice(null)],
    [History,'Versiones',versions.length,()=>go('versions')]
  ]
  return <>
    <section className="hero-study panel project-cover">
      <div className="hero-text">
        <span className="pill blue">{templates[p.model].type}</span>
        <h3>Ficha de la obra</h3>
        <p>{(d.profile??description)||'Agrega una descripción general de la obra en Editar proyecto.'}</p>
        {figures.length>0&&<div className="estimate">{figures.map(([label,text])=><p key={label}><strong>{label}.</strong> {text}</p>)}
          <small>{computedBy?'Calculado por el agente de '+computedBy+' con datos simulados.':'Datos simulados de la cartera.'}</small></div>}
        {p.references?.length>0&&<details className="project-references">
          <summary>Referencias públicas</summary>
          {p.references.map(({label,text,url})=><p key={label}>
            {url?<a href={url} target="_blank" rel="noreferrer">{label}</a>:<strong>{label}</strong>}. {text}
          </p>)}
        </details>}
        <button className="textlink" onClick={()=>go('coordination')}><Files size={17}/>Centro documental</button>
      </div>
      <div className="hero-image"><img src={cover.image} alt={'Maqueta de '+p.name}/></div>
    </section>
    <DrivePanel project={p} docs={drive}/>
    <Compliance p={p} commit={commit} saveProject={saveProject} items={items} openCase={openCase} drive={drive} informe={informe}/>
    <div className="metric-strip panel project-counts">
      {counters.map(([Icon,label,n,click])=><button key={label} onClick={click}>
        <span><Icon size={16}/>{label}</span><strong><CountUp value={n}/></strong>
      </button>)}
    </div>
    {margins.length>1&&<section className="panel margin-trend">
      <div><h3><TrendingUp/>Margen por versión</h3>
        <p><strong><CountUp value={margins.at(-1)} format={pct}/></strong> en la versión {versions.at(-1).id} · mínimo de {pct(d.floor)}</p>
        <button className="textlink" onClick={()=>go('versions')}>Ver versiones</button></div>
      <Sparkline values={margins} floor={d.floor} label="Margen sobre venta por versión" format={pct}/>
    </section>}
    {REPORT_IN_SUMMARY?<section className="summary-report" id="informe-general" aria-labelledby="summary-report-title">
      <div className="intro-line"><h3 id="summary-report-title" className="summary-report-title"><ClipboardCheck/>Informe general</h3>
        <button className="soft" onClick={()=>go('coordination')}><Files size={16}/>Centro documental</button></div>
      <ProjectReport {...props}/>
    </section>:<div className="split project-feed">
      <section className="panel">
        <h3><FolderOpen/>Casos abiertos</h3>
        {open.slice(0,3).map(c=><button className="row" key={c.id} onClick={()=>openCase(c.id)}>
          <span><small>{numberOf(c.id)} · {c.pending?'En revisión':c.report.topic}</small>{subject(c)}</span>
          <ChevronRight size={17}/>
        </button>)}
        {!open.length&&<p>{closed?'Todos los casos están cerrados.':'Todavía no hay casos en esta obra.'}</p>}
        <div className="tools"><button className="textlink" onClick={()=>showCases()}>Ver todos los casos</button><button className="textlink" onClick={()=>go('report')}>Informe general</button></div>
      </section>
      <section className="panel">
        <h3><Bell/>Últimos avisos</h3>
        {latest.map(n=><button className="row" key={n.id} onClick={()=>openNotice(n.id)}>
          <span><small>{date(n.time)}{!n.read?' · Sin leer':''}</small>{n.title}</span>
          {!n.read?<i className="new-dot"/>:<ChevronRight size={17}/>}
        </button>)}
        {!latest.length&&<p>Aún no hay avisos para esta obra.</p>}
        <button className="textlink" onClick={()=>openNotice(null)}>Ver todos los avisos</button>
      </section>
    </div>}
  </>
}

function DesignStudy({d,current,result:r,go,compareCase,caseId}){
  const o=r.focus
  return <>
    <section className="hero-study panel">
      <div className="hero-text">
        <span className={'pill '+(!r.best?'red':r.pending.length?'amber':'green')}>{current.actions.at(-1)?.type||r.status}</span>
        <h3>{r.best?'Opción '+o.id+' · '+o.label:'Revisar la propuesta'}</h3>
        <p>{d.brief}</p><p>{r.reason}</p>
        <div className="tools">
          <button className="textlink" onClick={()=>compareCase(caseId)}><Boxes size={17}/>Comparar alternativas</button>
          <button className="textlink" onClick={()=>go('edit')}><PencilLine size={16}/>Editar ampliación</button>
        </div>
      </div>
      <div className="hero-image"><Model option={o} large/></div>
    </section>
    <div className="metric-strip panel">
      {[[Layers,'Superficie adicional',fmt(o.area)+' m²','Meta de '+fmt(d.goal)+' m²'],[CalendarDays,'Plazo',o.time+' sem.','Máximo '+d.deadline+' sem.'],[Coins,'Costo del cambio',uf(o.cost),'Tope de '+uf(maxCost(d))],[Percent,'Margen sobre venta',pct(o.margin),'Mínimo de '+pct(d.floor)]].map(([Icon,label,n,info],i)=>
        <div key={label}><span><Icon size={16}/>{label}</span><strong className={(i===0?o.area<d.goal:i===1?o.time>d.deadline:o.room<0)?'bad':''}>{n}</strong><small>{info}</small></div>)}
    </div>
    <details className="panel case-checks">
      <summary>Revisión técnica · {r.pending.length?'Pendientes ('+r.pending.length+')':'Completa'}</summary>
      {r.required.map(key=><button className="row" key={key} onClick={()=>go('caseReport',caseId)}><span>{checks[key]}</span><span className={'pill '+(d[key]?'green':'amber')}>{d[key]?'Confirmado':'Pendiente'}</span></button>)}
      <div className="tools">
        <button className="textlink" onClick={()=>go('caseReport',caseId)}><ClipboardCheck size={16}/>Informe del caso</button>
        <button className="textlink" onClick={()=>go('monitor','access')}><Radio size={16}/>Revisar logística</button>
      </div>
    </details>
  </>
}
function Editor({p,d,commit,go,profile,design,openCase}){
  const initial=profile?{...d,profile:d.profile??projectOverview(p,[],[]).description}:d
  const [form,set]=useState(initial)
  const prop=k=>({value:form[k],required:true,onChange:e=>set({...form,[k]:e.target.value})})
  const numeric=(name,max,min=1,step=1)=><Numeric {...{name,set,max,min,step,data:form}}/>
  return <form className="editor" onSubmit={e=>{
    e.preventDefault()
    const updated={...form,name:form.name.trim(),location:form.location.trim(),brief:form.brief.trim()}
    if(profile){
      if(form.profile.trim()===initial.profile)updated.profile=d.profile
      else updated.profile=form.profile.trim()
      commit(updated,'Ficha de la obra','summary')
    }
    else commit(updated,design?'Edición del '+numberOf(design.id).toLowerCase():'Edición de la evaluación')
  }}>
    {profile?<section className="panel"><h3>Datos de la obra</h3><div className="form-grid">
      <label>Nombre del proyecto<input {...prop('name')} pattern=".*\S.*" maxLength={55}/></label>
      <label>Ubicación<input {...prop('location')} pattern=".*\S.*" maxLength={58}/></label>
      <label>Etapa<select value={form.stage} onChange={e=>set({...form,stage:Number(e.target.value)})}>{stages.map((s,i)=><option key={i} value={i}>{s}</option>)}</select></label>
      <label className="wide">Descripción de la obra<textarea rows="4" maxLength={500} value={form.profile} onChange={e=>set({...form,profile:e.target.value})}/></label>
    </div></section>:<>
    <section className="panel"><h3>{design?numberOf(design.id)+' · '+subject(design):'Evaluación de ejemplo'}</h3><div className="form-grid">
      <label className="wide">Solicitud del mandante<textarea rows="2" maxLength={400} {...prop('brief')}/></label>
    </div></section>
    <section className="panel"><h3>Condiciones de la oferta</h3><div className="form-grid">
      {numeric('goal')}{numeric('deadline',520)}{numeric('sale')}{numeric('floor',99,0,.01)}
    </div></section>
    <section className="panel"><h3>Diseño y costos de referencia</h3><p>Ejercicio de ampliación sobre 4 pisos de 400 m². Cada piso mide 3 m. Los límites son supuestos editables de la demo.</p><div className="form-grid">
      {numeric('levels',40)}{numeric('plate',50000)}{numeric('maxLevels',50)}{numeric('height',200,1,.1)}
      {p.driveBudget?<label>Costo base de B (UF)<input readOnly value={form.base}/><small>Desvincula el Excel en Documentos para editar el costo.</small></label>:numeric('base',undefined,0,'any')}
      {numeric('duration',520)}
    </div></section>
    </>}
    <div className="tools"><button type="button" className="soft" onClick={()=>!profile&&design?openCase(design.id):go('summary')}>Cancelar</button><button className="primary" disabled={(!profile&&!form.brief.trim())||JSON.stringify(form)===JSON.stringify(initial)}>Guardar nueva versión</button></div>
  </form>
}
