import React, { useEffect, useRef, useState } from 'react'
import { external_closure as demoClosure, external_closure_controls as closureControls } from '../../02_planificacion/contracts/mock_data.json'
import { followEvaluation, followJob, request } from './demo-api'
import {
  AgentFindings, DataSourcesPanel, DocumentPanel, Evidence, HistoryPanel, KnowledgePanel, MarketPanel, ReviewPanel,
  StoragePanel, agentLabel,
} from './demo-panels'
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
const providerLabel = { mistral: 'Mistral', openrouter: 'OpenRouter' }
const sourceLabel = { live: 'en vivo', replay: 'respuesta grabada' }
const verdictLabel = {
  recomendada: 'Recomendada', admisible: 'Admisible', pendiente_evidencia: 'Falta evidencia', descartada: 'Descartada',
}
const strategyLabel = {
  anticipar_acopio: 'Anticipar acopio', esperar_desvio: 'Esperar desvío', sin_accion: 'Sin acción',
  confirmar_tramo: 'Confirmar tramo', buscar_otra_alternativa: 'Buscar otra alternativa',
}
const closureVerdict = { viable: 'Viable', limite: 'Al límite', no_viable: 'No viable' }

function AgentOrigin({ trace }) {
  if (!trace) return null
  if (trace.status !== 'ok') {
    return <p className="demo-muted">Calculado sin modelo: ningún proveedor entregó una respuesta válida.</p>
  }
  return <p className="demo-muted">
    Agente · {providerLabel[trace.provider] || trace.provider} · {trace.model} · {sourceLabel[trace.source] || trace.source}
  </p>
}

function AgentModels({ status }) {
  if (!status) return null
  const pick = tier => status.models[tier]?.find(item => status.llm_mode === 'replay' || item.configured)
  const label = item => item ? `${providerLabel[item.provider] || item.provider} · ${item.model}` : 'sin proveedor configurado'
  return <span className="demo-muted demo-models">
    Tareas simples: {label(pick('simple'))} — Tareas complejas: {label(pick('complex'))}
  </span>
}

function describeIntent(intent) {
  const parts = []
  if (intent.pisos != null) parts.push(`${intent.pisos} pisos en total`)
  if (intent.superficie_planta_m2 != null) parts.push(`planta de ${fmt(intent.superficie_planta_m2, 'm²')}`)
  if (intent.motivo) parts.push(`Motivo: ${intent.motivo}`)
  return parts.join(' · ') || 'Sin cambios de geometría.'
}

function describeReading(reading) {
  const segment = reading.segment_id ?? 'tramo no identificado'
  const named = reading.tramo_mencionado ? ` (${reading.tramo_mencionado})` : ''
  const days = reading.dia_inicio && reading.dia_fin ? `días ${reading.dia_inicio}–${reading.dia_fin}` : 'días sin fijar'
  return `${segment}${named} · ${days} · ${reading.fuente ?? 'sin fuente'}`
}

function AgentSolution({ job }) {
  if (!job) return null
  if (job.status === 'running') {
    return <p role="status" className="demo-agent">El agente compara las alternativas con las herramientas de normativa, costos y plazos…</p>
  }
  if (job.status === 'error' || !job.output) return <p className="demo-error">{job.error || 'El agente no entregó una propuesta.'}</p>
  const { output, trace } = job
  return <div className="demo-agent">
    <strong>Propuesta del agente · {output.recomendacion_id ? `recomienda ${output.recomendacion_id}` : 'ninguna alternativa es admisible'}</strong>
    <p>{output.resumen}</p>
    <details>
      <summary>Motivos por alternativa</summary>
      <ul>{output.alternativas.map(item =>
        <li key={item.id}><strong>{item.id} · {verdictLabel[item.veredicto] || item.veredicto}.</strong> {item.motivos.join(' ')}</li>
      )}</ul>
    </details>
    {output.configuraciones_exploradas?.length > 0 && <details>
      <summary>Configuraciones revisadas</summary>
      <ul>{output.configuraciones_exploradas.map(item =>
        <li key={`${item.pisos}-${item.superficie_planta_m2}`}>{item.pisos} pisos × {fmt(item.superficie_planta_m2, 'm²')} · {item.conclusion}</li>
      )}</ul>
    </details>}
    <p>Próximos pasos</p>
    <ol>{output.acciones.map(action => <li key={action}>{action}</li>)}</ol>
    {output.supuestos?.length > 0 && <details>
      <summary>Supuestos</summary>
      <ul>{output.supuestos.map(item => <li key={item}>{item}</li>)}</ul>
    </details>}
    <AgentOrigin trace={trace} />
  </div>
}

