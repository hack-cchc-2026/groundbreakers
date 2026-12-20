import React,{useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react'

const reducedMotionQuery='(prefers-reduced-motion: reduce)'
export const prefersReducedMotion=()=>typeof window==='undefined'||window.matchMedia(reducedMotionQuery).matches

// Cifra que cuenta hasta su valor (y de un valor al siguiente cuando cambia).
export function useCountUp(value,duration=700){
  const [shown,setShown]=useState(()=>prefersReducedMotion()||!Number.isFinite(value)?value:0)
  const from=useRef(shown)
  useEffect(()=>{
    const preference=window.matchMedia(reducedMotionQuery)
    if(preference.matches||!Number.isFinite(value)||!Number.isFinite(from.current)||from.current===value){
      from.current=value
      setShown(value)
      return
    }
    const start=performance.now(),base=from.current
    let frame
    const tick=now=>{
      const t=Math.min(1,(now-start)/duration),ease=1-Math.pow(1-t,3)
      const next=base+(value-base)*ease
      setShown(next);from.current=next
      if(t<1)frame=requestAnimationFrame(tick)
    }
    const finish=()=>{
      if(!preference.matches)return
      cancelAnimationFrame(frame)
      from.current=value
      setShown(value)
    }
    frame=requestAnimationFrame(tick)
    preference.addEventListener('change',finish)
    return ()=>{
      cancelAnimationFrame(frame)
      preference.removeEventListener('change',finish)
    }
  },[value,duration])
  return shown
}

export function CountUp({value,format=n=>Math.round(n)}){
  const shown=useCountUp(value)
  return <><span aria-hidden="true">{format(shown)}</span><span className="motion-sr-only">{format(value)}</span></>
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

// Indicador que se desliza hasta el elemento activo de un grupo (pestañas, barra lateral).
// Escribe --ink-x/--ink-y/--ink-w/--ink-h en el contenedor; el CSS dibuja la marca con ::before o ::after.
export function useInk(active='[aria-pressed=true],[aria-current]'){
  const ref=useRef(null)
  const place=useCallback(box=>{
    const el=box.querySelector(active)
    if(!el||el.offsetParent!==box){
      delete box.dataset.ink
      return
    }
    const values={'--ink-x':el.offsetLeft+'px','--ink-y':el.offsetTop+'px','--ink-w':el.offsetWidth+'px','--ink-h':el.offsetHeight+'px'}
    for(const [k,v] of Object.entries(values))if(box.style.getPropertyValue(k)!==v)box.style.setProperty(k,v)
    box.dataset.ink='on'
  },[active])
  useLayoutEffect(()=>{if(ref.current)place(ref.current)})
  return useCallback(box=>{
    if(!box)return
    ref.current=box
    const watch=new ResizeObserver(()=>place(box))
    watch.observe(box)
    for(const button of box.querySelectorAll('button'))watch.observe(button)
    return ()=>{
      watch.disconnect()
      ref.current=null
    }
  },[place])
}
