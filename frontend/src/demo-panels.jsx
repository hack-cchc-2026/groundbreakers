import React, { useEffect, useState } from 'react'
import { followJob, request, uploadFile } from './demo-api'
import { groupHistory } from './historyFiles.js'

const number = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 2, useGrouping: 'always' })
const percent = new Intl.NumberFormat('es-CL', { style: 'percent', maximumFractionDigits: 1 })
const margin = new Intl.NumberFormat('es-CL', { style: 'percent', minimumFractionDigits: 2 })
const fmt = (value, unit) => value == null ? 'Sin dato' : `${number.format(value)}${unit ? ` ${unit}` : ''}`
const providerLabel = { mistral: 'Mistral', openrouter: 'OpenRouter' }
const sourceLabel = { live: 'en vivo', replay: 'respuesta grabada' }
const originLabel = { real: 'real', sintetico: 'sintético', simulado: 'simulado', historico: 'histórico',
  pendiente_validacion_mentor: 'supuesto por validar' }
const failed = error => error.message === 'Failed to fetch' ? 'No se pudo conectar con la API de GroundZero.' : error.message

export const agentLabel = {
  regulatory: 'Normativa', match: 'Match', engineering: 'Ingeniería', cost_schedule: 'Plazos', architecture: 'Arquitectura',
}
const agentOrder = ['regulatory', 'match', 'engineering', 'cost_schedule', 'architecture']
const severityLabel = { info: 'Informativo', low: 'Baja', medium: 'Media', high: 'Alta', critical: 'Crítica' }

export function Evidence({ items = [] }) {
  if (!items.length) return null
  return <ul className="demo-evidence">{items.map(({ ref, locator, data_origin, date }, index) =>
    <li key={`${ref}-${locator}-${index}`}>
      {ref}{locator && ` · ${locator}`}{date && ` · ${date}`}{data_origin && ` · ${originLabel[data_origin] || data_origin}`}
    </li>
  )}</ul>
}

function Origin({ trace }) {
  if (!trace) return null
  if (trace.status !== 'ok') return <p className="demo-muted">Respuesta armada sin modelo con los datos de la base.</p>
  return <p className="demo-muted">
    Agente · {providerLabel[trace.provider] || trace.provider} · {trace.model} · {sourceLabel[trace.source] || trace.source}
  </p>
}

function Tag({ value }) {
  return <span className={`demo-tag demo-tag-${value}`}>{originLabel[value] || value}</span>
}

// Hallazgos de la evaluación agrupados por agente, con los comparables de Match.
export function AgentFindings({ result }) {
  const groups = agentOrder
    .map(agent => [agent, result.findings.filter(item => item.agent === agent)])
    .filter(([agent, items]) => items.length || (agent === 'match' && result.matches.length))
  const history = result.match_history
  return <div className="demo-agents">{groups.map(([agent, items]) =>
    <section key={agent} className="demo-agent-group" aria-label={agentLabel[agent]}>
      <h3>{agentLabel[agent] || agent} <span className="demo-muted">· {items.length} hallazgo(s)</span></h3>
      {agent === 'match' && history && <p className="demo-muted">
        {history.sanitary_adjustment_count} de {history.eligible_count} proyectos antiguos comparables con ajuste sanitario
        {history.mean_adjustment_uf != null && ` · promedio ${fmt(Math.round(history.mean_adjustment_uf), 'UF')}`}
        {history.unknown_adjustment_count > 0 && ` · ${history.unknown_adjustment_count} sin dato de ajuste`}
      </p>}
      {agent === 'match' && result.matches.length > 0 && <div className="demo-scroll"><table>
        <caption>Proyectos antiguos más parecidos</caption>
        <thead><tr><th scope="col">Proyecto</th><th scope="col">Similitud</th><th scope="col">Confianza</th>
          <th scope="col">Diferencias</th><th scope="col">Riesgos registrados</th></tr></thead>
        <tbody>{result.matches.map(match => <tr key={match.historical_project_id}>
          <th scope="row">{match.name}<div className="demo-muted">{match.historical_project_id} · <Tag value={match.data_origin} /></div></th>
          <td>{percent.format(match.score)}</td><td>{percent.format(match.confidence)}</td>
          <td>{match.differences.join(' · ') || '—'}</td><td>{match.recurring_risks.join(' · ') || '—'}</td>
        </tr>)}</tbody>
      </table></div>}
      {items.map(finding => <article key={finding.id} className={`demo-finding demo-sev-${finding.severity}`}>
        <strong>{finding.title}</strong> <span className="demo-muted">· {severityLabel[finding.severity]} · <Tag value={finding.data_origin} /></span>
        <p>{finding.detail}</p>
        {finding.needs?.length > 0 && <p className="demo-muted">Falta: {finding.needs.join(' · ')}</p>}
        <Evidence items={finding.evidence} />
      </article>)}
    </section>
  )}</div>
}

