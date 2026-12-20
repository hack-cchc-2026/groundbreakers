import React, {lazy, Suspense, useRef, useState} from 'react'
import {Activity, Bot, Download, FileText, FolderOpen, Search, Upload, X} from 'lucide-react'
import {stepText} from '../live/Activity.jsx'
import {agentLine, useLive} from '../live/LiveContext.js'
import {getFile} from '../deliveries/client.js'
import {template} from '../deliveries/catalog.js'
import './coordination.css'

const TableScene = lazy(() => import('./TableScene.jsx'))
const roles = [
  {name: 'Expediente', color: '#6edcff', description: 'Reúne la ficha, la solicitud del mandante y sus antecedentes.'},
  {name: 'Match', color: '#8eb1ff', description: 'Busca antecedentes comparables para la evaluación.'},
  {name: 'Normativa', color: '#b9a1ff', description: 'Contrasta la propuesta con las reglas aplicables.'},
  {name: 'Ingeniería', color: '#66dcba', description: 'Identifica riesgos técnicos y verificaciones pendientes.'},
  {name: 'Costos y plazos', color: '#f4c57a', description: 'Evalúa el presupuesto, el margen y el programa de obra.'},
  {name: 'Mercado', color: '#ff9db8', description: 'Estima el precio de venta del m² con edificios cercanos y revisa su altura y la pendiente del predio. Sin 3 comparables con precio, no estima el valor de venta.'}
]
const timestamp = at => new Date(at).toLocaleString('es-CL', {dateStyle: 'short', timeStyle: 'short'})
const references = {case: 'Caso', notice: 'Aviso', review: 'Revisión', diagnosis: 'Revisión base'}

function ActivityPanel({live, running, recent, selectedRole, clearRole}) {
  const pending = selectedRole ? running.filter(run => run.steps?.some(step => step.subagents?.includes(selectedRole.name))) : running
  const history = recent.filter(run => !pending.some(current => current.id === run.id) &&
    (!selectedRole || run.subagents?.includes(selectedRole.name))).slice(0, 6)
  const label = !live ? 'Modo local' : !live.online ? 'Conexión interrumpida' :
    live.mode === 'replay' ? 'Respuestas grabadas' : 'Conectado'
  return <section className="coordination-activity" id="table-activity" aria-labelledby="table-activity-title">
    <header><h3 id="table-activity-title"><Activity size={18}/> Actividad de la mesa</h3><small>{label}</small></header>
    {selectedRole && <div className="coordination-role-detail" style={{'--role-color': selectedRole.color}}>
      <div><strong>{selectedRole.name}</strong><p>{selectedRole.description}</p></div>
      <button type="button" aria-label="Mostrar actividad de todos los subagentes" onClick={clearRole}><X size={18}/></button>
    </div>}
    <div className="coordination-activity-log" role="log" aria-label={selectedRole ? 'Actividad de '+selectedRole.name : 'Actividad reciente'}>
      {pending.map(run => <div className="coordination-run" key={run.id}>
        <strong>{run.done ? 'Revisión terminada' : 'En revisión'}</strong>
        <p>{run.label}{run.steps?.length > 0 && ' · '+stepText(run.steps.at(-1))}</p>
      </div>)}
      {history.map(run =>
        <div className="coordination-run" key={run.id}>
          <div className="coordination-run-label"><strong>{run.label}</strong><small>{timestamp(run.at)}</small></div>
          <p>{agentLine(run)}{run.subagents?.length > 0 && ' · '+run.subagents.join(', ')}</p>
        </div>)}
      {!pending.length && !history.length && <p className="coordination-empty">
        {selectedRole ? 'Todavía no hay actividad de este subagente en la obra.' :
          live ? 'Aún no hay actividad registrada para esta obra.' : 'Conecta la API para seguir la actividad y recibir sus documentos.'}
      </p>}
    </div>
  </section>
}

async function saveBlob(blob, name) {
  const {fileName} = await import('../deliveries/files.js')
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName(name)
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}

