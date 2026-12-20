import React,{useState,useRef,useEffect} from 'react'
import {Landmark,FileSpreadsheet,Handshake,ChartNoAxesCombined,ChevronRight,ArrowLeft,ArrowRight,Plus,Check,ClipboardCheck,FileText,FolderOpen,Trash2,RefreshCw,ExternalLink,Upload,Download,AlertCircle,FileArchive,Files,Paperclip} from 'lucide-react'
import {catalog,recipients,recipient,template,isChange,minvu,catemu} from './catalog'
import {newDelivery,controls,verified,issues,stale,status,edit,refreshDelivery,taskFor} from './engine'
import {generate,putFile,review,remote} from './client'
import {date} from '../study/study'
import {numberOf} from '../caseReview'
import './deliveries.css'

const icons={dom:Landmark,bid:FileSpreadsheet,owner:Handshake,team:ChartNoAxesCombined}
const labels=['Destino','Antecedentes','Revisión','Descarga']
const back=<ArrowLeft size={16}/>
const arrow=<ArrowRight size={16}/>
function Status({a,ctx}){
  const label=status(a,ctx)
  return <span className={'pill '+(label==='Revisado'?'green':label==='Desactualizado'?'red':label==='Incompleto'?'amber':'blue')}>{label}</span>
}

function Home({ctx,create}){
  const [group,choose]=useState(null)
  const {deliveries,go}=ctx
  const rows=[...deliveries].sort((a,b)=>Number(stale(b,ctx))-Number(stale(a,ctx))||b.updated-a.updated)
  if(group)return <>
    <button className="textlink" onClick={()=>choose(null)}>{back} Cambiar destinatario</button>
    <section className="panel"><h3>{recipient(group).title}</h3>
      <p>Elige el documento que quieres preparar para {ctx.p.name}.</p>
      {catalog.filter(t=>t.group===group).map(t=><button className="row deliver-type" key={t.id} onClick={()=>create(t.id)}>
        <FileText size={19}/><span><b>{t.title}</b><small>{t.detail}</small></span>{t.form&&<small>MINVU {t.form}</small>}<ChevronRight size={17}/>
      </button>)}
    </section>
  </>
  return <>
    <div className="deliver-intro"><h3>¿Para quién es la entrega?</h3><span>Los borradores se guardan en este navegador.</span></div>
    <div className="deliver-grid">{recipients.map(r=>{
      const Icon=icons[r.id]
      return <button key={r.id} onClick={()=>choose(r.id)} className={'deliver-card '+r.id}>
        <span className="deliver-icon"><Icon size={23}/></span>
        <span><strong>{r.title}</strong><small>{r.subtitle}</small></span><ChevronRight size={19}/>
      </button>
    })}</div>
    <section className="panel"><div className="intro-line"><h3><FolderOpen/>Entregas del proyecto</h3><small>{rows.length} {rows.length===1?'guardada':'guardadas'}</small></div>
      {!rows.length&&<p>Cuando elijas un documento, aquí podrás retomar su preparación y ver si necesita actualizarse.</p>}
      {rows.map(a=><button className="row deliver-type" key={a.id} onClick={()=>go('deliveries',a.id)}>
        <span><b>{template(a.type).title}</b><small>{a.to||'Destinatario pendiente'} · V{a.version} · {date(a.updated)}</small></span>
        <Status a={a} ctx={ctx}/><ChevronRight size={17}/>
      </button>)}
    </section>
  </>
}