const fileState = {
  esperando: 'En espera', leyendo: 'Leyendo…', leido: 'Leído', sin_datos: 'Sin datos reconocibles',
  sin_lectura: 'No se pudo leer', repetido: 'Repetido', error: 'Error',
}
const show = value => Array.isArray(value) ? value.join(', ') : typeof value === 'number' ? number.format(value) : String(value)

function FileReport({ item }) {
  const fields = Object.entries(item.campos || {})
  return <li className={`demo-file demo-file-${item.estado}`}>
    <div className="demo-file-head">
      <strong>{item.archivo}</strong>
      <span className="demo-tag">{fileState[item.estado] || item.estado}</span>
      {item.estado === 'leido' && <span className="demo-muted">{fields.length} dato(s){item.partidas ? ` · ${item.partidas} partida(s)` : ''}</span>}
    </div>
    {item.detalle && <p className="demo-muted">{item.detalle}</p>}
    {fields.length > 0 && <details>
      <summary>Datos extraídos</summary>
      <ul className="demo-evidence">{fields.map(([field, { valor, fuente }]) =>
        <li key={field}><strong>{field}</strong>: {show(valor)} · {fuente.ubicacion}</li>)}</ul>
    </details>}
    {item.conflictos?.length > 0 && <ul className="demo-conflicts">{item.conflictos.map(conflict =>
      <li key={conflict.campo}>
        {conflict.campo}: este archivo dice {show(conflict.valor_descartado)} ({conflict.ubicacion}); se mantiene {show(conflict.valor_usado)} de {conflict.archivo_usado}.
      </li>)}</ul>}
  </li>
}

