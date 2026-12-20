import React,{useEffect,useRef,useState} from 'react'
import {Bot,Calculator,CircleCheck,RotateCcw,ShieldCheck,Sparkles,Workflow,X} from 'lucide-react'
import {useLive,providers,sources,agentLine} from './LiveContext.js'
import './live.css'

const ago=at=>{
  const s=Math.max(0,Math.round((Date.now()-at)/1000))
  return s<60?'hace '+s+' s':s<3600?'hace '+Math.round(s/60)+' min':new Date(at).toLocaleTimeString('es-CL',{hour:'2-digit',minute:'2-digit'})
}
const tierLabel=a=>a.tier==='complex'?'Tarea compleja':/claude|large/.test(a.model||'')?'Tarea simple escalada al modelo fuerte':'Tarea simple'

// Pasos reales de una corrida (los emite el bucle del agente): modelo, herramientas y verificación.
const toolNames={comparar_cifras:'Costos y plazos compara las cifras',evaluar_alternativa:'Normativa, Costos y plazos e Ingeniería evalúan',
  comparar_alternativas:'Se comparan las alternativas',buscar_antecedentes:'Match busca antecedentes',consultar_caso:'Se consulta la ficha del caso',
  verificar_configuracion:'Ingeniería verifica la configuración',borrador_consulta_proveedor:'Se redacta la consulta al proveedor',
  consultar_norma_zona:'Normativa consulta la norma de la zona',buscar_ordenanza:'Normativa busca en la ordenanza',
  analizar_mercado:'Mercado analiza precios, alturas y pendiente del entorno',
  comparables_entorno:'Mercado revisa los precios del entorno',parametros_demo:'Mercado revisa la UF y los supuestos'}
export function stepText(step){
  if(step.kind==='model')return 'Consultando a '+(providers[step.provider]||step.provider||'un modelo')+(step.model?' ('+step.model.split(':').pop()+')':'')
  if(step.kind==='tool')return toolNames[step.name]||'Usa la herramienta '+step.name
  if(step.kind==='verify')return 'Verificando esquema, cifras y coherencia'
  if(step.kind==='repair')return 'La verificación pidió corregir: el agente reintenta'
  return step.kind
}
const stepIcon={model:Sparkles,tool:Calculator,verify:ShieldCheck,repair:RotateCcw}
export function AgentSteps({run,waiting}){
  const steps=run?.steps||[]
  return <div className="agent-steps" role="status" aria-live="polite">
    <p className="agent-steps-title"><span className="agent-spinner" aria-hidden="true"/>{run?(run.done?'Revisión lista':'El agente está revisando el caso…'):waiting}</p>
    <ol>{steps.map((step,i)=>{const Icon=stepIcon[step.kind]||CircleCheck
      return <li key={i} className={i===steps.length-1?'now':''}><Icon size={15}/>{stepText(step)}</li>})}</ol>
  </div>
}

// Botón de la cabecera: los agentes trabajando en la plataforma, en vivo.
export function AgentActivity(){
  const live=useLive()
  const [open,setOpen]=useState(false)
  const [,tick]=useState(0)
  const ref=useRef(null)
  useEffect(()=>{
    if(!open)return
    const dismiss=e=>{if(e.key==='Escape'||(e.type==='pointerdown'&&!ref.current?.contains(e.target)))setOpen(false)}
    const timer=setInterval(()=>tick(n=>n+1),5000)
    document.addEventListener('pointerdown',dismiss);document.addEventListener('keydown',dismiss)
    return ()=>{clearInterval(timer);document.removeEventListener('pointerdown',dismiss);document.removeEventListener('keydown',dismiss)}
  },[open])
  if(!live)return null
  const {activity,running,reading}=live
  const busy=running.length+reading.length
  return <div className="agent-activity" ref={ref}>
    <button className={'agent-button'+(busy?' busy':'')} aria-expanded={open} onClick={()=>setOpen(!open)}
      title="Actividad de los agentes" aria-label={'Actividad de los agentes'+(busy?', '+busy+' trabajando':'')}>
      <Bot size={20}/><span>Agentes</span>{busy>0&&<b key={busy} className="count-pop">{busy}</b>}<i className="pulse" aria-hidden="true"/>
    </button>
    {open&&<section className="agent-panel" aria-label="Actividad de los agentes">
      <header><div><strong>Agentes en la plataforma</strong>
        <small>{live.mode==='replay'?'Modo replay · respuestas grabadas de los modelos':'En vivo · Mistral y OpenRouter'}</small></div>
        <button onClick={()=>setOpen(false)} aria-label="Cerrar"><X size={18}/></button></header>
      {(running.length>0||reading.length>0)&&<div className="agent-now">
        {reading.map(r=><p key={'r'+r.id}><Sparkles size={15}/>Leyendo un aviso de {r.origin}…</p>)}
        {running.map(r=><p key={r.id}><Sparkles size={15}/><span>{r.project_name?r.project_name+' · ':''}{r.label}…{r.steps?.length>0&&<small> {stepText(r.steps.at(-1))}</small>}</span></p>)}
      </div>}
      <ol>
        {activity.slice(0,14).map(a=><li key={a.id} className={a.status==='ok'?'':'warn'}>
          <span className={'agent-tier '+a.tier}>{a.tier==='complex'?<Workflow size={15}/>:<Bot size={15}/>}</span>
          <div>
            <p><strong>{providers[a.provider]||'Reglas locales'}</strong> {a.label}{a.project_name&&<> · {a.project_name}</>}</p>
            <small>{tierLabel(a)} · {a.model||'sin modelo'} · {sources[a.source]||a.source} · {ago(a.at)}</small>
            {a.subagents?.length>0&&<div className="agent-subs">{a.subagents.map(s=><span key={s}>{s}</span>)}</div>}
          </div>
        </li>)}
        {!activity.length&&<li className="empty">Los agentes todavía no terminan ninguna tarea.</li>}
      </ol>
      <footer>Las cifras salen de los agentes de dominio. Los modelos leen, eligen y redactan. Datos simulados.</footer>
    </section>}
  </div>
}

// Línea de procedencia bajo una respuesta del agente.
export function AgentNote({agent,prefix='Revisado por'}){
  if(!agent)return null
  const ok=agent.status==='ok'
  return <p className={'agent-note'+(ok?'':' warn')}><Bot size={15}/>{ok?prefix+' '+agentLine(agent):agentLine(agent)}
    {ok&&agent.tools?.includes('comparar_cifras')&&<span> · cifras de Costos y plazos</span>}</p>
}
