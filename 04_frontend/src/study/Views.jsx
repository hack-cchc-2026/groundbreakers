import {getFile,originals,remote} from '../deliveries/client'
import React,{useEffect,useState} from 'react'
import {Plus,GitCompareArrows,Files,Boxes,Radio,CalendarDays,ShieldCheck,ScanSearch,History,Upload,Trash2,ClipboardCheck,FileCheck2} from 'lucide-react'
import {stages,templates} from '../projectData'
import {fields,fmt,uf,pct,date,evaluate,checks,logistics,logisticsFor,deliveryWeeks,closedIn,blockedDeliveries,maxCost} from './study'
import MonitorPanel from './MonitorPanel'
import {Numeric} from './Numeric'
import Model from './Model'
import Comparison from './Comparison'
import {CoverModel} from '../CoverPicker'
import {designInfo} from './provenance'
import CloudFilePickers, {cloudSourceName} from '../drive/CloudFilePickers'
import {createFileAudit,reviewProject,evaluateDossier} from '../demo-api.js'
import {classify,reevaluate,replaceFiles,fingerprint,sha256} from '../expediente.js'
import {AuditLinks} from '../AuditCase.jsx'
import {BudgetSync,usePauseDrive,useDriveDocs} from '../drive/DriveSync'
import {DrivePanel} from '../drive/DriveDocuments.jsx'

function show(d,k){
  if(k==='profile')return d.profile||'Descripción inicial'
  if(k==='stage')return stages[d.stage]
  if(k==='custom')return d.custom?d.custom.label+' · '+d.custom.levels+' × '+fmt(d.custom.plate)+' m² · '+uf(d.custom.base)+' · '+d.custom.duration+' sem.':'Sin propuesta'
  if(k==='docs')return d.docs.join(', ')||'Sin adjuntos'
  if(k==='strategy')return d.strategy==='early'?'Anticipar y acopiar':'Esperar'
  if(typeof d[k]==='boolean')return d[k]?'Sí':'No'
  return typeof d[k]==='number'?fmt(d[k]):d[k]
}
function describe(v){
  const r=evaluate(v.data)
  const o=r.focus
  return [r.best?o.id+' · '+o.label:'Sin opción admisible',v.actions.at(-1)?.type||r.status,uf(o.cost),o.time+' semanas',pct(o.margin),uf(o.room),r.pending.map(k=>checks[k]).join(' · ')||'Ninguno']
}
export function Comparisons({p,versions,current,go,selected}){
  const [right,setRight]=useState(selected||current.id)
  const [left,setLeft]=useState(right>1?right-1:Math.min(current.id,2))
  const a=versions[left-1],b=versions[right-1],demo=p.id==='p01'
  const changes=Object.keys(b.data).filter(k=>JSON.stringify(a.data[k])!==JSON.stringify(b.data[k]))
  function picker(label,value,set,other){
    return <label>{label}<select value={value} onChange={e=>set(Number(e.target.value))}>
      {versions.map(v=><option key={v.id} value={v.id} disabled={v.id===other}>V{v.id} · {v.source}</option>)}
    </select></label>
  }
  const rows=['Recomendación','Estado','Costo del cambio','Plazo','Margen sobre venta','Holgura de costo','Pendientes']
  const [before,after]=demo?[describe(a),describe(b)]:[[],[]]
  const evaluations=demo?rows.map((label,i)=>[label,before[i],after[i]]):[]
  return <>
    {versions.length>1?<section className="panel"><h3><GitCompareArrows/>Comparar versiones</h3>
      <div className="form-grid two">{picker('Referencia',left,setLeft,right)}{picker('Comparar con',right,setRight,left)}</div>
      <div className="study-scroll"><table><thead><tr><th>Indicador</th><th>Versión {left}</th><th>Versión {right}</th></tr></thead>
        <tbody>{[...changes.map(k=>[fields[k],show(a.data,k),show(b.data,k)]),...evaluations].map(([label,old,next])=>
          <tr key={label} className={old!==next?'changed':''}><th>{label}</th><td>{old}</td><td>{next}</td></tr>)}
        </tbody></table></div>
    </section>:<section className="panel"><h3>Primera versión</h3><p>Al guardar un cambio podrás comparar ambas evaluaciones.</p><button className="textlink" onClick={()=>go('profile')}>Editar proyecto</button></section>}
    <section className="panel"><h3><History/>Historial de versiones</h3>
      {[...versions].reverse().map(v=><details key={v.id} className="study-details"><summary>V{v.id} · {v.source} · {date(v.at)} {v.actions.at(-1)?.type}</summary>
        {demo&&<p>{evaluate(v.data).reason}</p>}<p>{v.id===1?'Datos iniciales':v.changes.map(k=>fields[k]).join(' · ')}</p>
        {v.actions.map((a,i)=><p key={i}>{a.type} · {a.by} · {date(a.at)} · {a.note}</p>)}
      </details>)}
    </section>
  </>
}