export default function Coordination({p, d, versions, deliveries, go, openCase, openNotice}) {
  const live = useLive()
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [selectedRole, setSelectedRole] = useState(null)
  const roleButtons = useRef({})

  function clearRole() {
    roleButtons.current[selectedRole.name]?.focus({preventScroll: true})
    setSelectedRole(null)
  }
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(null)
  const recent = live?.activity.filter(run => run.project === p.id) || []
  const running = live?.running.filter(run => run.project === p.id) || []
  const active = new Set(running.filter(run => !run.done).flatMap(run => run.steps?.at(-1)?.subagents || []))
  const used = new Set(recent.flatMap(run => run.subagents || []))
  const generated = live?.documents?.filter(doc => doc.project === p.id) || []
  const attachments = (p.projectFiles || []).map(file => ({
    name: file.name, file, id: file.id,
    version: versions.find(version => version.data.docs.includes(file.name))?.id
  }))
  const uploaded = [...attachments, ...d.docs.filter(name => !attachments.some(file => file.name === name))
    .map(name => ({name, id: name}))]
  const saved = deliveries
  const normalize = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es-CL')
  const search = normalize(query.trim())
  const matches = title => normalize(title).includes(search)
  const visibleReports = filter === 'all' || filter === 'generated' ? generated.filter(doc => matches(doc.title)) : []
  const visibleFiles = filter === 'all' || filter === 'uploaded' ? uploaded.filter(row => matches(row.name)) : []
  const visibleDeliveries = filter === 'all' || filter === 'saved' ? saved.filter(row => matches(template(row.type).title)) : []
  const resultCount = visibleReports.length + visibleFiles.length + visibleDeliveries.length

  async function fetchFile(id, action) {
    setBusy(id)
    setError('')
    try { await action() }
    catch (err) { setError(err.message) }
    finally { setBusy(null) }
  }

  function exportDocument(doc) {
    const meta = [p.name, references[doc.kind]+' '+doc.reference, timestamp(doc.at), agentLine(doc.agent),
      'Datos '+doc.data_origin+'s · Borrador para revisión'].join(' · ')
    const content = [doc.title, meta, ...doc.sections.map(({label, text}) => label+'\n'+text)].join('\n\n')
    return saveBlob(new Blob([content], {type: 'text/plain;charset=utf-8'}), doc.title+'-'+doc.reference+'.txt')
  }

  return <div className="coordination">
    <div className="coordination-grid">
      <section className="coordination-table" aria-labelledby="table-title">
        <header><h3 id="table-title"><Bot size={19}/> Mesa de trabajo</h3></header>
        <Suspense fallback={<div className="coordination-scene coordination-scene-fallback" role="status">Cargando vista 3D…</div>}>
          <TableScene roles={roles} active={[...active].join("|")} recent={[...used].join("|")} selected={selectedRole?.name}/>
        </Suspense>
        <ul className="coordination-roles" aria-label="Subagentes de la mesa">
          {roles.map(role => <li key={role.name} style={{'--role-color': role.color}}>
            <button type="button" ref={element => { roleButtons.current[role.name] = element }}
              aria-pressed={selectedRole === role} aria-controls="table-activity"
              onClick={() => setSelectedRole(selectedRole === role ? null : role)}>
              <i aria-hidden="true"/><span><strong>{role.name}</strong>
                <small>{active.has(role.name) ? 'En ejecución' : used.has(role.name) ? 'Con actividad' : 'En espera'}</small>
              </span>
            </button>
          </li>)}
        </ul>
      </section>
      <ActivityPanel live={live} running={running} recent={recent} selectedRole={selectedRole} clearRole={clearRole}/>
    </div>
    <section className="coordination-library" aria-labelledby="library-title">
      <header><div>
        <h3 id="library-title"><FolderOpen size={20}/> Centro documental</h3>
        <p>Antecedentes de la obra e informes de las revisiones del agente.</p>
      </div><button className="soft" type="button" onClick={() => go('docs')}><Upload size={16}/> Gestionar archivos</button></header>
      <div className="coordination-library-tools">
        <div className="coordination-filters" role="group" aria-label="Filtrar documentos">
          {[['all', 'Todos', uploaded.length + generated.length + saved.length],
            ['uploaded', 'Subidos', uploaded.length], ['generated', 'Del agente', generated.length],
            ['saved', 'Entregas', saved.length]].filter(([key, , count]) => key !== 'saved' || count > 0)
            .map(([key, label, count]) => <button key={key} type="button" aria-pressed={filter === key}
              onClick={() => setFilter(key)}>{label} <span>{count}</span></button>)}
        </div>
        <label className="coordination-search"><Search size={17}/>
          <input type="search" aria-label="Buscar en el centro documental" placeholder="Buscar por nombre"
            value={query} onChange={event => setQuery(event.target.value)}/>
        </label>
      </div>
      {search && <p className="coordination-results" role="status">{resultCount === 1 ? '1 documento encontrado' : resultCount+' documentos encontrados'}</p>}
      {error && <p className="bad" role="alert">{error}</p>}
      {visibleReports.map(doc => <details className="coordination-doc" key={doc.id}>
        <summary><FileText size={18}/><span><strong>{doc.title}</strong>
          <small>Del agente · {doc.data_origin} · {timestamp(doc.at)}</small></span></summary>
        <div className="coordination-doc-preview">
          <p><strong>{references[doc.kind]} {doc.reference}</strong> · {agentLine(doc.agent)} · Borrador para revisión</p>
          {doc.sections.map(({label, text}, i) => <div key={i}><h4>{label}</h4><p>{text}</p></div>)}
          <div className="tools">
            <button className="soft" type="button" onClick={() => fetchFile(doc.id, () => exportDocument(doc))} disabled={busy !== null}><Download size={16}/> Descargar informe</button>
            {doc.kind === 'case' && <button className="soft" type="button" onClick={() => openCase(Number(doc.reference))}>Abrir caso</button>}
            {doc.kind === 'notice' && <button className="soft" type="button" onClick={() => openNotice(doc.reference)}>Abrir aviso</button>}
          </div>
        </div>
      </details>)}
      {visibleFiles.map(row => <div className="coordination-doc coordination-file" key={row.id}>
        <FileText size={18}/><span><strong>{row.name}</strong><small>{row.file ? 'Archivo subido'+(row.version ? ' · Versión '+row.version : '') : 'Referencia sin original'}</small></span>
        {row.file && <button className="soft" type="button" disabled={busy !== null} aria-label={'Descargar '+row.name}
          onClick={() => fetchFile(row.id, async () => saveBlob(await getFile(p.id, row.file), row.name))}><Download size={16}/>{busy === row.id ? 'Descargando…' : 'Descargar'}</button>}
      </div>)}
      {visibleDeliveries.map(row => <div className="coordination-doc coordination-file" key={row.id}>
        <FileText size={18}/><span><strong>{template(row.type).title}</strong><small>{row.snapshot ? 'Entrega guardada' : 'Borrador'} · Versión {row.version}</small></span>
        <button className="soft" type="button" onClick={() => go('deliveries', row.id)}>Abrir entrega</button>
        {row.snapshot && <button className="soft" type="button" disabled={busy !== null}
          onClick={() => fetchFile(row.id, async () => {
            const {download} = await import('../deliveries/files.js')
            await download(row.snapshot, 'pdf')
          })}>Descargar PDF</button>}
      </div>)}
      {!resultCount && <p className="coordination-empty">{search ? 'Prueba con otro nombre o cambia el filtro.' :
        filter === 'uploaded' ? 'Aún no se han subido archivos.' :
          live && p.source === 'api' ? 'Los informes aparecerán cuando el agente termine de revisar casos o avisos.' :
          'Aún no hay documentos para mostrar. Las revisiones de la API se archivan automáticamente.'}</p>}
    </section>
  </div>
}