// Expediente: varios archivos que el agente lee uno por uno y luego une en una sola ficha versionada.
export function DocumentPanel({ path, busy, act, onSheet, onEvaluation }) {
  const [files, setFiles] = useState([])
  const [origin, setOrigin] = useState('sintetico')
  const [revision, setRevision] = useState('rev_A')
  const [queue, setQueue] = useState([])
  const [result, setResult] = useState(null)
  const [documents, setDocuments] = useState([])
  const [inputKey, setInputKey] = useState(0)

  const refresh = () => request(path + '/documents').then(setDocuments)
  useEffect(() => {
    refresh().catch(() => setDocuments([]))
    request(path + '/documents/staged').then(setQueue).catch(() => setQueue([]))
  }, [path])

  // Un archivo a la vez: cada respuesta aparece apenas el agente termina de leerlo.
  async function readAll() {
    setResult(null)
    const pending = files.map((file, index) => ({ key: `${Date.now()}-${index}`, archivo: file.name, estado: 'esperando' }))
    setQueue(previous => [...previous.filter(item => item.estado === 'leido'), ...pending])
    for (const [index, file] of files.entries()) {
      const key = pending[index].key
      const patch = update => setQueue(previous => previous.map(item => item.key === key ? { ...item, ...update } : item))
      patch({ estado: 'leyendo' })
      try {
        patch(await uploadFile(path + '/documents/extract', file, { revision, data_origin: origin }))
      } catch (problem) {
        patch({ estado: 'error', detalle: failed(problem) })
      }
    }
    setFiles([])
    setInputKey(value => value + 1)
  }

  async function commit() {
    const reply = await request(path + '/documents/commit', { method: 'POST' })
    setResult(reply)
    setQueue([])
    await onSheet()
  }

  async function discard() {
    await request(path + '/documents/staged/clear', { method: 'POST' })
    setQueue([])
  }

  async function toggle(document) {
    const reply = await request(`${path}/documents/${document.id}`, { method: 'PUT', body: { present: !document.present } })
    await refresh()
    await onEvaluation('document', reply.evaluation_id)
  }

  const ready = queue.filter(item => item.estado === 'leido')
  const reading = queue.some(item => ['esperando', 'leyendo'].includes(item.estado))
  return <>
    <p className="demo-muted">Sube todos los archivos del expediente (ficha, levantamiento, presupuesto, EETT…). El agente los lee
      uno por uno; si dos archivos traen el mismo dato con valores distintos, gana el primero y te avisa.</p>
    <div className="demo-form">
      <input key={inputKey} type="file" accept=".xlsx,.pdf" multiple disabled={busy || reading}
        onChange={event => setFiles([...event.target.files])} />
      <label>Revisión <input className="demo-input" value={revision} pattern="[\w.\-]{1,64}" disabled={busy || reading}
        onChange={event => setRevision(event.target.value)} /></label>
      <label>Origen <select className="demo-input" value={origin} disabled={busy || reading || ready.length > 0}
        onChange={event => setOrigin(event.target.value)}>
        <option value="sintetico">Sintético</option><option value="simulado">Simulado</option><option value="real">Real</option>
      </select></label>
      <button className="demo-button" type="button" disabled={busy || reading || !files.length} onClick={() => act(readAll)}>
        {files.length > 1 ? `Leer ${files.length} archivos` : 'Leer archivo'}
      </button>
    </div>
    {queue.length > 0 && <>
      <ol className="demo-files">{queue.map(item => <FileReport key={item.key || item.id} item={item} />)}</ol>
      <div className="demo-actions">
        <button className="demo-button" type="button" disabled={busy || reading || !ready.length} onClick={() => act(commit)}>
          Crear ficha con {ready.length} archivo(s)
        </button>
        <button className="demo-button secondary" type="button" disabled={busy || reading} onClick={() => act(discard)}>Descartar</button>
      </div>
    </>}
    {result && <div className="demo-agent">
      <strong>Ficha cargada · {result.archivos.length} archivo(s) · {revision}</strong>
      <p className="demo-muted">Nueva versión {result.version_id}. Evalúa la ficha base para correr los agentes sobre ella.</p>
      {result.conflictos.length > 0 && <p>{result.conflictos.length} dato(s) con valores distintos entre archivos; se usó el del primer archivo.</p>}
      <p>{result.campos_faltantes?.length
        ? `Campos sin dato: ${result.campos_faltantes.join(', ')}. Los agentes los informan como faltantes.`
        : 'La ficha trae todos los campos.'}</p>
    </div>}
    {documents.length > 0 && <ul className="demo-documents">{documents.map(document =>
      <li key={document.id}>
        <span>{document.label} · {document.present ? 'en el expediente' : 'retirado'}</span>
        <button className="demo-button secondary" type="button" disabled={busy} onClick={() => act(() => toggle(document))}>
          {document.present ? 'Retirar y reevaluar' : 'Reponer y reevaluar'}
        </button>
      </li>
    )}</ul>}
  </>
}