function CustomDesign({d,commit,close}){
  const [draft,set]=useState(d.custom||{label:'',levels:5,plate:480,base:d.base,duration:d.duration})
  return <form className="panel" onSubmit={e=>{e.preventDefault();commit({custom:draft,rules:false,engineering:false},'Propuesta propia de diseño','alternatives');close()}}>
    <h3>Proponer otra alternativa</h3>
    <div className="form-grid">
      <label className="wide">Nombre de la alternativa<input required maxLength={60} pattern=".*\S.*" value={draft.label} onChange={e=>set({...draft,label:e.target.value})}/></label>
      {['Pisos','Área por piso (m²)','Costo total (UF)','Duración total (semanas)'].map((label,i)=>
        <Numeric key={i} label={label} data={draft} set={set} name={['levels','plate','base','duration'][i]} max={[40,50000,99999999,520][i]}/>)}
    </div><p>Incluye la logística en los totales. Al evaluar se volverán a solicitar las verificaciones técnicas.</p>
    <div className="tools"><button className="soft" type="button" onClick={close}>Cancelar</button><button className="primary">Evaluar diseño</button></div>
  </form>
}
export function Alternatives(props){
  return <Comparison {...props}>{props.p.id==='p01'?<Designs {...props}/>:<ProjectAlternatives {...props}/>}</Comparison>
}
function ProjectAlternatives({p,go,saveAssessment}){
  const [state,setState]=useState('idle')
  const options=p.assessment?.options||[]
  const model=templates[p.model]
  async function generate(){
    setState('loading')
    try{saveAssessment(await reviewProject(p));setState('idle')}
    catch{setState('error')}
  }
  if(!options.length)return <section className="panel">
    <h3><Boxes/>Propuestas para {p.name}</h3>
    <p>Genera alternativas a partir de la ficha y la solicitud de esta obra, o abre un caso del selector para revisar sus propuestas.</p>
    <button type="button" className="primary" disabled={state==='loading'} onClick={generate}>
      {state==='loading'?'Generando alternativas…':'Generar alternativas de la obra'}
    </button>
    {state==='error'&&<p role="alert">La revisión inicial sigue pendiente. Intenta de nuevo cuando el agente esté disponible.</p>}
  </section>
  return <>
    <section className="hero-study panel">
      <div className="hero-text"><span className="pill blue">{model.type}</span><h3>Propuestas para {p.name}</h3>
        <p>Revisión inicial del expediente. Confirma el costo, el plazo y la factibilidad antes de aprobar una opción.</p>
        {p.assessment.constraints?.map(constraint=><p key={constraint.label} title={constraint.source.archivo+' · '+constraint.source.ubicacion}>
          <strong>{constraint.label}.</strong> {fmt(constraint.value)} {constraint.unit}</p>)}
      </div>
      <CoverModel model={p.model}/>
    </section>
    {options.map(option=><section className="panel" key={option.title}>
      <h3>{option.title}</h3><p>{option.detail}</p>
      <div className="evidence">
        <div><small>Antecedente</small>{option.source.archivo} · {option.source.ubicacion}</div>
        <div><small>Revisión técnica</small>{option.technical}</div>
      </div>
      <button className="textlink" onClick={()=>go('docs')}>Ver documentos</button>
    </section>)}
  </>
}

