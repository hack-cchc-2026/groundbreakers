import React, { useEffect, useState } from 'react'
import { external_closure as demoClosure, external_closure_controls as closureControls } from '../../planning/contracts/mock_data.json'
import { followEvaluation, request } from './demo-api'
import './demo.css'

const number = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 2, useGrouping: 'always' })
const percent = new Intl.NumberFormat('es-CL', { style: 'percent', minimumFractionDigits: 2 })
const fmt = (value, unit) => value == null ? 'Sin dato' : `${number.format(value)} ${unit}`
const statusLabel = {
  incumple: 'Incumple',
  pendiente: 'Requiere validación',
  pendiente_validacion: 'Pendiente de revisión',
  info_insuficiente: 'Información insuficiente',
}
const fieldLabel = {
  pisos: 'Pisos', altura_m: 'Altura', superficie_planta_m2: 'Superficie por planta',
  superficie_total_m2: 'Superficie total', 'location.zona_prc': 'Zona del ejercicio',
}
const agentLabel = { match: 'Match', regulatory: 'Normativa', cost_schedule: 'Costos y plazos' }

function Evidence({ items = [] }) {
  if (!items.length) return null
  return <ul className="demo-evidence">{items.map(({ ref, locator, data_origin, date }, index) =>
    <li key={`${ref}-${locator}-${index}`}>
      {ref}{locator && ` · ${locator}`}{date && ` · ${date}`}{data_origin && ` · ${data_origin}`}
    </li>
  )}</ul>
}

function ProjectSheet({ version }) {
  const { sheet } = version
  const values = {
    pisos: fmt(sheet.pisos, 'pisos'),
    altura_m: fmt(sheet.altura_m, 'm'),
    superficie_planta_m2: fmt(sheet.superficie_planta_m2, 'm²'),
    superficie_total_m2: fmt(sheet.superficie_total_m2, 'm²'),
    'location.zona_prc': sheet.location.zona_prc ?? 'Sin dato',
  }
  return <>
    <p className="demo-muted">{version.version_id} · {sheet.typology} · {sheet.data_origin}</p>
    <dl className="demo-metrics">{Object.entries(values).map(([key, value]) =>
      <div key={key}>
        <dt>{fieldLabel[key]}</dt>
        <dd>{value}</dd>
        <dd><Evidence items={sheet.field_evidence?.[key]} /></dd>
      </div>
    )}</dl>
  </>
}

function describeEvent({ type, data }) {
  const agent = agentLabel[data.agent] || data.agent
  switch (type) {
    case 'evaluation_started': return `Evaluación iniciada · versión ${data.version}`
    case 'impact_plan': return `Impacto detectado en ${data.affected.map(item => fieldLabel[item.node] || item.node).join(' y ').toLowerCase()}.`
    case 'agent_skipped': return `${agent} omitido · ${data.reason}`
    case 'agent_started': return `${agent} en ejecución · ${data.reason || ''}`
    case 'agent_finished': return `${agent} finalizado · ${data.findings_count} hallazgo(s)`
    case 'agent_failed': return `${agent} encontró un error de ejecución.`
    case 'consolidated': return data.status_reason
    case 'alternatives_ready': return `${data.count} alternativas disponibles`
    case 'evaluation_finished': return 'Evaluación finalizada'
    case 'error': return 'El proveedor de explicaciones no respondió. La evaluación sigue con los datos de la demo.'
    default: return type
  }
}

function Evaluation({ run, onResume, busy }) {
  if (!run) return null
  return <div className="demo-evaluation">
    <p role="status">{run.result ? statusLabel[run.result.status] || run.result.status : run.connection}</p>
    {run.error && <button type="button" className="demo-button secondary" disabled={busy} onClick={onResume}>Volver a consultar evaluación</button>}
    {run.events.length > 0 && <details open>
      <summary>Progreso de la evaluación</summary>
      <ol aria-label="Eventos de evaluación">{run.events.map(event =>
        <li key={event.id}>{describeEvent(event)}</li>
      )}</ol>
    </details>}
    {run.result?.matches.length > 0 && <p>Comparables: {run.result.matches.map(match => match.name).join(' · ')}</p>}
    {run.result?.findings.map(finding => <article key={finding.id} className="demo-finding">
      <strong>{finding.title}</strong> <span className="demo-muted">· {finding.data_origin}</span>
      <p>{finding.detail}</p>
      <Evidence items={finding.evidence} />
    </article>)}
  </div>
}

