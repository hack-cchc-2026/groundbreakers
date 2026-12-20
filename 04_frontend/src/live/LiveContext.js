import {createContext,useContext,useEffect,useState} from 'react'
import {connect} from './client.js'

// live es null en la simulación local; con la API trae modo, cadencia de la bandeja y actividad del agente.
export const LiveContext=createContext(null)
export const useLive=()=>useContext(LiveContext)

export function useWorkspace(){
  const [state,setState]=useState({status:'connecting'})
  useEffect(()=>{
    let alive=true
    connect().then(snapshot=>alive&&setState({status:'live',snapshot}))
      .catch(()=>alive&&setState({status:'local'}))
    return ()=>{alive=false}
  },[])
  return state
}

export const providers={mistral:'Mistral',openrouter:'OpenRouter'}
export const sources={replay:'respuesta grabada',live:'en vivo',deterministic:'sin modelo'}
export function agentLine(agent){
  if(!agent)return ''
  if(agent.status!=='ok')return 'El agente no respondió: revisión con reglas locales'
  return [providers[agent.provider]||agent.provider,agent.model,sources[agent.source]].filter(Boolean).join(' · ')
}

// Actualiza un estado con la versión del servidor y conserva lo que el usuario cambió en este navegador.
// `removed`: obras que se eliminaron en este navegador; no vuelven con la sincronización.
export function mergeProjects(local,server,removed=[]){
  const known=new Map(local.map(p=>[p.id,p]))
  server=server.filter(p=>!removed.includes(p.id))
  const fresh=server.map(p=>{
    const mine=known.get(p.id)
    if(!mine)return p
    // Si la obra ya tiene versiones editadas aquí, su nombre, ubicación y etapa son los de esa edición.
      const own=['favorite','cover','versions','projectFiles','driveBudget','driveHistory',
        ...(mine.projectFiles?['documents']:[]),...(mine.driveBudget?['ficha']:[]),
        ...(mine.versions?.length>1?['name','location','stage']:[])]
    return {...p,...Object.fromEntries(own.filter(k=>k in mine).map(k=>[k,mine[k]]))}
  })
  return [...local.filter(p=>!server.some(s=>s.id===p.id)),...fresh]
}