function Designs({d,p,result:r,commit,go,current,design}){
  const [id,set]=useState(r.focus.id)
  const [adding,add]=useState(false)
  const o=r.options.find(s=>s.id===id)
  const info=designInfo(o,d,r,current)
  return <>
    <div className="intro-line"><p>Objetivo de {fmt(d.goal)} m² · Hasta {d.deadline} semanas · Margen mínimo de {pct(d.floor)}</p>
      <button className="soft" onClick={()=>add(!adding)}><Plus size={16}/>{d.custom?'Editar diseño propio':'Proponer otra alternativa'}</button></div>
    {adding&&<CustomDesign d={d} commit={commit} close={()=>add(false)}/>}
    <div className="option-grid">{r.options.map(a=><button key={a.id} className="design" aria-pressed={id===a.id} onClick={()=>set(a.id)}>
      <div className="miniature"><Model option={a}/><b>{a.id}</b></div>
      <div><strong>{a.label}</strong><small className="byline">{designInfo(a,d,r,current).author}</small><small>{a.levels} pisos · {fmt(a.plate)} m² por piso</small>
        <span className={'pill '+(a.reasons.length?'red':a.id===r.best?.id?'green':'blue')}>{a.reasons.length?'Fuera de límites':a.id===r.best?.id?'Preferente':'Candidata'}</span>
      </div>
    </button>)}</div>
    <section className="panel">
      <div className="intro-line"><h3><Boxes/>{o.id} · {o.label}</h3>
        <span className={'pill '+(o.reasons.length?'red':info.status.startsWith('Aprobada')?'green':'amber')}>{info.status}</span>
      </div>
      <div className="evidence">
        <div><small>Propuesta de {info.author}</small>{info.why}</div>
        <div><small>Antecedentes</small>{info.source}
          <button className="textlink" onClick={()=>go(o.id==='E'?'versions':'docs')}>{o.id==='E'?'Ver versiones':'Ver documentos'}</button></div>
        <div><small>Revisión técnica</small>{info.technical}</div>
      </div>
      <p>{o.levels} × {fmt(o.plate)} m² = {fmt(o.levels*o.plate)} m². Base de 1.600 m². Altura de {o.height} m frente a un máximo de {d.height} m y {d.maxLevels} pisos.</p>
      <p className={o.reasons.length?'bad':'good'}>{o.reasons.join(' · ')||'Cumple los límites numéricos. La oficina técnica debe revisar la propuesta.'}</p>
      <div className="study-scroll"><table><thead><tr>{['Opción','Área extra','Costo','Plazo','Margen','Aprobación'].map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{r.options.map(a=><tr key={a.id} className={id===a.id?'changed':''}><th><button className="textlink" onClick={()=>set(a.id)}>{a.id} · {a.label}</button></th>
          <td>{fmt(a.area)} m²</td><td>{uf(a.cost)}</td><td>{a.time} sem.</td><td>{pct(a.margin)}</td><td>{designInfo(a,d,r,current).status}</td></tr>)}</tbody></table></div>
      <p>Los modelos representan volúmenes de referencia. {p.id==='p01'?'Referencia de la demo EA5, art. 4.3.11, cuadro 16. ':''}En B se incluye el efecto del acceso. Las demás opciones usan estimaciones independientes.</p>
      <div className="tools"><button className="textlink" onClick={()=>go('monitor','access')}>Comparar logística de B</button><button className="textlink" onClick={()=>design?go('caseReport',design.id):go('studyReview')}>{design?'Informe del caso':'Revisar ejercicio'}</button></div>
    </section>
  </>
}

export const references=[
 ['Parque Bustamante',2350,810],['Las Acacias',2420,970],['Torre Lyon',2550,0],['Plaza Italia',2300,730],['Los Leones',2480,900],
 ['Nueva Costanera',2440,850],['Los Olmos',2370,0],['Santa Isabel',2490,790],['Parque Inés',2260,900],['El Roble',2510,0],['Galpón Oriente',970,0]
]
export function Matches({p,d,go}){
  const [selected,select]=useState(0)
  const [name,area,price]=references[selected]
  const comparable=selected!==10
  const code='H'+String(selected+1).padStart(2,'0')
  const isDemo=p.id==='p01'
  const [sample,setSample]=useState(isDemo)
  return <>
    {!isDemo&&<section className="panel"><h3><ScanSearch/>Historial de la obra</h3>
      {p.previous?.length?p.previous.map((ref,i)=><details className="study-details" key={i}><summary>{ref.name||'Referencia '+(i+1)} · {ref.files.length} archivos</summary>
        {ref.id&&<><p>{ref.score!=null?'Similitud '+fmt(ref.score*100)+' %':'Excluido · '+ref.reason}</p>
          <p>{[ref.floors!=null&&ref.floors+' pisos',ref.area!=null&&fmt(ref.area)+' m²',ref.days!=null&&ref.days+' días',
            ref.adjustment!=null&&'Ajuste sanitario '+uf(ref.adjustment)].filter(Boolean).join(' · ')}</p>
          {ref.source&&<small>{ref.source.ref} · {ref.source.locator}</small>}</>}
        {ref.files.map((s,j)=><p key={j}>{s}</p>)}</details>):<p>Sin antecedentes comparables verificados.</p>}
      <p>La comparación usa los datos disponibles de cada ficha. El ejemplo de Providencia se muestra por separado.</p>
      <button className="textlink" onClick={()=>setSample(!sample)}>{sample?'Ocultar ejemplo':'Explorar ejemplo de Providencia'}</button></section>}
    {sample&&<>
      <section className="panel match-panel">
        <span className="overline">Historial simulado · Providencia</span>
        <h3>7 de 10 obras modificaron sus redes sanitarias</h3>
        <p>El sobrecosto medio fue de 850 UF en esas siete obras. Es una señal para Ingeniería y no se suma al presupuesto.</p>
        <div className="match-blocks">{references.map(([n,a,c],i)=><button key={n} onClick={()=>select(i)} aria-pressed={selected===i} className={i===10?'excluded':c?'risk':''}>
          H{String(i+1).padStart(2,'0')}</button>)}</div>
        <small>Azul · Ajuste sanitario registrado &nbsp; Gris · Sin registro &nbsp; Línea discontinua · Excluida</small>
      </section>
      <div className="split">
        <section className="panel"><h3>{code} · {name}</h3>
          <span className={'pill '+(comparable?'green':'amber')}>{comparable?'Comparable':'Excluida'}</span>
          <p>{fmt(area)} m² · {comparable?'Edificio residencial de hormigón, con redes verticales y una escala similar al diseño de referencia de 2.400 m².':'Bodega de acero de un piso. El uso, el sistema estructural y las redes difieren.'}</p>
          <p>{price?'Se reubicó una bajada sanitaria tras cerrar la arquitectura. Costo adicional de '+uf(price)+'.':comparable?'No consta una modificación sanitaria en el cierre de esta obra.':'La obra queda fuera del cálculo.'}</p>
          <details className="study-details"><summary>Ver respaldo de ejemplo</summary><p>Plano {code}-SAN-R2.pdf · Lámina 04</p><p>{code}-Cierre.xlsx · Redes · F{selected+12} · {price?uf(price):'Sin registro'}</p></details>
        </section>
        <section className="panel"><h3><FileCheck2/>Verificación sugerida</h3><p>Contrastar las bajadas con la estructura y solicitar las cotas de conexión antes de cerrar la propuesta.</p>
          {isDemo&&<><p>{d.plan?'Plano disponible para revisión.':'Falta el plano. La revisión sigue pendiente.'}</p><button className="textlink" onClick={()=>go('docs')}>Revisar documentos</button></>}
        </section>
      </div>
    </>}
  </>
}

export function Documents({d,p,commit,go,incoming,editing,saveAudits}){
  const drive=useDriveDocs()
  const [docs,set]=useState(d.docs)
  const [pending,queue]=useState([])
  const [busy,working]=useState(false)
  const [cloudBusy,setCloudBusy]=useState('')
  const [error,fail]=useState('')
  const dirty=JSON.stringify(docs)!==JSON.stringify(d.docs)||pending.length>0
  usePauseDrive(p.id,Boolean(dirty||busy||cloudBusy))
  const saved=p.projectFiles||[]
  const [notes,note]=useState('')
  async function auditSaved(){
    working(true);fail('')
    try{
      const entries=await Promise.all(saved.map(async ref=>({name:ref.name,file:await getFile(p.id,ref)})))
      const audit=await createFileAudit(p,entries)
      if(audit)saveAudits([audit,...(p.audits||[])])
    }catch(error){fail(error.message)}
    finally{working(false)}
  }
  // Un archivo con el nombre de uno guardado es una revisión nueva si su contenido cambió (huella SHA-256).
  // La versión anterior se conserva. Si la huella es igual, no hay nada que guardar.
  async function add(files,source){
    fail('');note('')
    const incoming=[...files].filter((file,i,all)=>all.findLastIndex(f=>f.name===file.name)===i)
    const kept=pending.filter(f=>!incoming.some(file=>file.name===f.name))
    const fresh=incoming.filter(file=>!saved.some(ref=>ref.name===file.name)||!d.docs.includes(file.name))
    const known=Object.fromEntries((p.expediente?.actual?.documentos||[]).map(doc=>[doc.archivo,doc.sha256]))
    let found={added:fresh,replaced:[],unchanged:[]}
    try{
      const existing=incoming.filter(file=>!fresh.includes(file))
      const checked=await classify(existing,saved,{known,hashOf:async ref=>sha256(await getFile(p.id,ref))})
      found={...checked,added:fresh}
    }catch(error){fail('No se pudo comparar con la versión guardada. '+error.message);return}
    const added=[...found.added.map(file=>({name:file.name,file,source})),...found.replaced.map(file=>({name:file.name,file,source,replaces:true}))]
    set([...new Set([...docs,...added.map(f=>f.name)])]);queue([...kept,...added])
    const messages=[]
    if(found.replaced.length)messages.push((found.replaced.length===1?'Nueva revisión de ':'Nuevas revisiones de ')+found.replaced.map(f=>f.name).join(', ')+'. Al guardar se conserva la anterior y se vuelve a evaluar el expediente.')
    if(found.unchanged.length)messages.push('Sin cambios: '+found.unchanged.join(', ')+' tiene el mismo contenido que la versión guardada.')
    note(messages.join(' '))
  }
  // Archivos soltados sobre la obra: quedan en la lista, listos para guardar.
  useEffect(()=>{if(incoming?.files?.length)add(incoming.files)},[incoming?.at])
  async function store(){
    working(true);fail('')
    try{
      const uploaded=await originals(p.id,pending)
      const replaced=pending.filter(f=>f.replaces).map(f=>f.name)
      const swap=replaceFiles({...p,projectFiles:saved.filter(f=>docs.includes(f.name))},uploaded,'Reemplazada por una revisión nueva')
      const projectFiles=swap.projectFiles
      const driveBudget=projectFiles.some(f=>f.id===p.driveBudget?.file)?p.driveBudget:null
      const audit=await createFileAudit(p,pending).catch(()=>null)
      const audits=audit?[audit,...(p.audits||[])]:p.audits
      let next={...p,projectFiles,fileVersions:swap.fileVersions,documents:docs,driveBudget,audits}
      let evaluationError=''
      try{next=await reevaluate(next,{getFile,evaluate:evaluateDossier,motivo:{tipo:'documentos',at:Date.now(),archivos:pending.map(f=>f.name),auditoria:audit?.id||null}})}
      catch(error){evaluationError=' No se pudo volver a evaluar el expediente: '+error.message}
      commit({docs,engineering:false,fingerprint:fingerprint(next.expediente?.actual)},replaced.length?'Nueva revisión · '+replaced.join(', '):'Expediente actualizado','docs',null,
        {projectFiles,documents:docs,driveBudget,audits,fileVersions:next.fileVersions,expediente:next.expediente})
      queue([]);note('')
      if(pending.length&&!audit||evaluationError)fail((pending.length&&!audit?'Guardamos los archivos. La auditoría quedó pendiente.':'Guardamos los archivos.')+evaluationError)
    }catch(e){fail('No se pudieron guardar los archivos. '+e.message)}
    finally{working(false)}
  }
  const sources=[
    ['Solicitud del mandante','Solicitud.pdf · p. 1',d.brief+' Objetivo de '+fmt(d.goal)+' m² en '+d.deadline+' semanas.'],
    ['Presupuesto','Oferta.xlsx · C12 y C18',uf(d.base)+' de costo base y '+uf(d.sale)+' de venta. Margen mínimo de '+pct(d.floor)+'.'],
    ['Programación','Programa.mpp · Hito 03','Entrega entre las semanas 3 y 4. Plazo base de '+d.duration+' semanas.'],
    ['Arquitectura','ARQ-01.pdf · Lámina 1','Base de 4 × 400 m². Propuesta B de '+d.levels+' × '+fmt(d.plate)+' m².'],
    ['Regla de altura',p.id==='p01'?'Providencia · EA5 · Art. 4.3.11, cuadro 16 · p. 49':'Restricción ilustrativa',d.maxLevels+' pisos y '+d.height+' m como límites de la simulación. Confirmar el instrumento aplicable y las excepciones.']
  ]
  return <>
    {p.id==='p01'&&<section className="panel"><h3><Files/>Expediente de evaluación</h3>
      <p>Fichas de ejemplo con los datos vigentes de esta versión. Puedes corregirlos en la edición del proyecto.</p>
      {sources.map(([title,ref,content])=><details className="study-details" key={title}><summary>{title} · {ref}</summary><p>{content}</p><button className="textlink" onClick={()=>go('edit')}>Corregir datos</button></details>)}
      <div className="row"><span>Plano de especialidades · SAN-02.pdf<br/><small>{d.plan?'Disponible para revisión':'Faltan el trazado y las cotas de conexión'}</small></span>
        <button className="soft" disabled={dirty||busy} onClick={()=>commit({plan:!d.plan,engineering:false},d.plan?'Retiro de plano sanitario':'Plano sanitario recibido','docs')}>{d.plan?'Retirar plano':'Simular recepción'}</button></div>
    </section>}
    <BudgetSync project={p} disabled={Boolean(editing||dirty||busy||cloudBusy)}/>
    <DrivePanel project={p} docs={drive} disabled={Boolean(editing||dirty||busy||cloudBusy)}/>
    <section className="panel"><h3><Upload/>Archivos de la obra</h3>
      <p>{remote?'Al guardar se subirán los originales al servicio configurado.':'Los originales quedan en este navegador. Usa archivos de prueba.'} Cada cambio genera una versión. Un archivo con el mismo nombre y otro contenido se guarda como revisión nueva y conserva la anterior.</p>
      {docs.map((name,i)=>{
        const draft=pending.find(f=>f.name===name)
        const original=saved.find(f=>f.name===name)
        const source=cloudSourceName[(draft||original)?.source]
        return <div className="row" key={name}><span>{name}<br/><small>{draft?.replaces?'Revisión nueva por guardar':draft?'Por guardar':original?'Original guardado':'Solo referencia'}{source&&' · '+source}</small></span><button disabled={busy} aria-label={'Quitar '+name} onClick={()=>{set(docs.filter((_,index)=>index!==i));queue(pending.filter(f=>f.name!==name))}}><Trash2 size={16}/></button></div>
      })}
      {notes&&<p role="status">{notes}</p>}
      {error&&<p className="bad" role="alert">{error}</p>}
      <div className="tools"><label className="file-add soft">Agregar archivos<input disabled={busy} type="file" multiple onChange={e=>{add(Array.from(e.target.files));e.target.value=''}}/></label>
        <CloudFilePickers disabled={busy} busy={cloudBusy} setBusy={setCloudBusy} onImport={add}/>
        <button className="primary" disabled={!dirty||busy||Boolean(cloudBusy)} onClick={store}>{busy?'Guardando…':'Guardar archivos'}</button>
        {!!saved.length&&<button className="soft" disabled={dirty||busy||Boolean(cloudBusy)} onClick={auditSaved}>Auditar archivos guardados</button>}
        <button className="textlink" onClick={()=>go('coordination')}>Abrir centro documental</button></div>
      {dirty&&<p>Guarda antes de salir para conservar los cambios.</p>}
      {(p.audits||[]).map(audit=><AuditLinks key={audit.id} audit={audit}/>)}
    </section>
  </>
}

function Schedule({d,conflicts}){
  const rows=[
    ['Entregas','Entregas programadas',n=>deliveryWeeks.includes(n)],
    ['Cierre','Acceso cerrado a camiones',n=>closedIn(d,n)],
    ['Acopio','Almacenamiento anticipado',n=>conflicts.length>0&&d.strategy==='early'&&n<=2]
  ]
  const weeks=[1,2,3,4,5,6,7,8]
  return <figure className="schedule">
    <figcaption><strong>Leyenda</strong>
      {rows.map(([label,meaning],i)=><span key={label}><i aria-hidden="true" className={'s'+(i+1)}>●</i>{meaning}</span>)}
      <span><i aria-hidden="true"/>Sin actividad</span>
    </figcaption>
    <div className="week-grid" role="table" aria-label="Calendario de acceso de camiones">
      <div role="row"><small role="columnheader">Semana</small>
        {weeks.map(n=><span role="columnheader" key={n}>{n}</span>)}</div>
      {rows.map(([label,meaning,active],i)=><div role="row" key={label}>
        <small role="rowheader">{label}</small>
        {weeks.map(n=><span role="cell" key={n} className={active(n)?'s'+(i+1):''}
          aria-label={'Semana '+n+' · '+(active(n)?meaning:'Sin actividad')}>{active(n)?'●':''}</span>)}
      </div>)}
    </div>
  </figure>
}
export function Monitoring(props){
  return <MonitorPanel {...props} simulator={<Logistics {...props}/>}/>
}
function Logistics({d,commit,selected}){
  const [input,set]=useState(d)
  const m=logisticsFor(input),conflicts=blockedDeliveries(input),cross=conflicts.length>0
  const when=conflicts.length===1?'la semana '+conflicts[0]:'las semanas '+conflicts.join(' y ')
  const invalid=input.start>input.end||input.extra===''||!input.start||!input.end
  const dirty=JSON.stringify(input)!==JSON.stringify(d)
  return <>
    <form className="editor" onSubmit={e=>{e.preventDefault();if(!invalid&&dirty)commit({...input,storage:d.storage&&d.strategy===input.strategy&&d.closure===input.closure&&d.start===input.start&&d.end===input.end},'Actualización de logística','monitor',selected)}}>
      <section className="panel">
        <div className="intro-line"><h3><Radio/>Acceso de camiones · Opción B</h3>
          <label className="tick"><input type="checkbox" checked={input.closure} onChange={e=>set({...input,closure:e.target.checked})}/>Cierre vial</label></div>
        <p>Programa de entregas de acero · Semanas 3 y 4. Ajusta las fechas para simular el impacto en la opción B.</p>
        <div className="form-grid">
          {['start','end'].map(name=><Numeric key={name} name={name} max={8} data={input} set={data=>set({...data,closure:true})}/>)}
          <Numeric data={input} set={set} name="extra" min={0} max={999999}/>
        </div>
        <div className="tools presets">
          <button type="button" className="soft" onClick={()=>set({...input,closure:true,start:3,end:4})}>Cierre en semanas 3–4</button>
          <button type="button" className="soft" onClick={()=>set({...input,closure:true,start:7,end:8})}>Mover a semanas 7–8</button>
          {[300,350,400].map(n=><button type="button" key={n} aria-pressed={input.extra===n&&input.strategy==='early'} className="soft" onClick={()=>set({...input,extra:n,strategy:'early'})}>{n} UF</button>)}
        </div>
        <Schedule d={input} conflicts={conflicts}/>
        <p role="status" className={invalid?'bad':cross?'warn':'good'}>{invalid?'Revisa las semanas y el costo.':cross?'El cierre bloquea las entregas de '+when+'. Compara las dos opciones de abajo.':'Sin interferencia. Se recuperan el costo y el plazo originales de B.'}</p>
      </section>
      <section className="panel"><h3><CalendarDays/>Impacto en la oferta</h3>
        <div className="study-scroll"><table><thead><tr><th>Respuesta</th><th>Costo</th><th>Plazo</th><th>Margen</th><th>Condición</th></tr></thead><tbody>
          {logistics(input).map(row=><tr key={row.id} className={row.id===m.id?'changed':''}><th>
            <label className="tick"><input type="radio" name="strategy" checked={row.id===m.id} disabled={row.id==='normal'||!cross} onChange={()=>set({...input,strategy:row.id})}/>{row.label}</label></th>
            <td>{uf(row.cost)}</td><td>{row.time} sem.</td><td>{pct(row.margin)}</td>
            <td>{row.id==='normal'&&cross?'Acceso bloqueado':row.time>d.deadline?'Excede el plazo':row.economy}</td></tr>)}
        </tbody></table></div>
        <div className={'study-callout '+(m.room<0||m.time>d.deadline?'red':m.room===0?'amber':'green')} role="status">
          <strong>{dirty?'Vista previa':'Versión actual'} · {pct(m.margin)} de margen</strong>
          <p>{m.room<0?'Se supera el costo máximo en '+uf(-m.room)+'. Solicita otra alternativa.':m.room===0?'Margen mínimo exacto. No queda holgura.':'Quedan '+uf(m.room)+' antes del límite de costo.'} {m.time>d.deadline?'Se supera el plazo máximo.':''}</p>
        </div>
        <div className="tools"><button className="primary" disabled={invalid||!dirty}>Guardar y reevaluar</button>
          {dirty&&<button className="soft" type="button" onClick={()=>set(d)}>Restablecer</button>}
        </div>
      </section>
    </form>
  </>
}

export function StudyReview({d,current,versions,result:r,go,commit,decide}){
  const [review,set]=useState(d)
  const [action,choose]=useState('')
  const [by,sign]=useState('')
  const [note,comment]=useState('')
  const dirty=JSON.stringify(review)!==JSON.stringify(d)
  const o=r.focus
  const approved=versions.findLast(v=>v.actions.at(-1)?.type==='Aprobada')
  const locked=current.actions.at(-1)?.type==='Aprobada'
  const canApprove=r.best&&!r.pending.length&&!dirty
  return <>
    <section className="panel">
      <p>Ejercicio independiente. Sus cifras no se suman al informe general del proyecto.</p>
      <div className="intro-line"><h3><ClipboardCheck/>Ejercicio de ampliación · V{current.id}</h3>
        <span className={'pill '+(locked?'green':!r.best?'red':'amber')}>{current.actions.at(-1)?.type||r.status}</span></div>
      <p>{r.reason}</p>
      {r.ranked.length>0&&<p>Orden preliminar por margen y plazo · {r.ranked.map(a=>a.id+' ('+pct(a.margin)+')').join(' · ')}</p>}
      <div className="study-callout blue"><strong>{r.best?'Opción preferente':'Referencia sin aprobar'} · {o.id} · {o.label}</strong>
        <p>Margen = ({uf(d.sale)} − {uf(o.cost)}) / {uf(d.sale)} = {pct(o.margin)}. Mínimo de {pct(d.floor)}.</p>
        <p>Tope de costo de {uf(maxCost(d))}. {o.room<0?'Exceso de '+uf(-o.room):o.room===0?'Límite exacto.':'Holgura de '+uf(o.room)} · {o.time} de {d.deadline} semanas.</p></div>
      {r.options.filter(a=>a.reasons.length).map(a=><p key={a.id}><b>{a.id} · {a.label}</b> — {a.reasons.join(' · ')}</p>)}
      <div className="tools"><button className="textlink" onClick={()=>go('alternatives')}>Revisar alternativas</button></div>
    </section>
    <section className="panel">
      <h3><ShieldCheck/>Validaciones de la oficina técnica</h3>
      <p>Marca únicamente las verificaciones realizadas en esta simulación. Guardarlas crea una nueva versión.</p>
      {r.required.map(k=><label key={k} className="tick row">
        <input type="checkbox" disabled={k==='engineering'&&!review.plan} checked={review[k]} onChange={e=>set({...review,[k]:e.target.checked,...(k==='plan'&&!e.target.checked?{engineering:false}:{})})}/>
        {checks[k]}</label>)}
      <div className="tools"><button className="soft" disabled={!dirty} onClick={()=>commit(review,'Verificaciones técnicas','studyReview')}>Guardar verificaciones</button>
        <button className="textlink" onClick={()=>go('docs')}>Ver expediente</button></div>
    </section>
    <section className="panel">
      <h3><FileCheck2/>Decisión humana</h3>
      {approved&&<p>Última versión aprobada · V{approved.id} por {approved.actions.at(-1).by}. Se conserva en el historial.</p>}
      {!locked&&<>
        {!canApprove&&<p className="warn">{dirty?'Guarda las verificaciones primero.':!r.best?'No se puede aprobar una propuesta fuera de límites.':'Completa los controles pendientes antes de aprobar.'}</p>}
        <div className="tools">
          {[['Aprobada','Aprobar propuesta'],['Consulta pendiente','Solicitar datos'],['Devuelta','Devolver para ajustes']].map(([id,label])=>
            <button className="soft" key={id} aria-pressed={id===action} disabled={dirty||id==='Aprobada'&&!canApprove}
              onClick={()=>{choose(id);comment(id==='Consulta pendiente'&&r.pending.length?'Solicito confirmar lo siguiente. '+r.pending.map(k=>checks[k]).join('. ')+'.':'')}}>{label}</button>)}
        </div>
        {action&&<form onSubmit={e=>{e.preventDefault();if(!dirty&&by.trim()&&(action!=='Aprobada'||canApprove)){decide({type:action,by:by.trim(),note:note.trim()});choose('');comment('')}}}>
          <div className="form-grid two"><label>Responsable<input required value={by} maxLength={64} onChange={e=>sign(e.target.value)} placeholder="Nombre o cargo"/></label>
            <label>{action==='Aprobada'?'Comentario opcional':'Solicitud o motivo'}<textarea rows={2} required={action!=='Aprobada'} maxLength={500} value={note} onChange={e=>comment(e.target.value)}/></label></div>
          <p>Registro local de demostración. No se envían consultas ni se emiten ofertas.</p>
          <button className="primary" disabled={dirty||!by.trim()||action!=='Aprobada'&&!note.trim()}>Confirmar decisión</button>
        </form>}
      </>}
      {current.actions.map((a,i)=><div key={i} className="agent-detail"><strong>{a.type} · {a.by}</strong><p>{date(a.at)} · V{current.id}</p>{a.note&&<p>{a.note}</p>}</div>)}
      <button className="textlink" onClick={()=>go('versions')}>Consultar historial</button>
    </section>
  </>
}