function Changes({a,patch,ctx}){
  const [ref,setRef]=useState(0)
  const update=(index,values)=>patch({changes:a.changes.map((c,i)=>index===i?{...c,...values}:c)})
  const add=c=>patch({changes:[...a.changes,{code:'',action:'R',before:'',after:'',detail:'',...c}]})
  const original=ctx.versions[ref].data.docs
  const now=ctx.d.docs
  const suggestions=[...now.filter(n=>!original.includes(n)).map(code=>({code,action:'A',after:'V'+ctx.current.id})),...original.filter(n=>!now.includes(n)).map(code=>({code,action:'E',before:'V'+(ref+1)}))].filter(c=>!a.changes.some(x=>x.code===c.code))
  return <section className="panel"><h3><Files/>Cambios respecto del permiso</h3>
    <p>Contrasta cada cambio con el expediente autorizado. Una versión interna no acredita un permiso.</p>
    {ctx.versions.length>1&&<details className="study-details"><summary>Buscar diferencias entre listas de archivos</summary>
      <label>Comparar con la versión actual<select value={ref} onChange={e=>setRef(Number(e.target.value))}>{ctx.versions.slice(0,-1).map((v,i)=><option key={v.id} value={i}>V{v.id} · {v.source}</option>)}</select></label>
      {suggestions.map(c=><button key={c.code} className="row" onClick={()=>add(c)}>{c.action==='A'?'Agregar':'Eliminar'} · {c.code}<Plus size={16}/></button>)}
      {!suggestions.length&&<p>Sin diferencias nuevas por nombre. Registra manualmente las láminas reemplazadas.</p>}
    </details>}
    {a.changes.map((c,i)=><div className="deliver-change" key={i}>
      <div className="intro-line"><b>Cambio {i+1}</b><button className="textlink" onClick={()=>patch({changes:a.changes.filter((_,j)=>j!==i)})}>Quitar</button></div>
      <div className="form-grid two">
        <label>Acción<select value={c.action} onChange={e=>update(i,{action:e.target.value})}><option value="A">A · Agregar</option><option value="R">R · Reemplazar</option><option value="E">E · Eliminar</option></select></label>
        {[['code','Plano o documento'],['before','Revisión autorizada'],['after','Nueva revisión'],['detail','Descripción del cambio']].map(([key,title])=>(key==='before'&&c.action==='A'||key==='after'&&c.action==='E')?null:<label key={key}>{title}<input value={c[key]} maxLength={240} onChange={e=>update(i,{[key]:e.target.value})}/></label>)}
      </div>
    </div>)}
    <button className="soft" onClick={()=>add({})}><Plus size={16}/>Agregar cambio</button>
  </section>
}

function Checklist({ctx,a,patch,busy,run}){
  const [newCheck,type]=useState('')
  const list=controls(a)
  const files=[...new Map([...(ctx.p.projectFiles||[]).filter(f=>ctx.d.docs.includes(f.name)),
    ...Object.values(a.evidence).map(e=>e.file).filter(Boolean)].map(f=>[f.id,f])).values()]
  const set=(key,ev)=>patch({evidence:{...a.evidence,[key]:ev}})
  function add(){
    if(!newCheck.trim())return
    const known=new Set(list.map(c=>c.label.toLowerCase()))
    const more=[]
    for(const label of newCheck.split(/\r?\n/).map(l=>l.trim())){
      if(label&&!known.has(label.toLowerCase())){
        known.add(label.toLowerCase())
        more.push({label,key:crypto.randomUUID()})
      }
    }
    if(more.length)patch({extra:[...a.extra,...more]})
    type('')
  }
  return <section className="panel">
    <div className="intro-line"><h3><Paperclip/>Respaldos</h3><small>{list.filter(c=>verified(c,a.evidence[c.key])).length} de {list.length} revisados</small></div>
    <p>{remote?'Los anexos se subirán al servicio configurado.':'Los archivos quedan en este navegador. La revisión del contenido es manual.'} Ajusta la lista a las bases o al trámite. Los respaldos marcados como requeridos son necesarios para este borrador. Justifica las demás excepciones.</p>
    {ctx.d.docs.some(name=>!files.some(f=>f.name===name))&&<small>Las referencias antiguas sin archivo original requieren volver a adjuntarlo.</small>}
    {list.map(c=>{
      const ev=a.evidence[c.key]||{}
      const compatible=f=>!c.ext||new RegExp('\\.('+c.ext+')$','i').test(f.name)
      const done=verified(c,ev)
      return <div key={c.key} className="deliver-check">
        <div className="intro-line"><b>{c.label}{c.required&&<small> · Requerido</small>}</b><span className={'pill '+(done?'green':'amber')}>{done?ev.skip?'No aplica':'Revisado':'Pendiente'}</span></div>
        {!ev.skip&&<>
          <div className="deliver-attach">
            {ev.file?<span><Paperclip size={15}/>{ev.file.name} <button className="textlink" onClick={()=>set(c.key,{})}>Quitar</button></span>:<>
              <label className="soft file-add"><Upload size={15}/>Adjuntar<input type="file" aria-label={'Adjuntar '+c.label} accept={c.ext==='pdf'?'.pdf':c.ext?'.xlsx,.xls':undefined} onChange={e=>{
                const file=e.target.files[0];e.target.value=''
                if(file)run(async()=>{
                  if(!compatible(file))throw new Error('Formato incorrecto para '+c.label)
                  set(c.key,{file:await putFile(a.project,file),checked:false})
                })
              }}/></label>
              {files.some(compatible)&&<select aria-label={'Reutilizar archivo para '+c.label} value="" onChange={e=>set(c.key,{file:files.find(f=>f.id===e.target.value),checked:false})}>
                <option value="">Usar un archivo disponible</option>{files.filter(compatible).map(f=><option key={f.id} value={f.id}>{f.name}</option>)}
              </select>}
            </>}
          </div>
          {ev.file&&<div className="deliver-attach">
            <input aria-label={'Referencia de '+c.label} placeholder="Página, lámina o celda (opcional)" maxLength={120} value={ev.ref||''} onChange={e=>set(c.key,{...ev,ref:e.target.value})}/>
            <label className="tick"><input type="checkbox" checked={!!ev.checked} onChange={e=>set(c.key,{...ev,checked:e.target.checked})}/>Revisé el respaldo</label>
          </div>}
        </>}
        {ev.skip&&<label>Motivo y referencia<input value={ev.reason||''} maxLength={220} onChange={e=>set(c.key,{...ev,reason:e.target.value})} placeholder="Indica la cláusula o el motivo de la excepción"/></label>}
        <div className="tools">
          {!ev.file&&!c.required&&<button className="textlink" onClick={()=>set(c.key,{skip:!ev.skip})}>{ev.skip?'Solicitar respaldo':'No aplica'}</button>}
          {a.extra.includes(c)&&<button className="textlink" onClick={()=>{const evidence={...a.evidence};delete evidence[c.key];patch({extra:a.extra.filter(x=>x.key!==c.key),evidence})}}><Trash2 size={14}/>Quitar requisito</button>}
        </div>
      </div>
    })}
    <div className="deliver-attach"><textarea aria-label="Requisitos adicionales" rows={2} maxLength={3000} value={newCheck} placeholder="Pega requisitos de las bases, uno por línea" onChange={e=>type(e.target.value)}/>
      <button className="soft" disabled={!newCheck.trim()||busy} onClick={add}><Plus size={15}/>Añadir a la lista</button></div>
  </section>
}