function OfferTable({ alternatives, onSelect, busy }) {
  return <div className="demo-scroll">
    <table>
      <caption>Alternativas · costo y plazo incrementales</caption>
      <thead><tr>
        <th scope="col">Alternativa</th><th scope="col">Superficie adicional</th>
        <th scope="col">Costo</th><th scope="col">Plazo</th><th scope="col">Margen</th>
        <th scope="col">Estado</th><th scope="col">Acción</th>
      </tr></thead>
      <tbody>{alternatives.map(choice => {
        const offer = choice.offer_metrics
        const letter = choice.id.split('-').at(-1)
        return <tr key={choice.id} className={choice.selected ? 'demo-selected' : undefined}>
          <th scope="row">
            {letter} · {choice.title}
            <div className="demo-muted">{choice.risks.join(' · ')}</div>
            <details><summary>Fuentes del escenario</summary><Evidence items={offer.evidence} /></details>
          </th>
          <td>{fmt(offer.area_extra_m2, 'm²')}</td><td>{fmt(offer.costo_extra_uf, 'UF')}</td>
          <td>{fmt(offer.plazo_extra_dias, 'días')}</td><td>{percent.format(offer.margen_ratio)}</td>
          <td>{choice.selected ? statusLabel.pendiente_validacion : statusLabel[offer.status]}<div className="demo-muted">{offer.data_origin}</div></td>
          <td>{!choice.selected && offer.status !== 'incumple' &&
            <button type="button" className="demo-button" disabled={busy} onClick={() => onSelect(choice.id)}>Elegir {letter}</button>}
          </td>
        </tr>
      })}</tbody>
    </table>
  </div>
}

function ClosureImpact({ notice, baselineMargin, minimumMargin }) {
  if (!notice) return null
  const { impact, evidence, start_day, end_day } = notice.payload
  return <div className="demo-closure">
    <p><strong>Días {start_day}–{end_day} · {notice.source}</strong> · {impact.reason}</p>
    <Evidence items={[evidence]} />
    {impact.options.length > 0 && <>
      <p>Margen de B antes del cierre <strong>{percent.format(baselineMargin)}</strong> · Mínimo de la oferta <strong>{percent.format(minimumMargin)}</strong></p>
      <div className="demo-scroll"><table>
        <caption>Impacto del cierre sobre la alternativa B</caption>
        <thead><tr>
          <th scope="col">Respuesta</th><th scope="col">Costo total extra</th><th scope="col">Plazo extra</th>
          <th scope="col">Margen</th><th scope="col">Holgura</th><th scope="col">Oferta</th>
        </tr></thead>
        <tbody>{impact.options.map(option =>
          <tr key={option.acopio_uf ?? option.action}>
            <th scope="row">{option.action === 'esperar' ? 'Esperar' : `Acopiar por ${fmt(option.acopio_uf, 'UF')}`}</th>
            <td>{fmt(option.costo_extra_uf, 'UF')}</td><td>{fmt(option.plazo_extra_dias, 'días')}</td>
            <td>{percent.format(option.margen_ratio)}</td><td>{fmt(option.holgura_uf, 'UF')}</td>
            <td>{option.incumple ? 'Incumple' : option.holgura_uf === 0 ? 'Cumple al límite' : 'Dentro de los límites'}</td>
          </tr>
        )}</tbody>
      </table></div>
    </>}
  </div>
}

