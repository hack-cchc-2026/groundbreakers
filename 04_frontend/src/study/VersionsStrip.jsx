import React,{useEffect,useRef,useState} from 'react'
import {ChevronUp,GitCompareArrows,X} from 'lucide-react'
import {Comparisons} from './Views'
import {date,evaluate,fields,pct} from './study'
import './versions.css'
import {useEscape} from '../live/Motion.jsx'

const summary=v=>v.id===1?'Datos iniciales':v.changes.map(k=>fields[k]).filter(Boolean).join(' · ')||v.source

// Franja inferior con la línea de tiempo de versiones. Al abrirla sube como hoja con la comparación.
export default function VersionsStrip({p,versions,current,open,focus,setOpen,go,offset}){
  const [peek,setPeek]=useState(null)
  const heading=useRef(null)
  useEffect(()=>{if(open)setTimeout(()=>heading.current?.focus({preventScroll:true}),60)},[open,focus])
  useEscape(open,()=>setOpen(false))
  const shown=peek?versions.find(v=>v.id===peek.id):null
  const show=(e,id)=>{const bar=e.currentTarget.closest('.versions-bar').getBoundingClientRect(),node=e.currentTarget.getBoundingClientRect()
    setPeek({id,x:Math.min(Math.max(node.left+node.width/2-bar.left,180),bar.width-180)})}
  const timeline=(compact)=><ol className={'version-line'+(compact?' compact':'')} aria-label="Versiones">
    {versions.map(v=><li key={v.id}>
      <button className={'version-node'+(v.id===current.id?' current':'')+(open&&v.id===focus?' focus':'')}
        onClick={()=>setOpen(true,v.id)} onMouseEnter={e=>show(e,v.id)} onMouseLeave={()=>setPeek(null)}
        onFocus={e=>show(e,v.id)} onBlur={()=>setPeek(null)} aria-label={'Versión '+v.id+' · '+v.source}>
        <span>V{v.id}</span>
      </button>
    </li>)}
  </ol>
  return <>
    <div className={'versions-scrim'+(open?' open':'')} onClick={()=>setOpen(false)} aria-hidden="true"/>
    <section className={'versions-sheet'+(open?' open':'')} style={{'--offset':offset}} aria-labelledby="versions-title">
      <div className="versions-bar" onClick={e=>{if(!e.target.closest('button'))setOpen(!open,current.id)}}>
        <button className="versions-toggle" aria-expanded={open} onClick={()=>setOpen(!open,current.id)}>
          <GitCompareArrows size={18}/><strong id="versions-title" ref={heading} tabIndex={-1}>Versiones</strong>
          <small>V{current.id} vigente · {versions.length} en total</small>
        </button>
        {timeline(true)}
        <button className="versions-chevron" onClick={()=>setOpen(!open,current.id)} aria-label={open?'Cerrar versiones':'Abrir versiones'}>
          {open?<X size={19}/>:<ChevronUp size={19}/>}
        </button>
        {shown&&<div className="version-peek" role="tooltip" style={{left:peek.x}}>
          <strong>V{shown.id} · {shown.source}</strong><small>{date(shown.at)}</small>
          <p>{summary(shown)}</p>{p.id==='p01'&&<p>Margen {pct(evaluate(shown.data).focus.margin)} · {shown.actions.at(-1)?.type||evaluate(shown.data).status}</p>}
        </div>}
      </div>
      <div className="versions-body" aria-hidden={!open}>
        {open&&<Comparisons p={p} key={focus} versions={versions} current={current} go={go} selected={focus}/>}
      </div>
    </section>
  </>
}
