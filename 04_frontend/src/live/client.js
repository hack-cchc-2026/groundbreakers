// Cliente del espacio de trabajo vivo (`/api/workspace`). Si la API no responde, la app usa la simulación local.
const root=(import.meta.env?.VITE_DOMINO_API_URL||'http://127.0.0.1:8000').replace(/\/$/,'')
export const base=root+'/api/workspace'

async function call(path,{method='GET',body,timeout=10000}={}){
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort(),timeout)
  try{
    const response=await fetch(base+path,{method,signal:controller.signal,
      ...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})})
    const data=await response.json().catch(()=>({}))
    if(!response.ok)throw new Error(data?.error?.message||'La API respondió '+response.status+'.')
    return data
  }finally{clearTimeout(timer)}
}

export const connect=()=>call('',{timeout:2500})
export const check=projectId=>call('/monitor/check',{method:'POST',body:{project_id:projectId??null}})
export const simulate=projectId=>call('/projects/'+encodeURIComponent(projectId)+'/monitor/simulate',{method:'POST'})
export const review=(projectId,description)=>call('/reviews',{method:'POST',body:{project_id:projectId,description}})
export const reviewStatus=id=>call('/reviews/'+encodeURIComponent(id))
export const paste=entry=>call('/inbox',{method:'POST',body:entry})

const names=['activity','case','review','inbox','notice','document','reset']
// Eventos en vivo. EventSource reconecta solo y retoma desde el último id recibido.
export function subscribe(handlers,cursor=0){
  const source=new EventSource(base+'/stream?after='+cursor)
  for(const name of names)source.addEventListener(name,event=>{
    try{handlers.current[name]?.(JSON.parse(event.data))}catch(error){console.error(error)}
  })
  source.onerror=()=>handlers.current.offline?.()
  source.onopen=()=>handlers.current.online?.()
  return ()=>source.close()
}
