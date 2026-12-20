import React,{useState} from 'react'
import {Check,X,FileText,PencilLine,Scale,FolderOpen,ChevronRight,Bot} from 'lucide-react'
import {caseContext,contextOptions,interpret,recordProposal} from './caseProposal.js'
import {fromDrive} from './study/expedienteActions.js'
import {connected} from './drive/sync.js'
import GoogleDrivePicker from './drive/GoogleDrivePicker'
import {date} from './study/study'

const MODE={custom:'custom',apply:'preview'}

// Acciones de un caso detectado por un agente: la corrección sugerida con su evidencia, alternativas según el
// hallazgo y propuestas propias interpretadas con el contexto completo del caso. Nada se aplica sin aprobación.
export default function AutoCaseActions({item,project,expediente,save,initial}){
  const ctx=caseContext(item,project?.expediente?.actual,project)
  const [mode,setMode]=useState(MODE[initial?.action]||null)
  const [text,setText]=useState('')
  const [result,setResult]=useState(null)
  const [busy,setBusy]=useState('')
  const [error,setError]=useState('')
  if(!ctx||!expediente)return null
  const s=ctx.sugerencia
  const f=ctx.fields[0]
  const decision=ctx.decision?.estado
  const pendingFix=ctx.kind==='documental'&&s&&ctx.aplicable&&decision!=='aprobada'&&!item.closed
  const drive=s&&fromDrive(project,s)
  async function run(label,task){
    setBusy(label);setError('')
    try{await task()}catch(err){setError(err.message||'No se pudo completar la acción.')}finally{setBusy('')}
  }
  const approve=()=>run('apply',()=>expediente.apply(s,item.id))
  const reject=()=>{expediente.reject(s);save({...item,auto:{...item.auto,eventos:[...item.auto.eventos,{at:Date.now(),tipo:'rechazada',detalle:'Sugerencia rechazada por el usuario. El caso sigue abierto hasta que los documentos coincidan.'}]}})}
  const open=name=>run('open',()=>expediente.openDocument(name))
  function choose(o){
    if(o.action==='apply'||o.action==='custom'){setMode(MODE[o.action]);setResult(null);return}
    if(o.action==='source')return open(ctx.rector.archivo||ctx.rector.codigo)
    if(o.action==='reject')return reject()
    if(o.action==='norm'&&ctx.norma?.url)return window.open(ctx.norma.url+(ctx.norma.pagina?'#page='+ctx.norma.pagina:''),'_blank','noopener')
    if(o.action==='design')return expediente.openDocuments()
  }
  function analyze(e){
    e.preventDefault()
    const r=interpret(ctx,text)
    setResult(r)
    save(recordProposal(item,r))
  }
  const approveButton=label=>drive&&!connected()?<GoogleDrivePicker onBusy={()=>{}} onReconnect={()=>setError('')} label="Reconectar Google Drive para aprobar"/>:
    <button className="primary" disabled={!!busy} onClick={approve}><Check size={16}/>{busy==='apply'?'Aplicando…':label||(drive?'Aprobar y actualizar en Drive':'Aprobar y corregir documento')}</button>
  const facts=p=>[['Documento',p.documento],['Ubicación',p.ubicacion],['Valor actual',p.actual],['Valor propuesto',p.propuesto],['Fuente',p.fuente],['Motivo',p.motivo]].filter(([,v])=>v)
  const options=contextOptions(ctx)
  return <div className="auto-actions">
    {pendingFix&&f&&<section className={'auto-fix'+(mode==='preview'?' focus':'')} aria-label="Corrección sugerida">
      <h3>Corrección sugerida</h3>
      <dl className="auto-facts">{facts({documento:s.documento,ubicacion:f.ubicacion,actual:f.valor_actual,propuesto:f.valor_propuesto,
        fuente:[ctx.rector?.codigo,ctx.rector?.revision].filter(Boolean).join(' '),motivo:f.motivo}).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {s.cambios.length>1&&<small>También se actualizan: {s.cambios.filter(c=>c!==s.cambios.find(x=>x.campo===f.campo)).map(c=>c.nombre.charAt(0).toLowerCase()+c.nombre.slice(1)+' ('+c.valor_actual+' → '+c.valor_propuesto+')').filter((v,i,a)=>a.indexOf(v)===i).join(', ')}.</small>}
      <div className="tools">
        {approveButton()}
        <button className="soft" disabled={!!busy} onClick={()=>{setMode('custom');setResult(null)}}><PencilLine size={16}/>Proponer otra corrección</button>
        <button className="soft" disabled={!!busy} onClick={()=>open(s.documento)}><FileText size={16}/>Ver documento original</button>
        {decision!=='rechazada'&&<button className="soft" disabled={!!busy} onClick={reject}><X size={16}/>Rechazar</button>}
      </div>
      {decision==='rechazada'&&<p><span className="pill amber">Sugerencia rechazada</span> El caso sigue abierto hasta que los documentos coincidan.</p>}
      <small>{drive?'Se corrige el PDF y se actualiza el mismo archivo en Google Drive; la revisión anterior queda respaldada.':'Se genera una revisión nueva del PDF y se conserva la anterior.'} Luego se vuelve a evaluar el expediente y el caso se cierra solo si la corrección se comprueba.</small>
    </section>}
    {decision==='aprobada'&&!item.closed&&<p className="approval-note">Corrección aprobada · esperando que la evaluación compruebe que los documentos coinciden.</p>}
    {error&&<p className="bad" role="alert">{error}</p>}

    {!item.closed&&<><h3>Alternativas recomendadas</h3>
    <div className="case-options">{options.map((o,i)=><button key={o.action+i} disabled={!!busy} onClick={()=>choose(o)}>
      <span className="option-letter">{String.fromCharCode(65+i)}</span><strong>{o.title}</strong><ChevronRight size={18}/>
      <span className="option-info">{o.detail}</span></button>)}</div></>}

    {mode==='custom'&&!item.closed&&<form className="assessment auto-proposal" onSubmit={analyze}>
      <label htmlFor="auto-proposal">¿Qué corrección propones?</label>
      <textarea id="auto-proposal" autoFocus rows={3} maxLength={600} value={text} onChange={e=>setText(e.target.value)}
        placeholder={f?'Ej. Dejar '+f.nombre.toLowerCase()+' de '+(ctx.documento?.codigo||'este documento')+' en el valor que corresponda.':'Describe la corrección.'}/>
      <small>El agente de {ctx.agente} la contrasta con {ctx.rector?[ctx.rector.codigo,ctx.rector.revision].filter(Boolean).join(' '):'los documentos'}{f?.limit?' y el límite normativo':''}. No se piden costos ni plazos si no corresponden.</small>
      <button className="primary" disabled={!text.trim()}><Bot size={16}/>Analizar propuesta</button>
    </form>}
    {result&&<section className={'decision '+result.status} role="status">
      <p>{result.message}</p>
      {result.preview&&<dl className="auto-facts">{facts(result.preview).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
      <div className="tools">
        {result.intent==='apply'&&pendingFix&&approveButton()}
        {result.intent==='contradicts'&&pendingFix&&approveButton('Aplicar '+f.valor_propuesto+' (valor del documento rector)')}
        {result.intent==='design'&&<button className="soft" onClick={expediente.openDocuments}><FolderOpen size={16}/>Ir a Documentos</button>}
        {result.intent==='design'&&ctx.norma?.url&&<button className="soft" onClick={()=>window.open(ctx.norma.url,'_blank','noopener')}><Scale size={16}/>Ver norma</button>}
      </div>
    </section>}
    {ctx.propuestas.length>0&&<details><summary>Propuestas del usuario ({ctx.propuestas.length})</summary>
      <ul className="auto-history">{[...ctx.propuestas].reverse().map((p,i)=><li key={i}><b>{date(p.at)} · «{p.texto}»</b> {p.respuesta}</li>)}</ul></details>}
  </div>
}
