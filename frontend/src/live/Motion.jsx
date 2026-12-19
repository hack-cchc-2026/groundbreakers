import React,{useEffect,useRef,useState} from 'react'

const still=()=>typeof window==='undefined'||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// Cifra que cuenta hasta su valor (y de un valor al siguiente cuando cambia).
export function useCountUp(value,duration=700){
  const [shown,setShown]=useState(()=>still()?value:0)
  const from=useRef(shown)
  useEffect(()=>{
    if(still()||typeof value!=='number'){setShown(value);return}
    const start=performance.now(),base=from.current
    let frame
    const tick=now=>{
      const t=Math.min(1,(now-start)/duration),ease=1-Math.pow(1-t,3)
      const next=base+(value-base)*ease
      setShown(next);from.current=next
      if(t<1)frame=requestAnimationFrame(tick)
    }
    frame=requestAnimationFrame(tick)
    return ()=>cancelAnimationFrame(frame)
  },[value,duration])
  return shown
}

export function CountUp({value,format=n=>Math.round(n)}){
  return <>{format(useCountUp(value))}</>
}

// Mini gráfico de línea: una serie por versión, con una línea de referencia opcional.
export function Sparkline({values,floor,width=220,height=56,label,format=String}){
  if(values.length<2)return null
  const all=floor==null?values:[...values,floor]
  const min=Math.min(...all),max=Math.max(...all),span=max-min||1,pad=6
  const x=i=>pad+i*(width-2*pad)/(values.length-1)
  const y=v=>height-pad-(v-min)*(height-2*pad)/span
  const path=values.map((v,i)=>(i?'L':'M')+x(i).toFixed(1)+' '+y(v).toFixed(1)).join(' ')
  return <svg className="sparkline" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label+': '+values.map(format).join(', ')}>
    {floor!=null&&<line className="spark-floor" x1={pad} x2={width-pad} y1={y(floor)} y2={y(floor)}/>}
    <path className="spark-line" d={path} pathLength="1"/>
    {values.map((v,i)=><circle key={i} className={i===values.length-1?'spark-last':'spark-dot'} cx={x(i)} cy={y(v)} r={i===values.length-1?4:2.6}>
      <title>{'V'+(i+1)+' · '+format(v)}</title></circle>)}
  </svg>
}

// Escape cierra solo el panel abierto (no la obra), esté donde esté el foco.
export function useEscape(open,close){
  const latest=useRef(close)
  latest.current=close
  useEffect(()=>{
    if(!open)return
    const key=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();latest.current()}}
    window.addEventListener('keydown',key,true)
    return ()=>window.removeEventListener('keydown',key,true)
  },[open])
}