function Form({ctx,a,patch,run,busy}){
  const t=template(a.type)
  return <>
    <section className="panel"><div className="intro-line"><h3><FileText/>Datos de la entrega</h3>
      {t.group==='dom'&&<a className="textlink" href={minvu} target="_blank" rel="noreferrer">MINVU {t.form} <ExternalLink size={15}/></a>}
      {t.group==='bid'&&<a className="textlink" href={catemu} target="_blank" rel="noreferrer">Ejemplo de bases · Catemu <ExternalLink size={15}/></a>}
    </div>
    <p>{t.group==='dom'?'Guía para preparar el expediente. Comprueba con la DOM el trámite, los anexos y las firmas aplicables.':t.group==='bid'?'Los requisitos dependen de cada llamado. Transcribe las cifras de los documentos para contrastarlas.':t.group==='owner'?'Incluye solo información que se pueda compartir con el mandante.':'El contenido se prepara a partir de los registros vigentes de esta obra.'}</p>
    <div className="form-grid two">
      <label>Destinatario<input value={a.to} placeholder="Institución, empresa o equipo" maxLength={120} onChange={e=>patch({to:e.target.value})}/></label>
      <label>Proyecto<input readOnly value={ctx.d.name+' · V'+ctx.current.id}/></label>
      <label className="wide">Alcance del encargo<textarea rows={3} maxLength={1800} value={a.scope} onChange={e=>patch({scope:e.target.value})}/></label>
      {t.fields.map(f=>{
        const attrs={value:a.values[f.key]||'',placeholder:f.hint,onChange:e=>patch({values:{...a.values,[f.key]:e.target.value}})}
        return <label key={f.key} className={f.type==='long'?'wide':''}>{f.label}{f.type==='long'?<textarea rows={3} maxLength={4000} {...attrs}/>:<input type={f.type} maxLength={180} {...attrs}/>}</label>
      })}
      {t.group==='bid'&&ctx.p.previous?.length>0&&<small className="wide">Referencias históricas para verificar · {ctx.p.previous.map(h=>h.name).filter(Boolean).join(', ')}. Adjunta los certificados que exijan las bases.</small>}
      <label className="wide">Observaciones para el destinatario (opcional)<textarea rows={2} value={a.note} maxLength={1800} onChange={e=>patch({note:e.target.value})}/></label>
    </div>
    </section>
    {isChange(t.id)&&<Changes {...{a,patch,ctx}}/>}
    {t.group!=='team'&&<Checklist {...{a,patch,ctx,busy,run}}/>}
  </>
}

