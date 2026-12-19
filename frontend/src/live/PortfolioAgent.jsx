import React from 'react'
import {ArrowUpRight, Bot, ListFilter, Radio} from 'lucide-react'
import './portfolioAgent.css'

export default function PortfolioAgent({priorities, live, ordered, setOrdered, open}) {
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
      <h3>{needsAttention ? 'Proyectos que requieren atención' : actionable.length ? 'Proyectos en seguimiento' : 'Sin prioridades pendientes'}</h3>
      {actionable.length > 0 && <ul>
        {actionable.slice(0, 3).map(row => <li key={row.project.id}>
          <button type="button" onClick={() => open(row)}>
            <span><small>{row.project.name}</small><strong>{row.reason.label}</strong>
              {row.reason.detail && <span className="portfolio-reason">{row.reason.detail}</span>}
            </span>
            <ArrowUpRight size={17}/>
          </button>
        </li>)}
      </ul>}
    </div>
  </section>
}