export default function Demo() {
  const [context, setContext] = useState(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [runs, setRuns] = useState({})
  const [alternatives, setAlternatives] = useState([])
  const [notice, setNotice] = useState(null)
  const [controlNotice, setControlNotice] = useState(null)

  async function load(signal) {
    const [health, projects] = await Promise.all([request('/health', { signal }), request('/projects', { signal })])
    const project = projects.find(item => item.id === 'PRJ-PROV-001')
    if (!project) throw new Error('La API no tiene cargado el caso de Providencia.')
    const path = `/projects/${project.id}`
    const versions = await request(path + '/versions', { signal })
    if (!versions[0] || !versions[1]) throw new Error('Faltan la ficha base o la solicitud del mandante.')
    setContext({ project, path, versions, health })
  }

  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal)
      .catch(error => { if (!controller.signal.aborted) setError(error.message) })
      .finally(() => { if (!controller.signal.aborted) setBusy(false) })
    return () => controller.abort()
  }, [])

  async function act(action) {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (error) {
      setError(error.message === 'Failed to fetch' ? 'No se pudo conectar con la API de Dominó.' : error.message)
    } finally {
      setBusy(false)
    }
  }

  function patchRun(key, update) {
    setRuns(previous => ({ ...previous, [key]: { ...previous[key], ...update(previous[key]) } }))
  }

  async function watch(key, id) {
    patchRun(key, previous => ({
      id, events: previous?.id === id ? previous.events : [], result: null, error: false, connection: 'Conectando al flujo de eventos…',
    }))
    try {
      const result = await followEvaluation(id, event => patchRun(key, run => ({
        events: run.events.some(item => item.id === event.id) ? run.events : [...run.events, event],
      })), connection => patchRun(key, () => ({ connection })))
      if (key === 'proposal') setAlternatives(await request(`/evaluations/${id}/alternatives`))
      patchRun(key, () => ({ result }))
    } catch (error) {
      patchRun(key, () => ({ error: true, connection: 'Se interrumpió la lectura de la evaluación.' }))
      throw error
    }
  }

  async function reset() {
    await request('/demo/reset', { method: 'POST' })
    setContext(null)
    setRuns({})
    setAlternatives([])
    setNotice(null)
    setControlNotice(null)
    await load()
  }

  async function evaluateBase() {
    const { evaluation_id: id } = await request(context.path + '/evaluations', { body: { version: base.version } })
    await watch('base', id)
  }

  async function requestChange() {
    const { evaluation_id: id } = await request(context.path + '/change-requests', { body: {
      changes: [{ param: 'pisos', before: base.sheet.pisos, after: proposal.sheet.pisos }],
      reason: 'Solicitud del mandante',
    } })
    await watch('proposal', id)
  }

  async function select(id) {
    const result = await request(`/alternatives/${id}/select`, { body: { reviewer: 'Oficina técnica' } })
    patchRun('proposal', () => ({ result }))
    setAlternatives(previous => previous.map(choice => ({ ...choice, selected: choice.id === id })))
    await refreshProject()
  }

  async function refreshProject() {
    const project = await request(context.path)
    setContext(previous => ({ ...previous, project }))
  }

  async function sendClosure(payload, control = false) {
    const { evaluation_id: id, event } = await request('/events/external', { body: {
      project_id: context.project.id, type: 'external_event', source: 'simulado', payload,
    } })
    if (control) setControlNotice(event)
    else setNotice(event)
    if (id) await watch('closure', id)
    await refreshProject()
  }

  const [base, proposal] = context?.versions || []
  const selected = alternatives.find(choice => choice.selected)
  const selectedB = selected?.id.endsWith('-B')
  const evaluation = key => <Evaluation run={runs[key]} busy={busy} onResume={() => act(() => watch(key, runs[key].id))} />

  return <main className="demo">
    <header className="demo-header">
      <a className="demo-brand" href="/"><img src="/mark.svg" alt="" />Dominó · Groundbreakers</a>
      {context && <span className="demo-badge">{context.health.llm_mode === 'replay' ? 'Modo replay' : 'Modo en línea'}</span>}
    </header>
    <div className="demo-content">
      <div className="demo-title">
        <div>
          <h1>{context?.project.name ?? 'Demo Providencia'}</h1>
          <p className="demo-muted">Ejercicio con datos sintéticos y simulados, sujeto a validación humana.</p>
        </div>
        {context && <div className="demo-actions">
          <span className="demo-approved">Versión aprobada <strong>{context.project.approved_version_id}</strong></span>
          <button className="demo-button secondary" type="button" disabled={busy} onClick={() => act(reset)}>Reiniciar demo</button>
        </div>}
      </div>
      {error && <p role="alert" className="demo-error">{error}</p>}
      {!context && busy && <p role="status">Cargando proyecto…</p>}
      {!context && !busy && <button className="demo-button" type="button" onClick={() => act(() => load())}>Reintentar conexión</button>}
      {context && <>
        <section className="demo-panel" aria-labelledby="demo-base">
          <h2 id="demo-base">Ficha base</h2>
          <ProjectSheet version={base} />
          {!runs.base && <button className="demo-button" type="button" disabled={busy} onClick={() => act(evaluateBase)}>Evaluar ficha base</button>}
          {evaluation('base')}
        </section>
        <section className="demo-panel" aria-labelledby="demo-proposal">
          <h2 id="demo-proposal">Solicitud del mandante</h2>
          <p>{base.sheet.pisos} → {proposal.sheet.pisos} pisos · {fmt(base.sheet.altura_m, 'm')} → {fmt(proposal.sheet.altura_m, 'm')} · {proposal.version_id} · {proposal.sheet.data_origin}</p>
          {!runs.proposal && <button className="demo-button" type="button" disabled={busy || !runs.base?.result} onClick={() => act(requestChange)}>Evaluar aumento de pisos</button>}
          {evaluation('proposal')}
          {runs.proposal?.result && (alternatives.length ?
            <OfferTable alternatives={alternatives} busy={busy} onSelect={id => act(() => select(id))} /> :
            <p>No hay alternativas disponibles.</p>)}
          {selected && <p role="status" className="demo-review">
            Alternativa {selected.id.split('-').at(-1)} · {statusLabel[runs.proposal.result.status]}
          </p>}
        </section>
        <section className="demo-panel" aria-labelledby="demo-road">
          <h2 id="demo-road">Cierre vial simulado</h2>
          {!selectedB && <p className="demo-muted">Elige la alternativa B para evaluar el efecto del aviso sobre su margen.</p>}
          <div className="demo-actions">
            <button className="demo-button" type="button" disabled={busy || !selectedB || !!notice}
              onClick={() => act(() => sendClosure(demoClosure))}>Simular cierre vial</button>
            {notice && <button className="demo-button secondary" type="button" disabled={busy || !!controlNotice}
              onClick={() => act(() => sendClosure(closureControls[0], true))}>Probar aviso sin cruce</button>}
          </div>
          <ClosureImpact notice={notice} baselineMargin={selected?.offer_metrics.margen_ratio}
            minimumMargin={runs.proposal?.result?.impact_plan?.changeset.offer_constraints.margen_min_ratio} />
          {evaluation('closure')}
          <ClosureImpact notice={controlNotice} />
        </section>
      </>}
    </div>
  </main>
}
