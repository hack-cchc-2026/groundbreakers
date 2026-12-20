import React, {useEffect, useRef, useState} from 'react'
import {ChevronLeft, ChevronRight, RotateCcw} from 'lucide-react'
import * as THREE from 'three'

export default function TableScene({roles, active, recent, selected}) {
  const host = useRef(null)
  const selection = useRef({active: [], recent: []})
  const [angle, setAngle] = useState(0)
  const [fallback, setFallback] = useState(false)
  useEffect(() => {
    selection.current = {active: active.split('|').filter(Boolean), recent: recent.split('|').filter(Boolean), selected, angle}
  }, [active, recent, selected, angle])

  useEffect(() => {
    const container = host.current
    let renderer
    try {
      renderer = new THREE.WebGLRenderer({alpha: true, antialias: true})
    } catch {
      setFallback(true)
      return
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75))
    renderer.shadowMap.enabled = true
    const canvas = renderer.domElement
    container.append(canvas)

    const scene = new THREE.Scene()
    const camera = new THREE.OrthographicCamera(-5, 5, 5, -5, .1, 60)
    camera.position.set(7, 8, 10)
    camera.lookAt(0, .7, 0)
    scene.add(new THREE.HemisphereLight('#f1f5ff', '#313663', 2.15))
    const sun = new THREE.DirectionalLight('#fff1db', 2.55)
    sun.position.set(-3, 9, 5)
    sun.castShadow = true
    sun.shadow.mapSize.set(1024, 1024)
    sun.shadow.normalBias = .026
    scene.add(sun)
    const fill = new THREE.DirectionalLight('#859dff', 1.4)
    fill.position.set(3, 4, -6)
    scene.add(fill)

    function mesh(parent, geometry, color, x, y, z, lit = true) {
      const material = lit ? new THREE.MeshStandardMaterial({color, roughness: .69}) :
        new THREE.MeshBasicMaterial({color})
      const object = new THREE.Mesh(geometry, material)
      object.position.set(x, y, z)
      object.castShadow = lit
      object.receiveShadow = lit
      parent.add(object)
      return object
    }
    const box = (parent, color, x, y, z, width, height, depth, lit) =>
      mesh(parent, new THREE.BoxGeometry(width, height, depth), color, x, y, z, lit)
    const disk = (parent, color, x, y, z, radius, height, sides = 48) =>
      mesh(parent, new THREE.CylinderGeometry(radius, radius, height, sides), color, x, y, z)
    const orb = (parent, color, x, y, z, radius) =>
      mesh(parent, new THREE.SphereGeometry(radius, 20, 14), color, x, y, z)

    disk(scene, '#293755', 0, -.13, 0, 3.94, .19, 64)
    disk(scene, '#34466b', 0, -.025, 0, 3.88, .04, 64)
    const trim = mesh(scene, new THREE.TorusGeometry(3.62, .014, 8, 80), '#637da5', 0, .005, 0, false)
    trim.rotation.x = Math.PI / 2
    disk(scene, '#1f2e50', 0, .1, 0, .85, .20, 12)
    disk(scene, '#485b82', 0, .58, 0, .48, .84, 12)
    disk(scene, '#394867', 0, 1.04, 0, 1.94, .20)
    disk(scene, '#d8e4f6', 0, 1.17, 0, 1.92, .09)
    disk(scene, '#91a6cd', 0, 1.23, 0, .75, .04)
    box(scene, '#7eb9f0', 0, 1.38, 0, .58, .26, .48)
    box(scene, '#c9e8ff', 0, 1.58, 0, .4, .14, .36)
    box(scene, '#6887b1', 0, 1.34, .39, 1.16, .14, .06)
    box(scene, '#6887b1', -.39, 1.34, 0, .06, .14, .70)

    const figures = roles.map(({name, color}, i) => {
      const angle = (i / roles.length) * Math.PI * 2 + .15
      const seat = new THREE.Group()
      seat.position.set(Math.cos(angle) * 2.72, 0, Math.sin(angle) * 2.72)
      seat.rotation.y = -angle - Math.PI / 2
      scene.add(seat)

      disk(seat, '#273558', 0, .045, 0, .52, .08)
      disk(seat, '#52658d', 0, .37, 0, .17, .60)
      box(seat, '#384b75', 0, .64, 0, .75, .16, .67)
      box(seat, '#384b75', 0, .95, -.35, .69, .62, .13)
      box(seat, '#c7d3eb', 0, .96, 0, .57, .52, .47)
      box(seat, color, 0, 1.04, .249, .38, .11, .045)
      for (const side of [-1, 1]) {
        orb(seat, color, side * .35, 1.06, .05, .12)
        box(seat, '#afbedb', side * .35, 1.00, .23, .16, .15, .30)
        box(seat, '#899fc5', side * .16, .57, .30, .17, .14, .38)
      }

      const head = new THREE.Group()
      seat.add(head)
      head.position.set(0, 1.22, 0)
      box(head, '#e6eefc', 0, .28, .03, .64, .48, .50)
      box(head, '#203454', 0, .27, .291, .53, .24, .035)
      for (const x of [-.12, .12]) box(head, color, x, .28, .317, .075, .08, .02, false)
      box(head, '#afbedb', 0, .56, .02, .038, .16, .04)
      orb(head, color, 0, .65, .02, .06)

      box(seat, '#354d76', 0, 1.25, 1.18, .63, .06, .44)
      const display = box(seat, '#587399', 0, 1.45, 1.37, .63, .37, .045, false)
      display.rotation.x = -.16
      const indicator = mesh(seat, new THREE.TorusGeometry(.49, .025, 8, 36), color, 0, .10, 0, false)
      indicator.rotation.x = Math.PI / 2
      indicator.material.transparent = true
      indicator.visible = false
      return {name, color, head, display, indicator}
    })

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let last = -Infinity
    let renderedSelection = null
    let resized = true
    let rotation = 0
    function draw(now) {
      if (document.hidden || now - last < 1000 / 30) return
      const state = selection.current
      const delta = (state.angle ?? 0) - rotation
      const turning = Math.abs(delta) > .002
      if (!resized && state === renderedSelection && !turning && (!state.active.length || motion.matches)) return
      rotation += turning && !motion.matches ? delta * .22 : delta
      const azimuth = Math.atan2(7, 10) + rotation
      camera.position.set(Math.hypot(7, 10) * Math.sin(azimuth), 8, Math.hypot(7, 10) * Math.cos(azimuth))
      camera.lookAt(0, .7, 0)
      last = now
      resized = false
      renderedSelection = state
      figures.forEach(({name, color, head, display, indicator}, i) => {
        const working = state.active.includes(name)
        head.rotation.x = working && !motion.matches ? .15 + .13 * Math.sin(now / 215 + i) : .03
        display.material.color.set(working ? color : '#587399')
        const focused = state.selected === name
        indicator.visible = focused || working || state.recent.includes(name)
        indicator.material.opacity = focused || working ? 1 : .55
        indicator.scale.setScalar(focused ? 1.2 : 1)
      })
      renderer.render(scene, camera)
    }
    function resize() {
      const {clientWidth: width, clientHeight: height} = container
      if (!width || !height) return
      const aspect = width / height
      const span = Math.max(6.3, 8.6 / aspect)
      Object.assign(camera, {left: -span * aspect / 2, right: span * aspect / 2, top: span / 2, bottom: -span / 2})
      camera.updateProjectionMatrix()
      renderer.setSize(width, height, false)
      resized = true
    }
    function lost() {
      renderer.setAnimationLoop(null)
      setFallback(true)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(container)
    canvas.addEventListener('webglcontextlost', lost)
    resize()
    renderer.setAnimationLoop(draw)

    return () => {
      observer.disconnect()
      canvas.removeEventListener('webglcontextlost', lost)
      renderer.setAnimationLoop(null)
      scene.traverse(object => {
        if (!object.isMesh) return
        object.geometry.dispose()
        object.material.dispose()
      })
      sun.shadow.dispose()
      renderer.dispose()
      canvas.remove()
    }
  }, [roles])

  return <div className="coordination-viewport">
    <div className="coordination-scene" ref={host} role={fallback ? undefined : 'img'}
      aria-label={fallback ? undefined : 'Mesa tridimensional con cinco subagentes y una maqueta del proyecto'}>
      {fallback && <div className="coordination-scene-fallback" role="status">Vista 3D no disponible. Puedes explorar la actividad desde la lista de subagentes.</div>}
    </div>
    {!fallback && <div className="coordination-camera" role="group" aria-label="Controles de la vista 3D">
      <button type="button" aria-label="Girar a la izquierda" title="Girar a la izquierda" onClick={() => setAngle(value => value - Math.PI / 4)}><ChevronLeft size={20}/></button>
      <button type="button" aria-label="Restablecer la vista 3D" title="Restablecer la vista 3D"
        onClick={() => setAngle(value => Math.round(value / (2 * Math.PI)) * 2 * Math.PI)}><RotateCcw size={17}/></button>
      <button type="button" aria-label="Girar a la derecha" title="Girar a la derecha" onClick={() => setAngle(value => value + Math.PI / 4)}><ChevronRight size={20}/></button>
    </div>}
  </div>
}
