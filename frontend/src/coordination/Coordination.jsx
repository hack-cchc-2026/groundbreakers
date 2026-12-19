import React, {lazy, Suspense, useState} from 'react'
import {Activity, Bot, Download, FileText, FolderOpen, Upload} from 'lucide-react'
import {stepText} from '../live/Activity.jsx'
import {agentLine, useLive} from '../live/LiveContext.js'
import {getFile} from '../deliveries/client.js'
import {template} from '../deliveries/catalog.js'
import './coordination.css'

const TableScene = lazy(() => import('./TableScene.jsx'))
const roles = [
  {name: 'Expediente', color: '#6edcff'},
  {name: 'Match', color: '#8eb1ff'},
  {name: 'Normativa', color: '#b9a1ff'},
  {name: 'Ingeniería', color: '#66dcba'},
  {name: 'Costos y plazos', color: '#f4c57a'}
]
const timestamp = at => new Date(at).toLocaleString('es-CL', {dateStyle: 'short', timeStyle: 'short'})
const references = {case: 'Caso', notice: 'Aviso', review: 'Revisión', diagnosis: 'Revisión base'}

function ActivityPanel({live, running, recent}) {
  const label = !live ? 'Modo local' : !live.online ? 'Conexión interrumpida' :
    live.mode === 'replay' ? 'Respuestas grabadas' : 'Conectado'
  return <section className="coordination-activity" aria-labelledby="table-activity">
    <header><h3 id="table-activity"><Activity size={18}/> Actividad de la mesa</h3><small>{label}</small></header>
    <div className="coordination-activity-log" role="log" aria-label="Actividad reciente">
      {running.map(run => <div className="coordination-run" key={run.id}>
        <strong>{run.done ? 'Revisión terminada' : 'En revisión'}</strong>
        <p>{run.label}{run.steps?.length > 0 && ' · '+stepText(run.steps.at(-1))}</p>
      </div>)}
      {recent.filter(run => !running.some(current => current.id === run.id)).slice(0, 5).map(run =>
        <div className="coordination-run" key={run.id}>
          <strong>{run.label}</strong>
          <p>{agentLine(run)}{run.subagents?.length > 0 && ' · '+run.subagents.join(', ')}</p>
        </div>)}
      {!running.length && !recent.length && <p className="coordination-empty">
        {live ? 'Aún no hay corridas registradas para este proyecto.' : 'Conecta la API para seguir las corridas y recibir sus documentos.'}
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
          <TableScene roles={roles} active={[...active].join("|")} recent={[...used].join("|")}/>
        </Suspense>
        <ul className="coordination-roles" aria-label="Subagentes de la mesa">
          {roles.map(role => <li key={role.name} style={{'--role-color': role.color}}>
            <i aria-hidden="true"/><span><strong>{role.name}</strong>
              <small>{active.has(role.name) ? 'En ejecución' :
                used.has(role.name) ? 'Con actividad registrada' : 'En espera'}</small>
            </span>
          </li>)}
        </ul>
      </section>
      <ActivityPanel live={live} running={running} recent={recent}/>
    </div>
    <section className="coordination-library" aria-labelledby="library-title">
      <header><div>
        <h3 id="library-title"><FolderOpen size={20}/> Centro documental</h3>
        <p>Antecedentes de la obra e informes de las revisiones del agente.</p>
      </div><button className="soft" type="button" onClick={() => go('docs')}><Upload size={16}/> Gestionar archivos</button></header>
      <div className="coordination-filters" role="group" aria-label="Filtrar documentos">
        {[['all', 'Todos', uploaded.length + generated.length + saved.length],
          ['uploaded', 'Subidos', uploaded.length], ['generated', 'Del agente', generated.length],
          ['saved', 'Entregas', saved.length]].filter(([key, , count]) => key !== 'saved' || count > 0)
          .map(([key, label, count]) => <button key={key} type="button" aria-pressed={filter === key}
            onClick={() => setFilter(key)}>{label} <span>{count}</span></button>)}
      </div>
      {error && <p className="bad" role="alert">{error}</p>}
      {(filter === 'all' || filter === 'generated') && generated.map(doc => <details className="coordination-doc" key={doc.id}>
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
      {(filter === 'all' || filter === 'uploaded') && uploaded.map(row => <div className="coordination-doc coordination-file" key={row.id}>
        <FileText size={18}/><span><strong>{row.name}</strong><small>{row.file ? 'Archivo subido'+(row.version ? ' · Versión '+row.version : '') : 'Referencia sin original'}</small></span>
        {row.file && <button className="soft" type="button" disabled={busy !== null} aria-label={'Descargar '+row.name}
          onClick={() => fetchFile(row.id, async () => saveBlob(await getFile(p.id, row.file), row.name))}><Download size={16}/>{busy === row.id ? 'Descargando…' : 'Descargar'}</button>}
      </div>)}
      {(filter === 'all' || filter === 'saved') && saved.map(row => <div className="coordination-doc coordination-file" key={row.id}>
        <FileText size={18}/><span><strong>{template(row.type).title}</strong><small>{row.snapshot ? 'Entrega guardada' : 'Borrador'} · Versión {row.version}</small></span>
        <button className="soft" type="button" onClick={() => go('deliveries', row.id)}>Abrir entrega</button>
        {row.snapshot && <button className="soft" type="button" disabled={busy !== null}
          onClick={() => fetchFile(row.id, async () => {
            const {download} = await import('../deliveries/files.js')
            await download(row.snapshot, 'pdf')
          })}>Descargar PDF</button>}
      </div>)}
      {((filter === 'all' && !uploaded.length && !generated.length && !saved.length) ||
        (filter === 'generated' && !generated.length) || (filter === 'uploaded' && !uploaded.length)) &&
        <p className="coordination-empty">{filter === 'uploaded' ? 'Aún no se han subido archivos.' :
          live && p.source === 'api' ? 'Los informes aparecerán cuando el agente termine de revisar casos o avisos.' :
          'Aún no hay documentos para mostrar. Las revisiones de la API se archivan automáticamente.'}</p>}
    </section>
  </div>
}
