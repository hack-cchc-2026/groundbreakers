import React, {useState} from 'react'
import {ArrowUpRight, Bot, ChevronDown, ListFilter, Radio} from 'lucide-react'
import './portfolioAgent.css'

export default function PortfolioAgent({priorities, live, ordered, setOrdered, open}) {
  const [expanded, setExpanded] = useState(false)
  const actionable = priorities.filter(row => row.reason)
  const needsAttention = actionable.some(row => row.rank >= 2)
  const {running = [], reading = []} = live || {}
  const busy = running.filter(run => !run.done).length + reading.length
  const mode = !live ? 'Demo local' : !live.online ? 'Conexión interrumpida' :
    live.mode === 'replay' ? 'Respuestas grabadas' : 'Conectado'

  return <section className="portfolio-agent" aria-labelledby="portfolio-agent-title">
    <header className="portfolio-agent-heading">
      <span className="portfolio-agent-mark"><Bot size={23}/></span>
      <div>
        <h2 id="portfolio-agent-title">Agente de cartera</h2>
        <p role="status"><Radio size={14}/>{mode}{busy > 0 && live?.online ? ' · '+busy+' en revisión' : ''}</p>
      </div>
      <label className="portfolio-order"><ListFilter size={17}/>
        <input type="checkbox" checked={ordered} onChange={event => setOrdered(event.target.checked)}/>
        Ordenar por prioridad
      </label>
    </header>
    <div className="portfolio-recommendations">
      <div className="portfolio-recommendations-title">
        <h3>{needsAttention ? 'Proyectos que requieren atención' : actionable.length ? 'Proyectos en seguimiento' : 'Sin prioridades pendientes'}</h3>
        {actionable.length > 3 && <button className="portfolio-more" type="button" aria-expanded={expanded}
          aria-controls="portfolio-recommendation-list" onClick={() => setExpanded(value => !value)}>
          {expanded ? 'Mostrar menos' : 'Ver los '+actionable.length+' proyectos'}<ChevronDown size={16}/>
        </button>}
      </div>
      {actionable.length > 0 && <ul id="portfolio-recommendation-list">
        {actionable.slice(0, expanded ? actionable.length : 3).map(row => <li key={row.project.id}>
          <button type="button" onClick={() => open(row)}>
            <span className="portfolio-recommendation-copy"><small>{row.project.name}</small>
              {row.rank >= 4 && <span className="portfolio-priority">{row.rank === 5 ? 'Prioridad alta' : 'Bloqueo'}</span>}
              <strong>{row.reason.label}</strong>
              {row.reason.detail && <span className="portfolio-reason">{row.reason.detail}</span>}
            </span>
            <span className="portfolio-recommendation-arrow"><ArrowUpRight size={17}/></span>
          </button>
        </li>)}
      </ul>}
    </div>
  </section>
}
