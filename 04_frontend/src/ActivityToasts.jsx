import React, {useEffect, useRef, useState} from 'react'
import {Cloud, FileText, ArrowDown, ArrowUp, CircleCheck} from 'lucide-react'
import {onActivity} from './activity.js'
import './activity.css'

const LIFETIME = {download: 4200, upload: 4200, allgood: 7000}

// Animaciones de actividad: archivo que baja de la nube, archivo que sube y proyecto verificado.
// Se muestran en la capa superior (popover) para quedar visibles también sobre la ficha del proyecto.
export default function ActivityToasts() {
  const [items, setItems] = useState([])
  const layer = useRef(null)
  useEffect(() => onActivity(event => {
    setItems(old => [...old.filter(x => !(x.kind === event.kind && x.project === event.project && event.kind === 'allgood')), event].slice(-3))
    setTimeout(() => setItems(old => old.filter(x => x.id !== event.id)), LIFETIME[event.kind] || 4000)
  }), [])
  useEffect(() => {
    const el = layer.current
    if (!el?.showPopover) return
    if (items.length) { try { el.hidePopover() } catch { /* no visible */ } el.showPopover() }
    else try { el.hidePopover() } catch { /* ya oculto */ }
  }, [items])
  return <div ref={layer} popover="manual" className="activity-layer" aria-live="polite">
    {items.map(e => e.kind === 'allgood' ? <AllGood key={e.id} event={e}/> : <Transfer key={e.id} event={e}/>)}
  </div>
}

function Transfer({event}) {
  const up = event.kind === 'upload'
  const names = event.files || []
  return <div className={'activity-toast transfer ' + event.kind} role="status">
    <div className="activity-scene" aria-hidden="true">
      <span className="activity-cloud"><Cloud size={30}/></span>
      <span className="activity-track">{up ? <ArrowUp size={14}/> : <ArrowDown size={14}/>}</span>
      <span className="activity-doc"><FileText size={20}/></span>
    </div>
    <div>
      <strong>{up ? 'Se subió a ' : 'Se extrajo de '}{event.provider || 'la nube'}</strong>
      <small>{names.slice(0, 2).join(', ')}{names.length > 2 ? ' y ' + (names.length - 2) + ' más' : ''}</small>
    </div>
  </div>
}

function AllGood({event}) {
  return <div className="activity-toast allgood" role="status">
    <div className="activity-check" aria-hidden="true"><CircleCheck size={40}/>{Array.from({length: 10}, (_, i) => <i key={i} style={{'--i': i}}/>)}</div>
    <div>
      <strong>Todo su proyecto está bien</strong>
      <small>{event.project ? event.project + ': ' : ''}{event.detail || 'Una verificación completa no encontró casos ni discrepancias.'}</small>
    </div>
  </div>
}
