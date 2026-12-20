import React, { useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import * as T from 'three'
import { createSite } from './model'

export default function Scene() {
  const host = useRef(null)
  const controller = useRef(null)
  const [paused, setPaused] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [fallback,setFallback] = useState(false)

  useEffect(() => {
    const container = host.current
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2',{antialias:true,alpha:true})
    if (!gl) { setFallback(true); return }
    const renderer=new T.WebGLRenderer({ canvas, context:gl, alpha:true, antialias:true })
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.PCFShadowMap
    container.append(canvas)
    const scene=new T.Scene()
    const camera=new T.OrthographicCamera(-7,7,7,-7,.1,100)
    scene.add(new T.HemisphereLight(0xf5f9ff,0xadbffc,1.78))
    const sun=new T.DirectionalLight(0xfff3e4,2.32)
    sun.position.set(-4.9,12,6)
    sun.target.position.set(0,2,0)
    sun.castShadow=true
    Object.assign(sun.shadow.camera,{left:-9,right:9,top:10,bottom:-9,near:.5,far:35})
    sun.shadow.mapSize.set(1536,1536)
    sun.shadow.normalBias=.017
    sun.shadow.bias=-.00017
    sun.shadow.radius=3
    scene.add(sun,sun.target)
    const edge=new T.DirectionalLight(0xe2edff,1.28)
    edge.position.set(4,7,-6)
    scene.add(edge)
    const site=createSite(scene)
    let time=1.3, previous=0, frame=0
    let stopped=true
    function draw(){
      site.move(time)
      renderer.render(scene,camera)
    }
    function resize(){
      const {clientWidth:w,clientHeight:h}=container
      if(!w || !h) return
      const mobile=window.matchMedia('(max-width:760px)').matches
      const size=Math.max(mobile?13:13.35,(mobile?14.25:16.65)*w/h)
      camera.left=-size/2; camera.right=size/2
      camera.top=size*h/w/2; camera.bottom=-camera.top
      const target=new T.Vector3(0,3.85,0)
      camera.position.copy(target).add(new T.Vector3(10,8.2,15))
      camera.lookAt(target)
      camera.setViewOffset(w,h,0,mobile?-h*.035:-h*.052,w,h)
      camera.updateProjectionMatrix()
      renderer.setPixelRatio(Math.min(window.devicePixelRatio,2))
      renderer.setSize(w,h,false)
      draw()
    }
    function tick(now){
      if(now-previous>=1000/30-1) {
        if(previous) time+=Math.min(.09,(now-previous)*.001)
        previous=now
        draw()
      }
      frame=requestAnimationFrame(tick)
    }
    function sync(){
      cancelAnimationFrame(frame)
      previous=0
      if(!stopped&&!document.hidden) frame=requestAnimationFrame(tick)
    }
    controller.current=value=>{stopped=value;sync()}
    const observer=new ResizeObserver(resize)
    observer.observe(container)
    document.addEventListener('visibilitychange',sync)
    function lost(){setFallback(true);stopped=true;sync()}
    canvas.addEventListener('webglcontextlost',lost)
    resize()
    return ()=>{
      document.removeEventListener('visibilitychange',sync)
      canvas.removeEventListener('webglcontextlost',lost)
      cancelAnimationFrame(frame)
      observer.disconnect()
      site.dispose()
      sun.shadow.dispose()
      renderer.dispose()
      canvas.remove()
    }
  },[])
  useEffect(()=>{controller.current?.(paused)}, [paused])
  return <>
    <div className="grid" aria-hidden="true"/>
    <div className="stage" ref={host} role="img" aria-label="Maqueta tridimensional de una obra con una grúa torre levantando vigas">
      {fallback && <img src="/obra.webp" alt="" />}
    </div>
    {!fallback && <button type="button" className="pause" aria-label={paused?'Reproducir animación':'Pausar animación'}
      onClick={()=>setPaused(p=>!p)}>{paused?<Play size={16} fill="currentColor"/>:<Pause size={16} fill="currentColor"/>}</button>}
  </>
}
