import React,{useEffect,useRef} from 'react'
import {useEscape} from '../live/Motion.jsx'
import {Check,Files,X} from 'lucide-react'
import {Documents} from './Views'
import './drawer.css'

// Pestaña fija en el borde derecho: abre el expediente sin ocupar lugar en la barra lateral.
export function DocsTab({count,open,onOpen}){
  return <button className="docs-tab" aria-expanded={open} aria-controls="docs-drawer" onClick={onOpen} tabIndex={open?-1:0}>
    <Files size={18} aria-hidden="true"/><span>Documentos</span>{count>0&&<b aria-label={count+' archivos'}>{count}</b>}
  </button>
}

// Panel que entra desde la derecha. Sigue montado al cerrarse para conservar archivos sin guardar.
export function DocsDrawer({open,onClose,feedback,docsProps}){
  const panel=useRef(null)
  const heading=useRef(null)
  const opener=useRef(null)
  useEscape(open,onClose)
  useEffect(()=>{
    if(open){
      opener.current=document.activeElement
      const timer=setTimeout(()=>heading.current?.focus({preventScroll:true}),40)
      return ()=>clearTimeout(timer)
    }
    if(opener.current) {
      const target=opener.current.isConnected?opener.current:panel.current?.closest('.studio')?.querySelector('.docs-tab')
      target?.focus({preventScroll:true})
      opener.current=null
    }
  },[open])
  function trapFocus(event){
    if(event.key!=='Tab')return
    const fields=[...panel.current.querySelectorAll('button:not(:disabled),input:not(:disabled),summary,a[href]')]
      .filter(field=>field.tabIndex>=0&&field.getClientRects().length)
    const first=fields[0], last=fields.at(-1), focused=document.activeElement
    if(event.shiftKey&&(focused===first||focused===heading.current)){
      event.preventDefault()
      last?.focus()
    }else if(!event.shiftKey&&focused===last){
      event.preventDefault()
      first?.focus()
    }
  }
  const {p,current}=docsProps
  return <>
    <div className={'docs-scrim'+(open?' open':'')} onClick={onClose} aria-hidden="true"/>
    <aside id="docs-drawer" ref={panel} className={'docs-drawer'+(open?' open':'')} role="dialog" aria-modal={open?true:undefined} aria-labelledby="docs-title" inert={!open} onKeyDown={trapFocus}>
      <header>
        <div><small>{p.name} · Versión {current.id}</small><h2 id="docs-title" ref={heading} tabIndex={-1}>Documentos</h2></div>
        <button className="docs-close" onClick={onClose} aria-label="Cerrar documentos"><X size={20}/></button>
      </header>
      <div className="docs-body">
        {feedback&&<div className="saved" role="status"><Check size={17}/>{feedback}</div>}
        <Documents key={current.id} {...docsProps}/>
      </div>
    </aside>
  </>
}