// Proyectos antiguos que usa Match: los de la demo y los subidos (guardados en Neon).
export function HistoryPanel({ path, busy, act }) {
  const [history, setHistory] = useState(null)
  const [files, setFiles] = useState([])
  const [saved, setSaved] = useState([])
  const [error, setError] = useState('')
  const [inputKey, setInputKey] = useState(0)

  const refresh = () => request(path + '/history').then(setHistory, problem => setError(failed(problem)))
  useEffect(() => { refresh() }, [path])

  const groups = groupHistory(files)
  async function upload() {
    setSaved(groups.map(file => ({ archivo: file.name, estado: 'esperando' })))
    for (const [index, file] of groups.entries()) {
      const patch = update => setSaved(previous => previous.map((item, position) => position === index ? { ...item, ...update } : item))
      patch({ estado: 'leyendo' })
      try {
        const form = new FormData()
        for (const part of file.files) form.append('files', part)
        const reply = await request(path + '/history/import', { form })
        patch({ estado: 'leido', reply })
      } catch (problem) {
        patch({ estado: 'error', detalle: failed(problem) })
      }
      await refresh()
    }
    setFiles([])
    setInputKey(value => value + 1)
  }

  async function remove(id) {
    await request(`${path}/history/${id}/remove`, { method: 'POST' })
    await refresh()
  }

  const rows = history ? [...history.subidos.map(item => ({ ...item, uploaded: true })), ...history.demo] : []
  return <>
    <p className="demo-muted">Match solo se activa si hay proyectos antiguos. Sube un expediente de una obra terminada para sumarlo
      al historial. Los PDF con el mismo código histórico se agrupan en una obra. Las fichas sin código se toman por separado.</p>
    {error && <p className="demo-error">{error}</p>}
    <div className="demo-form">
      <input key={inputKey} type="file" accept=".xlsx,.pdf" multiple disabled={busy}
        onChange={event => setFiles([...event.target.files])} />
      <button className="demo-button" type="button" disabled={busy || !files.length} onClick={() => act(upload)}>
        {groups.length > 1 ? `Subir ${groups.length} proyectos antiguos` : 'Subir proyecto antiguo'}
      </button>
    </div>
    {saved.length > 0 && <ol className="demo-files">{saved.map((item, index) =>
      <li key={`${item.archivo}-${index}`} className={`demo-file demo-file-${item.estado}`}>
        <div className="demo-file-head">
          <strong>{item.archivo}</strong><span className="demo-tag">{fileState[item.estado] || item.estado}</span>
        </div>
        {item.reply && <p className="demo-muted">
          {item.reply.historico.nombre || item.reply.historico.id} quedó guardado en {item.reply.guardado_en === 'neon' ? 'Neon' : 'la copia local'}.
          {item.reply.campos_faltantes.length > 0 && ` Sin dato: ${item.reply.campos_faltantes.join(', ')}.`}
        </p>}
        {item.detalle && <p className="demo-muted">{item.detalle}</p>}
      </li>)}</ol>}
    {history && <div className="demo-scroll"><table>
      <caption>{history.total} proyectos antiguos · subidos leídos de {history.subidos_guardados_en === 'neon' ? 'Neon' : 'la copia local'}</caption>
      <thead><tr><th scope="col">Proyecto</th><th scope="col">Comuna</th><th scope="col">Tipología</th><th scope="col">Pisos</th>
        <th scope="col">Superficie</th><th scope="col">Plazo</th><th scope="col">Ajuste sanitario</th><th scope="col">Origen</th>
        <th scope="col"><span className="demo-sr">Acción</span></th></tr></thead>
      <tbody>{rows.map(item => <tr key={item.id}>
        <th scope="row">{item.nombre || `Proyecto ${item.id}`}<div className="demo-muted">{item.id}</div></th>
        <td>{item.comuna ?? 'Sin dato'}</td><td>{item.tipologia ?? 'Sin dato'}</td><td>{fmt(item.pisos)}</td>
        <td>{fmt(item.superficie_total_m2, 'm²')}</td><td>{fmt(item.plazo_dias, 'días')}</td>
        <td>{fmt(item.ajuste_sanitario_uf, 'UF')}</td><td><Tag value={item.data_origin} /></td>
        <td>{item.uploaded && <button className="demo-button secondary" type="button" disabled={busy}
          onClick={() => act(() => remove(item.id))}>Quitar</button>}</td>
      </tr>)}</tbody>
    </table></div>}
  </>
}

// Agentes que no consultan la base de conocimiento: trabajan con lo que sube la oficina técnica.
const projectSources = {
  Match: 'Proyectos antiguos de la demo y los subidos (guardados en Neon). Sin historial no se activa.',
  'Ingeniería': 'Etapas del expediente subido: arquitectura, estructura, especialidades, EETT y presupuesto.',
  Plazos: 'Plazo de la ficha subida (plazo_dias) y plazos de los proyectos antiguos comparables.',
}