function AgentClosure({ job }) {
  if (!job) return null
  if (job.status === 'running') {
    return <p role="status" className="demo-agent">El agente evalúa esperar el desvío o anticipar el acopio…</p>
  }
  if (job.status === 'error' || !job.output) return <p className="demo-error">{job.error || 'El agente no entregó una respuesta.'}</p>
  const { output, trace } = job
  const storage = output.costo_acopio_uf != null ? ` por ${fmt(output.costo_acopio_uf, 'UF')}` : ''
  return <div className="demo-agent">
    <strong>Respuesta del agente · {strategyLabel[output.estrategia_recomendada] || output.estrategia_recomendada}{storage}</strong>
    <p>{output.resumen}</p>
    {output.opciones.length > 0 && <ul>{output.opciones.map(option =>
      <li key={`${option.estrategia}-${option.costo_acopio_uf}`}>
        <strong>{strategyLabel[option.estrategia] || option.estrategia}{option.costo_acopio_uf != null && ` ${fmt(option.costo_acopio_uf, 'UF')}`} · {closureVerdict[option.veredicto] || option.veredicto}.</strong> {option.motivo}
      </li>
    )}</ul>}
    <p>Próximos pasos</p>
    <ol>{output.acciones.map(action => <li key={action}>{action}</li>)}</ol>
    <AgentOrigin trace={trace} />
  </div>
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
    {run.result?.summary && <div className="demo-agent">
      <strong>Resumen del agente</strong>
      <p>{run.result.summary}</p>
      <AgentOrigin trace={run.result.summary_agent} />
    </div>}
    {run.error && <button type="button" className="demo-button secondary" disabled={busy} onClick={onResume}>Volver a consultar evaluación</button>}
    {run.events.length > 0 && <details open>
      <summary>Progreso de la evaluación</summary>
      <ol aria-label="Eventos de evaluación">{run.events.map(event =>
        <li key={event.id}>{describeEvent(event)}</li>
      )}</ol>
    </details>}
    {run.result && <AgentFindings result={run.result} />}
  </div>
}