function Preview({s}){
  return <section className="panel deliver-preview">
    <div className="intro-line"><b>GroundZero · {s.group}</b><span className={'pill '+(s.approval?'green':'amber')}>{s.approval?'Revisión interna':'Borrador'}</span></div>
    <h3>{s.title}</h3>
    <p>{s.source.name} · {s.source.location} · V{s.source.version} · R{s.revision}</p>
    <small>Para {s.to} · {date(s.at)}</small>
    {s.sections.map(([label,value],i)=><div key={i}><b>{label}</b><p>{value}</p></div>)}
    {!!s.annexes.length&&<div><b>Índice de respaldos</b>{s.annexes.map((x,i)=><p key={i}>{i+1}. {x.label} · {x.reference}</p>)}</div>}
    {s.approval&&<div><b>Revisión interna</b><p>{s.approval.by} · {date(s.approval.at)}</p></div>}
    <small>Documento de trabajo. Requiere las firmas y los formatos oficiales que correspondan.</small>
  </section>
}

export default function Deliveries(ctx){
  const {p,go,selected,deliveries,saveDelivery,items,saveCases,openCase,current}=ctx
  const a=deliveries.find(d=>d.id===selected)
  const [busy,working]=useState(false),[error,fail]=useState(''),[by,sign]=useState(''),[include,attach]=useState(false)
  const [discard,askDiscard]=useState(false)
  const [message,say]=useState('')
  const top=useRef(null)
  const stage=a?.stage||0
  useEffect(()=>{
    const dialog=top.current?.closest('dialog')
    if(dialog)dialog.scrollTop=0
    sign('');attach(false);fail('');say('')
  },[selected,stage])
  useEffect(()=>{
    if(stage===3)top.current?.querySelector('.deliver-export')?.scrollIntoView({block:'center'})
  },[stage])
  const task=a&&items.find(i=>i.deliveryId===a.id)
  const remember=(row,createTask=false)=>{
    const id=task?.id??Math.max(0,...items.map(i=>i.id))+1
    const updated={...row,updated:Date.now(),caseId:task?.id??(createTask?id:null)}
    saveDelivery(updated)
    if(task||createTask){
      const next=taskFor(updated,id)
      if(JSON.stringify(next)!==JSON.stringify(task))saveCases([next,...items.filter(i=>i.id!==id)])
    }
  }
  const create=type=>{
    const row=newDelivery(ctx,type,crypto.randomUUID())
    remember(row)
    go('deliveries',row.id)
  }
  const patch=data=>{askDiscard(false);fail('');say('');remember(edit(a,data))}
  async function run(fn){
    working(true);fail('');say('')
    try{await fn()}catch(e){fail(e.message||'No se pudo completar la operación.')}finally{working(false)}
  }
  if(!a)return <div ref={top} className="deliver"><Home key={selected||'home'} ctx={ctx} create={create}/></div>
  const t=template(a.type),problems=issues(a),outdated=stale(a,ctx),s=a.snapshot
  function refresh(){
    remember(refreshDelivery(a,ctx))
  }
  const download=format=>run(async()=>{
    const files=await import('./files')
    await files.download(s,format,include)
    say('Se preparó el archivo '+format.toUpperCase()+'.')
  })
  return <div className="deliver" ref={top}>
    <div className="intro-line"><button className="textlink" onClick={()=>go('deliveries')}>{back} Todas las entregas</button><Status a={a} ctx={ctx}/></div>
    <div className="deliver-steps">{labels.map((label,i)=><span className={i===stage?'active':i<stage?'done':''} key={label} aria-current={stage===i?'step':undefined}><i>{i<stage?<Check size={14}/>:i+1}</i>{label}</span>)}</div>
    <div className="intro-line"><h3>{t.title}</h3><small>{recipient(t.group).title} · {s?'R'+s.revision+' · ':''}V{a.version}</small></div>
    {s&&outdated&&<section className="panel deliver-alert"><h3><RefreshCw/>La información cambió</h3>
      <p>{current.id!==a.version?'El proyecto pasó de V'+a.version+' a V'+current.id+'.':'Cambiaron los datos usados en el informe.'} Revisa los datos y los respaldos antes de generar la nueva revisión. La descarga anterior queda deshabilitada.</p>
      <button className="primary" onClick={refresh}>Actualizar antecedentes</button></section>}
    {busy&&<div className="deliver-toast" role="status">Procesando…</div>}
    {error&&<div className="deliver-toast error" role="alert">{error}</div>}
    {message&&<div className="deliver-toast" role="status">{message}</div>}
    <fieldset disabled={busy} className="deliver-body">
      {!s&&<>
        {current.id!==a.version&&<div className="deliver-alert">La obra cambió a V{current.id}. Actualiza los antecedentes y revisa las cifras. <button className="textlink" onClick={refresh}>Actualizar a V{current.id}</button></div>}
        {current.id===a.version&&<Form {...{ctx,a,patch,run,busy}}/>}
        {current.id===a.version&&<section className="panel deliver-review">
          <div className="intro-line"><h3>{problems.length?<AlertCircle/>:<Check/>}{problems.length?'Controles pendientes ('+problems.length+')':'Listo para generar'}</h3>
            {task?<button className="textlink" onClick={()=>openCase(task.id)}>{numberOf(task.id)} · {task.closed?'Resuelto':'Abierto'} {arrow}</button>:problems.length>0&&<button className="soft" onClick={()=>{remember(a,true);say('Se creó un caso para estos controles. Se cerrará al completarlos.')}}><Plus size={15}/>Crear caso por faltantes</button>}
          </div>
          {problems.length>0&&<ul>{problems.map((x,i)=><li key={i}>{x}</li>)}</ul>}
          <div className="tools"><button className="primary" disabled={!!problems.length||current.id!==a.version} onClick={()=>run(async()=>{
            const snapshot=await generate(a,ctx)
            remember({...a,snapshot,revision:snapshot.revision,stage:2})
          })}>Generar borrador {arrow}</button>
          <button className="soft" onClick={()=>go('deliveries')}>Guardar y salir</button></div>
        </section>}
      </>}
      {s&&<>
        <Preview s={s}/>
        {!outdated&&<section className="panel deliver-export">
          {s.approval?<><h3><Download/>Descargar entrega revisada</h3><p>El ZIP reúne las versiones PDF, Word y Excel. Al crear otra revisión tendrás que volver a confirmar los datos.</p></>:<>
            <h3><ClipboardCheck/>Revisión interna</h3>
            <p>Revisa la vista previa antes de confirmar. No se firma ni se envía nada a terceros.</p>
            <label>Responsable de la revisión<input placeholder="Nombre o cargo" maxLength={80} value={by} onChange={e=>sign(e.target.value)}/></label>
            <div className="tools"><button className="primary" disabled={!by.trim()} onClick={()=>run(async()=>remember(await review(a,ctx,by)))}>Confirmar revisión {arrow}</button></div>
          </>}
          <div className="tools">
            <button className="soft" onClick={()=>patch({})}><RefreshCw size={16}/>{s.approval?'Crear nueva revisión':'Editar datos'}</button>
            {!s.approval&&<button className="soft" onClick={()=>download('pdf')}><Download size={16}/>PDF de borrador</button>}
          </div>
          {s.approval&&<>
            {s.annexes.some(x=>x.file)&&<label className="tick include-files"><input type="checkbox" checked={include} onChange={e=>attach(e.target.checked)}/>Incluir archivos originales en el ZIP</label>}
            <div className="tools">{[['zip','Descargar ZIP',FileArchive],['pdf','PDF',FileText],['docx','Word',Files],['xlsx','Excel',FileSpreadsheet]].map(([format,label,Icon])=>
              <button key={format} className={format==='zip'?'primary':'soft'} onClick={()=>download(format)}><Icon size={16}/>{label}</button>)}</div>
          </>}
        </section>}
      </>}
      {!task&&!a.snapshot&&!a.revision&&<div className="tools">
        {discard?<><span>¿Descartar este borrador sin generar?</span>
          <button className="soft" onClick={()=>askDiscard(false)}>Cancelar</button>
          <button className="soft" onClick={()=>{ctx.discardDelivery(a.id);go('deliveries')}}>Sí, descartar</button></>:
          <button className="textlink" onClick={()=>askDiscard(true)}><Trash2 size={15}/>Descartar borrador</button>}
      </div>}
      {!!a.history.length&&<details className="panel"><summary>Revisiones anteriores ({a.history.length})</summary>{a.history.map(h=><p key={h.revision}>R{h.revision} · V{h.version} · {date(h.at)} · {h.approval?'Revisó '+h.approval.by:'Borrador'}</p>)}</details>}
    </fieldset>
  </div>
}
