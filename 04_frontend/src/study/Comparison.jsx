import React,{useState} from 'react'
import {FolderOpen,ArrowUpRight,Boxes,PencilLine,ClipboardCheck,GitCompareArrows} from 'lucide-react'
import {numberOf,outcomes,ownOption} from '../caseReview'
import {caseOptions,designCase,subject,noticeSource} from './provenance'
import './comparison.css'

export default function Comparison({p,items,comparison,setComparison,openCase,openNotice,notices,go,children}){
  const design=designCase(p,items)
  const [responses,toggle]=useState(false)
  const item=items.find(c=>c.id===comparison&&!c.deliveryId)||design
  const showDesigns=item===design
  const notice=item?.noticeId&&notices.find(n=>n.id===item.noticeId)
  const id=item?.id??'project'
  return <>
    <div className="origin-bar">
      <FolderOpen size={20}/>
      <label>Origen de las alternativas
        <select value={id} onChange={e=>{setComparison(Number(e.target.value)||null);toggle(false)}}>
          {!design&&<option value="project">Propuestas del proyecto</option>}
          {items.filter(c=>!c.deliveryId).map(c=><option value={c.id} key={c.id}>{numberOf(c.id)} · {subject(c)}</option>)}
        </select>
      </label>
      {item&&<button className="textlink" onClick={()=>openCase(item.id)}>Ver caso <ArrowUpRight size={16}/></button>}
    </div>
    {notice&&<button className="textlink notice-reference" onClick={()=>openNotice(notice.id)}>{notice.title} · {noticeSource(notice)} <ArrowUpRight size={16}/></button>}
    {showDesigns&&item&&<div className="compare-tabs" role="group" aria-label="Tipo de alternativa">
      <button aria-pressed={!responses} onClick={()=>toggle(false)}><Boxes size={17}/>Diseños de ampliación</button>
      <button aria-pressed={responses} onClick={()=>toggle(true)}><GitCompareArrows size={17}/>Respuestas del caso</button>
    </div>}
    {showDesigns&&!responses?children:item.pending?
      <section className="panel" role="status"><h3>Mesa de revisión</h3><p>Las alternativas aparecerán al terminar la revisión del caso.</p></section>:
      <Responses key={id} {...{item,notice,openCase,p}} report={()=>go('caseReport',item.id)}/>}
  </>
}

function Responses({item,notice,openCase,report,p}){
  const [index,select]=useState(0)
  const options=caseOptions(item,notice,p)
  const opt=options[index]
  const choose=option=>openCase(item.id,option)
  return <>
    <div className="intro-line">
      <p>{numberOf(item.id)} · {item.closed?'Cerrado':'Abierto'} · {item.report.topic}</p>
      <button className="soft" onClick={()=>choose(item.auto?{action:'custom',title:'Proponer una corrección diferente'}:ownOption(item.description))}><PencilLine size={16}/>Proponer otra alternativa</button>
    </div>
    <section className="panel comparison-list">
      <h3><GitCompareArrows/>Comparar alternativas</h3>
      <div className="study-scroll"><table>
        <thead><tr>{['Propuesta','Origen','Costo','Plazo','Aprobación'].map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{options.map((o,i)=><tr className={index===i?'changed':''} key={i} onClick={()=>select(i)}>
          <th><button className="textlink" aria-pressed={index===i} onClick={()=>select(i)}>{String.fromCharCode(65+i)} · {o.title}</button>{o.revision&&<small>{o.revision}</small>}</th>
          <td>{o.author}</td><td>{o.cost}</td><td>{o.time}</td><td>{o.status}</td>
        </tr>)}</tbody>
      </table></div>
    </section>
    <section className="panel">
      <div className="intro-line"><h3>{String.fromCharCode(65+index)} · {opt.title}</h3>
        <span className={'pill '+(opt.approval?'green':'amber')}>{opt.status}</span></div>
      <p>{opt.detail}</p>
      <div className="evidence">
        <div><small>Propuesta de {opt.author}</small>{opt.revision?opt.report.reason:item.report.reason}</div>
        <div><small>Antecedentes</small>{opt.source}</div>
        <div><small>Revisión técnica</small>{opt.technical}</div>
      </div>
      {!opt.revision&&!opt.action&&<p><b>Simulación · {outcomes[opt.report.status]}</b> · {opt.report.reason}</p>}
      <div className="tools">
        <button className="primary" onClick={()=>choose(opt)}>{opt.action?'Abrir en el caso':opt.revision?'Revisar propuesta':'Evaluar en el caso'}</button>
        <button className="soft" onClick={report}><ClipboardCheck size={16}/>Informe del caso</button>
      </div>
    </section>
  </>
}
