import React, { useEffect, useState } from 'react'
import { Scale, Coins, CalendarClock, Wrench, History, Building2, ExternalLink, BadgeCheck,
  Database, CloudOff, ShieldCheck } from 'lucide-react'
import { agents, origins, principles, counts, filterBy, confirmedBy } from './sources.js'
import { request } from './demo-api.js'
import { useLive } from './live/LiveContext.js'
import './sources.css'

const icons = { normativa: Scale, costos: Coins, plazos: CalendarClock, ingenieria: Wrench, match: History, mercado: Building2 }

function when(iso) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleString('es-CL', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

// Con la API en línea, se contrasta el catálogo con lo que los agentes usan ahora.
function useServerSources(live) {
  const [server, setServer] = useState(null)
  useEffect(() => {
    if (!live) return
    let alive = true
    request('/agents/data-sources').then(data => alive && setServer(data)).catch(() => alive && setServer(null))
    return () => { alive = false }
  }, [live])
  return server
}

function Status({ live, server }) {
  const kb = server?.base_de_conocimiento
  if (kb?.disponible) {
    const date = when(kb.consultado)
    return <p className="sources-status ok"><Database size={18} />
      <span>Comprobado con la base de conocimiento{date ? <> · consultada el <b>{date}</b></> : null}. Las fuentes marcadas como <b>en uso</b> son las que los agentes están leyendo ahora.</span></p>
  }
  return <p className="sources-status"><CloudOff size={18} />
    <span>{live ? 'La base de conocimiento no respondió: ' : 'Sin conexión con los agentes: '}se muestra el catálogo de fuentes publicado con la demostración.</span></p>
}

function Source({ source, confirmed }) {
  const origin = origins[source.origin]
  return <li className={'source-card origin-' + source.origin}>
    <div className="source-head">
      <span className="origin-tag" title={origin.hint}>{origin.label}</span>
      {confirmed && <span className="in-use"><BadgeCheck size={15} />En uso</span>}
    </div>
    <h3>{source.title}</h3>
    <p className="publisher">{source.publisher}</p>
    <p className="provides">{source.provides}</p>
    {(source.locator || source.date) && <p className="locator">{[source.locator, source.date].filter(Boolean).join(' · ')}</p>}
    {source.note && <p className="source-note">{source.note}</p>}
    {source.url && <a className="source-link" href={source.url} target="_blank" rel="noreferrer noopener">
      Ver fuente<ExternalLink size={14} /></a>}
  </li>
}

export default function Sources() {
  const live = useLive()
  const server = useServerSources(live)
  const [origin, setOrigin] = useState('')
  const total = counts()
  const all = Object.values(total).reduce((a, b) => a + b, 0)
  const shown = filterBy(origin)
  return <main className="catalog sources-page">
    <div className="heading">
      <h1>Fuentes de información <span className="project-total"><b>{all}</b></span></h1>
    </div>
    <p className="sources-lead">De dónde sacan la información los agentes de GroundZero. Cada fuente indica qué dato entrega, dónde está y si es real, un supuesto o un dato simulado para la demostración.</p>
    <Status live={live} server={server} />

    <div className="origin-filter" role="group" aria-label="Filtrar por tipo de fuente">
      <button aria-pressed={!origin} onClick={() => setOrigin('')}><b>{all}</b>Todas</button>
      {Object.entries(origins).map(([key, item]) =>
        <button key={key} className={'origin-' + key} aria-pressed={origin === key} title={item.hint}
          onClick={() => setOrigin(origin === key ? '' : key)}><b>{total[key]}</b><i aria-hidden="true" />{item.label}</button>)}
    </div>

    <div className="source-agents">
      {shown.map(agent => {
        const Icon = icons[agent.id]
        return <section key={agent.id} className="source-agent" aria-labelledby={'src-' + agent.id}>
          <header>
            <span className="agent-icon"><Icon size={21} /></span>
            <div>
              <h2 id={'src-' + agent.id}>{agent.name}</h2>
              <p>{agent.summary}</p>
            </div>
            <span className="agent-count">{agent.sources.length} {agent.sources.length === 1 ? 'fuente' : 'fuentes'}</span>
          </header>
          <ul>{agent.sources.map(source => <Source key={source.title} source={source}
            confirmed={confirmedBy(server, agent.name, source)} />)}</ul>
        </section>
      })}
    </div>

    <section className="source-rules" aria-labelledby="rules-title">
      <h2 id="rules-title"><ShieldCheck size={20} />Cómo cuidamos la información</h2>
      <div>{principles.map(([title, text]) => <article key={title}><h3>{title}</h3><p>{text}</p></article>)}</div>
    </section>
  </main>
}