// Qué datos reales usa cada agente y de dónde salen.
export function DataSourcesPanel({ busy, act }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const refresh = () => request('/agents/data-sources').then(setData, problem => setError(failed(problem)))
  useEffect(() => { refresh() }, [])

  async function reload() {
    await request('/agents/data-sources/reload', { method: 'POST' })
    await refresh()
  }

  if (error) return <p className="demo-error">{error}</p>
  if (!data) return <p role="status">Consultando fuentes…</p>
  const kb = data.base_de_conocimiento
  const rule = data.normativa.norma_real
  return <>
    <p className="demo-muted">
      Base de conocimiento: {kb.disponible ? `${kb.origen === 'neon' ? 'Neon' : 'copia local'} · consultada ${kb.consultado?.slice(0, 16).replace('T', ' ')} · ${kb.comunas.join(', ')}` : 'sin conexión; los agentes usan el caso simulado'}
      {' '}<button className="demo-link" type="button" disabled={busy} onClick={() => act(reload)}>Volver a leer</button>
    </p>
    <ul className="demo-sources">{data.agentes.map(item => <li key={item.agente}>
      <strong>{item.agente}</strong> {projectSources[item.agente] && !item.datos_reales.length
        ? <span className="demo-tag">proyecto subido</span> : <Tag value={item.estado} />}
      {item.datos_reales.length > 0 ? <ul>{item.datos_reales.map(source => <li key={source.dato}>
        {source.dato} · {source.cita}{source.url && <> · <a href={source.url} target="_blank" rel="noreferrer">fuente</a></>} · <Tag value={source.origen_dato} />
      </li>)}</ul> : <p className="demo-muted">{projectSources[item.agente] || 'Sin datos reales: usa el caso simulado de la demo.'}</p>}
    </li>)}</ul>
    <dl className="demo-metrics">
      <div><dt>Pisos máximos</dt><dd>{fmt(data.normativa.limite_base.pisos_max)}</dd></div>
      <div><dt>Altura máxima</dt><dd>{fmt(data.normativa.limite_base.altura_max_m, 'm')}</dd></div>
      {rule && <>
        <div><dt>Constructibilidad</dt><dd>{fmt(rule.constructibilidad_max)}</dd></div>
        <div><dt>Ocupación de suelo</dt><dd>{fmt(rule.ocupacion_suelo_max)} · pisos superiores {fmt(rule.ocupacion_suelo_pisos_superiores)}</dd></div>
      </>}
      <div><dt>Margen mínimo</dt><dd>{fmt(data.margen_minimo_pct, '%')}</dd></div>
      {data.valor_uf && <div><dt>UF del {data.valor_uf.fecha}</dt><dd>{fmt(data.valor_uf.clp, 'CLP')}</dd></div>}
    </dl>
    {rule && <p className="demo-muted">{rule.cita_exacta}</p>}
    {rule && <div className="demo-scroll"><table>
      <caption>Terreno que exige la norma, por alternativa</caption>
      <thead><tr><th scope="col">Alternativa</th><th scope="col">Terreno mínimo</th><th scope="col">Regla que manda</th><th scope="col">Estado</th></tr></thead>
      <tbody>{Object.entries(data.normativa.verificacion_suelo).map(([id, check]) => check && <tr key={id}>
        <th scope="row">{id}</th><td>{fmt(check.terreno_requerido_m2, 'm²')}</td>
        <td>{check.regla_determinante.replaceAll('_', ' ')}</td><td>{check.resumen}</td>
      </tr>)}</tbody>
    </table></div>}
  </>
}

