import React,{useState,useEffect,useRef} from 'react'
import {Box, Check, Rotate3D} from 'lucide-react'
import * as T from 'three'
import {templates} from './projectData'
import {addModel} from './maquetas'
import './covers.css'

const settings={
  obra:['Edificio',14.2,4.34],clinica:['Clínica',10.9,1.42],
  casas:['Viviendas',10.2,1.0],puente:['Puente',12.2,1.64],
  bodega:['Bodega',11,1.01],torres:['Torres',12.4,2.65]
}

export function CoverModel({model}){
  const host=useRef(null)
  const controller=useRef()
  const [fallback,setFallback]=useState(false)
  useEffect(()=>{
    const el=host.current
    const surface=document.createElement('canvas')
    const gl=surface.getContext('webgl2',{antialias:true,alpha:true})
    if(!gl){setFallback(true);return}
    const renderer=new T.WebGLRenderer({canvas:surface,context:gl,alpha:true,antialias:true})
    renderer.setPixelRatio(Math.min(devicePixelRatio,2))
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.PCFShadowMap
    el.append(surface)
    const scene=new T.Scene(),camera=new T.OrthographicCamera(-7,7,7,-7,.1,100)
    const sun=new T.DirectionalLight(0xfff2dc,2.46),rim=new T.DirectionalLight(0xddecff,1.6)
    sun.position.set(-6,12,7);rim.position.set(3,7,-8)
    sun.castShadow=true
    sun.shadow.mapSize.set(1024,1024)
    Object.assign(sun.shadow.camera,{left:-10,right:10,bottom:-11,top:11,near:.2,far:35})
    sun.shadow.normalBias=.025;sun.shadow.bias=-.00008
    const root=new T.Group()
    scene.add(root,sun,rim,new T.HemisphereLight(0xfffcff,0x9bb8f5,1.8))
    let current,object,height,size,angle,drag,frame,last=0,paused=false,elapsed=0
    const motion=matchMedia('(prefers-reduced-motion: reduce)')
    function paint(){
      if(!object)return
      object.move?.(2+elapsed)
      camera.position.set(18*Math.sin(angle),height+8.2,18*Math.cos(angle))
      camera.lookAt(0,height,0)
      renderer.render(scene,camera)
    }
    function resize(){
      let w=el.clientWidth,h=el.clientHeight
      if(!w||!h||!object)return
      let s=Math.max(size,size*1.28*h/w)/2
      Object.assign(camera,{top:s,bottom:-s,left:-s*w/h,right:s*w/h})
      camera.updateProjectionMatrix()
      renderer.setSize(w,h,false)
      paint()
    }
    function animate(now){
      if(!paused&&!motion.matches&&!document.hidden&&now-last>32){
        let delta=Math.min(.07,(now-last)*.001)
        elapsed+=delta
        angle+=.13*delta*Math.cos(elapsed*.6)
        last=now
        paint()
      }
      frame=requestAnimationFrame(animate)
    }
    function stop(){drag=null}
    surface.onpointerdown=e=>{surface.setPointerCapture(e.pointerId);drag=e.clientX;paused=true}
    surface.onpointermove=e=>{
      if(drag===null||drag===undefined)return
      angle-=(e.clientX-drag)*.016;drag=e.clientX;paint()
    }
    surface.onlostpointercapture=stop
    surface.onwebglcontextlost=()=>{cancelAnimationFrame(frame);setFallback(true)}
    controller.current={
      select(key){
        if(current===key)return
        object?.dispose();root.clear()
        current=key;elapsed=0;paused=false
        object=addModel(root,key)
        size=settings[key][1];height=settings[key][2];angle=key==='puente'?-.54:.59
        resize()
      },
      rotate(d){paused=true;angle+=d;paint()}
    }
    const observer=new ResizeObserver(resize)
    observer.observe(el)
    frame=requestAnimationFrame(animate)
    return ()=>{
      controller.current=null
      cancelAnimationFrame(frame)
      observer.disconnect();object?.dispose();sun.shadow.dispose()
      surface.onwebglcontextlost=null;renderer.dispose();renderer.forceContextLoss();surface.remove()
    }
  },[])
  useEffect(()=>{controller.current?.select(model)},[model])
  return <div ref={host} className="cover-scene" tabIndex={fallback?undefined:0}
    style={{'--tint':templates[model].bg}} role="group" aria-label={'Maqueta 3D de '+settings[model][0]+(fallback?'':'. Gira con las flechas izquierda y derecha.')}
    onKeyDown={e=>{
      if(['ArrowLeft','ArrowRight'].includes(e.key)){
        e.preventDefault();controller.current?.rotate(e.key==='ArrowLeft'?-.25:.25)
      }
    }}>
    {fallback?<img src={templates[model].image} alt={settings[model][0]}/>:<span><Rotate3D size={16}/>Arrastra para girar</span>}
  </div>
}

export default function CoverPicker({value,select}){
  return <fieldset className="cover-picker">
    <legend><Box size={17}/> Maqueta 3D</legend>
    <CoverModel model={value}/>
    <div className="cover-grid">
      {Object.entries(templates).map(([id,t])=><button key={id} type="button" aria-pressed={value===id}
        style={{'--tint':t.bg}} onClick={()=>select(id)}>
        <img src={t.image} alt="" draggable="false"/><span>{settings[id][0]}</span>
        {value===id&&<Check size={16}/>}
      </button>)}
    </div>
  </fieldset>
}