function OfferTable({ alternatives, onSelect, busy, verdicts, analyzing }) {
  return <div className="demo-scroll">
    <table>
      <caption>Alternativas · costo y plazo incrementales</caption>
      <thead><tr>
        <th scope="col">Alternativa</th><th scope="col">Superficie adicional</th>
        <th scope="col">Costo</th><th scope="col">Plazo</th><th scope="col">Margen</th>
        <th scope="col">Estado</th><th scope="col">Agente</th><th scope="col">Acción</th>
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
          <td>{verdicts?.[letter] ? verdictLabel[verdicts[letter]] || verdicts[letter] : analyzing ? 'Analizando…' : '—'}</td>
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
  const [jobs, setJobs] = useState({})
  const [requestText, setRequestText] = useState('')
  const [interpretation, setInterpretation] = useState(null)
  const [proposalVersion, setProposalVersion] = useState(null)
  const [noticeText, setNoticeText] = useState('')
  const [reading, setReading] = useState(null)
  const [epoch, setEpoch] = useState(0)
  const generation = useRef(0)

  async function load(signal) {
    const [health, projects, status] = await Promise.all([
      request('/health', { signal }), request('/projects', { signal }), request('/agent/status', { signal }),
    ])
    const project = projects.find(item => item.id === 'PRJ-PROV-001')
    if (!project) throw new Error('La API no tiene cargado el caso de Providencia.')
    const path = `/projects/${project.id}`
    const versions = await request(path + '/versions', { signal })
    if (!versions[0] || !versions[1]) throw new Error('Faltan la ficha base o la solicitud del mandante.')
    setContext({ project, path, versions, health, status })
    setRequestText(previous => previous || status.examples?.solicitud || '')
    setNoticeText(previous => previous || status.examples?.aviso || '')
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
      setError(error.message === 'Failed to fetch' ? 'No se pudo conectar con la API de GroundZero.' : error.message)
    } finally {
      setBusy(false)
    }
  }

  function patchRun(key, update) {
    setRuns(previous => ({ ...previous, [key]: { ...previous[key], ...update(previous[key]) } }))
  }

  // Sigue una tarea compleja del agente sin bloquear la interfaz. Un reinicio descarta las respuestas viejas.
  function track(key, id) {
    if (!id) return
    const current = generation.current
    const keep = job => { if (generation.current === current) setJobs(previous => ({ ...previous, [key]: job })) }
    keep({ id, status: 'running' })
    followJob(id).then(keep, error => keep({
      id, status: 'error', error: error.message === 'Failed to fetch' ? 'Se perdió la conexión con la API.' : error.message,
    }))
  }

  async function watch(key, id) {
    patchRun(key, previous => ({
      id, events: previous?.id === id ? previous.events : [], result: null, error: false, connection: 'Conectando al flujo de eventos…',
    }))
    try {
      const result = await followEvaluation(id, event => patchRun(key, run => ({
        events: run.events.some(item => item.id === event.id) ? run.events : [...run.events, event],
      })), connection => patchRun(key, () => ({ connection })))
      if (key === 'proposal') {
        setAlternatives(await request(`/evaluations/${id}/alternatives`))
        track('solution', result.agent_jobs?.solution)
      }
      patchRun(key, () => ({ result }))
    } catch (error) {
      patchRun(key, () => ({ error: true, connection: 'Se interrumpió la lectura de la evaluación.' }))
      throw error
    }
  }

  async function reset() {
    await request('/demo/reset', { method: 'POST' })
    generation.current += 1
    setEpoch(value => value + 1)
    setContext(null)
    setRuns({})
    setAlternatives([])
    setNotice(null)
    setControlNotice(null)
    setJobs({})
    setInterpretation(null)
    setProposalVersion(null)
    setReading(null)
    setRequestText('')
    setNoticeText('')
    await load()
  }

  // Una ficha nueva deja obsoletas las evaluaciones mostradas: se limpian para volver a evaluar desde la base.
  async function newSheet() {
    generation.current += 1
    setRuns({})
    setAlternatives([])
    setJobs({})
    setInterpretation(null)
    setProposalVersion(null)
    await load()
  }

  async function evaluateBase() {
    const { evaluation_id: id } = await request(context.path + '/evaluations', { body: { version: base.version } })
    await watch('base', id)
  }

  async function requestChange() {
    const { evaluation_id: id, version } = await request(context.path + '/change-requests', { body: {
      changes: [{ param: 'pisos', before: base.sheet.pisos, after: proposal.sheet.pisos }],
      reason: 'Solicitud del mandante',
    } })
    setProposalVersion(version)
    await watch('proposal', id)
  }

  async function requestByText() {
    const reply = await request(context.path + '/change-requests', { body: { text: requestText.trim() } })
    setInterpretation(reply.interpretation ?? null)
    setProposalVersion(reply.version)
    await watch('proposal', reply.evaluation_id)
  }

  async function readNotice() {
    setReading(await request('/agent/interpret-notice', { body: { text: noticeText.trim() } }))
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
    const { evaluation_id: id, event, agent_job_id: jobId } = await request('/events/external', { body: {
      project_id: context.project.id, type: 'external_event', source: 'simulado', payload,
    } })
    if (control) setControlNotice(event)
    else {
      setNotice(event)
      track('closure', jobId)
    }
    if (id) await watch('closure', id)
    await refreshProject()
  }

  const [base, proposal] = context?.versions || []
  const target = context?.versions.find(item => item.version === proposalVersion) ?? proposal
  const verdicts = Object.fromEntries((jobs.solution?.output?.alternativas || []).map(item => [item.id, item.veredicto]))
  const replayMode = context?.status.llm_mode === 'replay'
  const selected = alternatives.find(choice => choice.selected)
  const selectedB = selected?.id.endsWith('-B')
  const evaluation = key => <Evaluation run={runs[key]} busy={busy} onResume={() => act(() => watch(key, runs[key].id))} />

  return <main className="demo">
    <header className="demo-header">
      <a className="demo-brand" href="/"><img src="/mark.svg" alt="" />GroundZero · Groundbreakers</a>
      {context && <div className="demo-header-info">
        <AgentModels status={context.status} />
        <span className="demo-badge">{context.health.llm_mode === 'replay' ? 'Modo replay' : 'Modo en línea'}</span>
      </div>}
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
        <section className="demo-panel" aria-labelledby="demo-file" key={`file-${epoch}`}>
          <h2 id="demo-file">Expediente del proyecto</h2>
          <DocumentPanel path={context.path} busy={busy} act={act} onSheet={newSheet} onEvaluation={watch} />
          {evaluation('document')}
        </section>
        <section className="demo-panel" aria-labelledby="demo-history" key={`history-${epoch}`}>
          <h2 id="demo-history">Proyectos antiguos (Match)</h2>
          <HistoryPanel path={context.path} busy={busy} act={act} />
        </section>
        <section className="demo-panel" aria-labelledby="demo-proposal">
          <h2 id="demo-proposal">Solicitud del mandante</h2>
          <p>{base.sheet.pisos} → {target.sheet.pisos} pisos · {fmt(base.sheet.superficie_planta_m2, 'm²')} → {fmt(target.sheet.superficie_planta_m2, 'm²')} de planta · {fmt(base.sheet.altura_m, 'm')} → {fmt(target.sheet.altura_m, 'm')} · {target.version_id} · {target.sheet.data_origin}</p>
          {!runs.proposal && <>
            <label className="demo-label" htmlFor="demo-request">Solicitud en texto</label>
            <textarea id="demo-request" className="demo-text" rows={2} maxLength={1000} value={requestText}
              disabled={busy} onChange={event => setRequestText(event.target.value)} />
            {replayMode && <p className="demo-muted">En modo replay solo el texto de ejemplo tiene respuesta grabada del modelo.</p>}
            <div className="demo-actions">
              <button className="demo-button" type="button" disabled={busy || !runs.base?.result || !requestText.trim()}
                onClick={() => act(requestByText)}>Interpretar y evaluar</button>
              <button className="demo-button secondary" type="button" disabled={busy || !runs.base?.result}
                onClick={() => act(requestChange)}>Evaluar sin agente ({base.sheet.pisos} → {proposal.sheet.pisos} pisos)</button>
            </div>
          </>}
          {interpretation && <div className="demo-agent">
            <strong>Lectura de la solicitud</strong>
            <p>{describeIntent(interpretation)}</p>
            <AgentOrigin trace={interpretation.agent} />
          </div>}
          {evaluation('proposal')}
          {runs.proposal?.result && (alternatives.length ?
            <OfferTable alternatives={alternatives} busy={busy} onSelect={id => act(() => select(id))}
              verdicts={verdicts} analyzing={jobs.solution?.status === 'running'} /> :
            <p>No hay alternativas disponibles.</p>)}
          <AgentSolution job={jobs.solution} />
          {selected && <p role="status" className="demo-review">
            Alternativa {selected.id.split('-').at(-1)} · {statusLabel[runs.proposal.result.status] || runs.proposal.result.status}
          </p>}
          {selected && <>
            <h3>Acopio en vivo</h3>
            <StoragePanel path={context.path} alternative={selected.id.split('-').at(-1)} />
            <ReviewPanel key={selected.id} evaluationId={runs.proposal.id} alternativeId={selected.id} busy={busy} act={act}
              onDone={refreshProject} />
          </>}
        </section>
        <section className="demo-panel" aria-labelledby="demo-road">
          <h2 id="demo-road">Cierre vial simulado</h2>
          {!selectedB && <p className="demo-muted">Elige la alternativa B para evaluar el efecto del aviso sobre su margen.</p>}
          {!notice && <>
            <label className="demo-label" htmlFor="demo-notice">Aviso en texto</label>
            <textarea id="demo-notice" className="demo-text" rows={2} maxLength={2000} value={noticeText}
              disabled={busy} onChange={event => { setNoticeText(event.target.value); setReading(null) }} />
          </>}
          <div className="demo-actions">
            {!notice && <button className="demo-button" type="button" disabled={busy || !selectedB || !noticeText.trim()}
              onClick={() => act(readNotice)}>Leer aviso con el agente</button>}
            {!notice && reading?.closure && <button className="demo-button" type="button" disabled={busy || !selectedB}
              onClick={() => act(() => sendClosure(reading.closure))}>Evaluar aviso leído</button>}
            <button className="demo-button secondary" type="button" disabled={busy || !selectedB || !!notice}
              onClick={() => act(() => sendClosure(demoClosure))}>Usar aviso del contrato</button>
            {notice && <button className="demo-button secondary" type="button" disabled={busy || !!controlNotice}
              onClick={() => act(() => sendClosure(closureControls[0], true))}>Probar aviso sin cruce</button>}
          </div>
          {reading && <div className="demo-agent">
            <strong>Lectura del aviso</strong>
            <p>{describeReading(reading)}</p>
            {!reading.closure && <p>El agente no fijó los días del cierre. Corrige el texto o usa el aviso del contrato.</p>}
            {reading.observacion && <p className="demo-muted">{reading.observacion}</p>}
            <AgentOrigin trace={reading.agent} />
          </div>}
          <ClosureImpact notice={notice} baselineMargin={selected?.offer_metrics.margen_ratio}
            minimumMargin={runs.proposal?.result?.impact_plan?.changeset.offer_constraints.margen_min_ratio} />
          <AgentClosure job={jobs.closure} />
          {evaluation('closure')}
          <ClosureImpact notice={controlNotice} />
        </section>
        <section className="demo-panel" aria-labelledby="demo-market" key={`market-${epoch}`}>
          <h2 id="demo-market">Mercado del entorno</h2>
          <MarketPanel busy={busy} act={act} />
        </section>
        <section className="demo-panel" aria-labelledby="demo-knowledge" key={`knowledge-${epoch}`}>
          <h2 id="demo-knowledge">Consulta a la base de conocimiento</h2>
          <KnowledgePanel busy={busy} act={act} />
        </section>
        <section className="demo-panel" aria-labelledby="demo-sources" key={`sources-${epoch}`}>
          <h2 id="demo-sources">Fuentes de datos de los agentes</h2>
          <DataSourcesPanel busy={busy} act={act} />
        </section>
      </>}
    </div>
  </main>
}