// Agente de Mercado: precios del entorno y valor de venta de la superficie nueva.
export function MarketPanel({ busy, act }) {
  const [communes, setCommunes] = useState([])
  const [query, setQuery] = useState({ comuna: 'Providencia', alternative: 'B', storage_cost_uf: 0 })
  const [result, setResult] = useState(null)

  useEffect(() => { request('/market/comunas').then(reply => setCommunes(reply.comunas)).catch(() => setCommunes([])) }, [])

  async function analyze() {
    const params = new URLSearchParams(Object.entries(query).map(([key, value]) => [key, String(value)]))
    setResult(await request('/market?' + params))
  }

  const prices = result?.precios.uf_m2
  return <>
    <div className="demo-form">
      <label>Comuna <select className="demo-input" value={query.comuna} disabled={busy}
        onChange={event => setQuery({ ...query, comuna: event.target.value })}>
        {communes.map(name => <option key={name}>{name}</option>)}
      </select></label>
      <label>Alternativa <select className="demo-input" value={query.alternative} disabled={busy}
        onChange={event => setQuery({ ...query, alternative: event.target.value })}>
        {['A', 'B', 'C', 'D'].map(id => <option key={id}>{id}</option>)}
      </select></label>
      <label>Acopio (UF) <input className="demo-input" type="number" min="0" max="5000" step="50" value={query.storage_cost_uf}
        disabled={busy} onChange={event => setQuery({ ...query, storage_cost_uf: Number(event.target.value) || 0 })} /></label>
      <button className="demo-button" type="button" disabled={busy} onClick={() => act(analyze)}>Analizar mercado</button>
    </div>
    {result && <>
      <p className="demo-muted">{result.comuna} · alternativa {result.alternativa_id} · radio {fmt(result.radio_m, 'm')} · <Tag value={result.origen_datos} /></p>
      <ul className="demo-recommendations">{result.recomendaciones.map(item =>
        <li key={item.tema} className={`demo-rec-${item.nivel.toLowerCase()}`}><strong>{item.tema}</strong> · {item.mensaje}</li>
      )}</ul>
      <dl className="demo-metrics">
        <div><dt>Precio mediano</dt><dd>{prices ? fmt(prices.mediana, 'UF/m²') : 'Sin datos suficientes'}</dd>
          {prices && <dd className="demo-muted">p25 {fmt(prices.p25)} · p75 {fmt(prices.p75)} · {prices.n} edificios</dd>}</div>
        <div><dt>Valor de venta estimado</dt><dd>{fmt(result.valor?.valor_venta_estimado_uf, 'UF')}</dd>
          {result.valor && <dd className="demo-muted">{fmt(result.valor.superficie_vendible_m2, 'm²')} vendibles</dd>}</div>
        <div><dt>Contrato / venta</dt><dd>{result.valor ? fmt(result.valor.relacion_contrato_venta_pct, '%') : 'Sin dato'}</dd>
          {result.valor && <dd className="demo-muted">rango {result.valor.rango_relacion_pct.min}–{result.valor.rango_relacion_pct.max} % (supuesto)</dd>}</div>
        <div><dt>Precio para el margen mínimo</dt><dd>{fmt(result.precio_minimo_para_margen_uf, 'UF')}</dd>
          <dd className="demo-muted">costo {fmt(result.costo_total_uf, 'UF')} · contrato {fmt(result.precio_contrato_uf, 'UF')}</dd></div>
      </dl>
      {result.advertencias?.length > 0 && <p className="demo-muted">{result.advertencias.join(' ')}</p>}
      <details><summary>Edificios del entorno ({result.entorno.edificios.length})</summary>
        <div className="demo-scroll"><table>
          <thead><tr><th scope="col">Edificio</th><th scope="col">Distancia</th><th scope="col">Pisos</th><th scope="col">Estado</th>
            <th scope="col">UF/m²</th><th scope="col">Fuente</th></tr></thead>
          <tbody>{result.entorno.edificios.map(item => <tr key={item.id}>
            <th scope="row">{item.nombre}</th><td>{fmt(item.distancia_m, 'm')}</td><td>{fmt(item.pisos)}</td>
            <td>{item.estado.replaceAll('_', ' ')}</td><td>{fmt(item.precio_uf_m2)}</td>
            <td className="demo-muted">{item.fuente} · {item.fecha}</td>
          </tr>)}</tbody>
        </table></div>
        {result.entorno.excluidos.length > 0 && <p className="demo-muted">
          Excluidos: {result.entorno.excluidos.map(item => `${item.id} (${item.motivo})`).join(' · ')}
        </p>}
      </details>
    </>}
  </>
}

const examples = [
  '¿Qué altura máxima permite la zona EA5?',
  '¿Cuántos estacionamientos exige la ordenanza para vivienda?',
  '¿A qué precio por m² se venden los departamentos nuevos cerca del proyecto?',
]

// Pregunta a la base de conocimiento (ordenanza, norma de la zona y entorno), con citas.
export function KnowledgePanel({ busy, act }) {
  const [question, setQuestion] = useState(examples[0])
  const [job, setJob] = useState(null)

  async function ask() {
    const { job_id: id } = await request('/agent/knowledge', { body: { question: question.trim() } })
    setJob({ status: 'running' })
    setJob(await followJob(id))
  }

  const output = job?.output
  return <>
    <label className="demo-label" htmlFor="demo-question">Pregunta</label>
    <textarea id="demo-question" className="demo-text" rows={2} maxLength={600} value={question} disabled={busy}
      onChange={event => setQuestion(event.target.value)} />
    <div className="demo-actions">
      {examples.map(text => <button key={text} type="button" className="demo-link" disabled={busy}
        onClick={() => setQuestion(text)}>{text}</button>)}
    </div>
    <button className="demo-button" type="button" disabled={busy || question.trim().length < 3} onClick={() => act(ask)}>Preguntar</button>
    {job?.status === 'running' && <p role="status" className="demo-agent">El agente consulta la ordenanza y el entorno…</p>}
    {job?.status === 'error' && <p className="demo-error">{job.error || 'El agente no respondió.'}</p>}
    {output && <div className="demo-agent">
      <strong>Respuesta{output.requiere_revision_humana && ' · requiere revisión humana'}</strong>
      <p>{output.respuesta}</p>
      <ul>{output.citas.map(cite => <li key={cite}>{cite}</li>)}</ul>
      <Origin trace={job.trace} />
    </div>}
  </>
}

// Control en vivo del acopio: margen y holgura de la alternativa con cualquier costo.
export function StoragePanel({ path, alternative }) {
  const [storage, setStorage] = useState(300)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(() => request(`${path}/closure/storage?acopio_uf=${storage}&alternative_id=${alternative}`,
      { signal: controller.signal }).then(reply => { setResult(reply); setError('') },
      problem => { if (!controller.signal.aborted) setError(failed(problem)) }), 200)
    return () => { clearTimeout(timer); controller.abort() }
  }, [path, alternative, storage])

  const metrics = result?.metrics
  return <div className="demo-storage">
    <label className="demo-label" htmlFor="demo-storage">Costo del acopio · {fmt(storage, 'UF')}</label>
    <input id="demo-storage" type="range" min="0" max="1000" step="10" value={storage}
      onChange={event => setStorage(Number(event.target.value))} />
    {error && <p className="demo-error">{error}</p>}
    {metrics && <>
      <dl className="demo-metrics">
        <div><dt>Margen</dt><dd>{margin.format(metrics.margen_ratio)}</dd></div>
        <div><dt>Holgura</dt><dd>{fmt(metrics.holgura_uf, 'UF')}</dd></div>
        <div><dt>Acopio máximo</dt><dd>{fmt(Math.floor(result.max_acopio_uf), 'UF')}</dd></div>
        <div><dt>Decisión</dt><dd>{result.action}</dd></div>
      </dl>
      {result.query && <details><summary>Borrador para la oficina técnica</summary>
        <p><strong>{result.query.asunto}</strong></p><p>{result.query.cuerpo}</p>
      </details>}
    </>}
  </div>
}

// Revisión humana: aprobar, rechazar o pedir cambios sobre la alternativa elegida.
export function ReviewPanel({ evaluationId, alternativeId, busy, act, onDone }) {
  const [decision, setDecision] = useState('aprobada')
  const [comment, setComment] = useState('')
  const [saved, setSaved] = useState(null)

  async function send() {
    const reply = await request(`/evaluations/${evaluationId}/reviews`, { body: {
      reviewer: 'Oficina técnica', alternative_id: alternativeId, decision, comment: comment.trim() || null,
    } })
    setSaved(reply)
    await onDone()
  }

  const needsComment = decision !== 'aprobada' && !comment.trim()
  return <div className="demo-review-form">
    <fieldset disabled={busy}>
      <legend>Revisión humana de la alternativa {alternativeId.split('-').at(-1)}</legend>
      {[['aprobada', 'Aprobar'], ['requiere_cambios', 'Pedir cambios'], ['rechazada', 'Rechazar']].map(([value, label]) =>
        <label key={value}><input type="radio" name="decision" value={value} checked={decision === value}
          onChange={() => setDecision(value)} /> {label}</label>)}
      <textarea className="demo-text" rows={2} maxLength={1000} placeholder="Motivo (obligatorio si no apruebas)"
        value={comment} onChange={event => setComment(event.target.value)} />
    </fieldset>
    <button className="demo-button" type="button" disabled={busy || needsComment} onClick={() => act(send)}>Registrar revisión</button>
    {saved && <p role="status" className="demo-review">
      Revisión registrada: {saved.decision.replaceAll('_', ' ')} · versión {saved.version_id} · antes {saved.previous_approved_version_id}
    </p>}
  </div>
}
