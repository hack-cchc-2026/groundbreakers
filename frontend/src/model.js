import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const white = 0xf9fbff, slab = 0xe1e8fa, navy = 0x263962, dark = 0x172846
const blue = 0x3d66df, steel = 0x859bc9, orange = 0xff7014, gold = 0xff981c
const glass = [0x587cbd, 0x719cde, 0x89b6f1, 0x749ee1]
const up = new T.Vector3(0,1,0)

// Each rigid part shares its own batch of primitives. The jib and load
// can move independently without rebuilding hundreds of mesh transforms.
export function createSite(scene) {
  const cube = new T.BoxGeometry(1,1,1)
  const soft = new RoundedBoxGeometry(1,1,1,2,.055)
  const cyl = new T.CylinderGeometry(1,1,1,14)
  const cone = new T.CylinderGeometry(.2,1,1,12)
  const ball = new T.SphereGeometry(1,20,14)
  const surface = new T.MeshStandardMaterial({roughness:.69})
  const batches = new Map()
  const group = (parent,x=0,y=0,z=0) => {
    const g = new T.Group()
    parent.add(g)
    g.position.set(x,y,z)
    return g
  }
  const island = group(scene)
  const part = (parent, geometry, color, x,y,z,w,h,d, rotation) => {
    if (!batches.has(parent)) batches.set(parent,new Map())
    const parts = batches.get(parent)
    if(!parts.has(geometry)) parts.set(geometry,[])
    const q = rotation ?? new T.Quaternion()
    parts.get(geometry).push({
      matrix:new T.Matrix4().compose(new T.Vector3(x,y,z),q,new T.Vector3(w,h,d)),
      color:new T.Color(color)
    })
  }
  const box = (g,c,x,y,z,w,h,d,round=false) => part(g,round?soft:cube,c,x,y,z,w,h,d)
  function beam(g,c,a,b,r) {
    const v=new T.Vector3(...a), u=new T.Vector3(...b)
    const center=v.clone().lerp(u,.5)
    const length=v.distanceTo(u)
    part(g,cyl,c,...center.toArray(),r,length,r,new T.Quaternion().setFromUnitVectors(up,u.sub(v).normalize()))
  }

  // Contact shadows under the base and small construction materials.
  const pen=document.createElement('canvas')
  pen.width=pen.height=128
  const ctx=pen.getContext('2d')
  const grad=ctx.createRadialGradient(64,64,0,64,64,64)
  grad.addColorStop(0,'rgba(26,47,111,.95)')
  grad.addColorStop(.46,'rgba(26,47,111,.55)')
  grad.addColorStop(1,'rgba(26,47,111,0)')
  ctx.fillStyle=grad; ctx.fillRect(0,0,128,128)
  const texture=new T.CanvasTexture(pen)
  texture.colorSpace=T.SRGBColorSpace
  const plane=new T.PlaneGeometry(1,1)
  const shadows=[]
  function shade(parent,x,y,z,w,d,opacity=.42){
    const mat=new T.MeshBasicMaterial({map:texture,transparent:true,opacity,depthWrite:false})
    shadows.push(mat)
    const s=new T.Mesh(plane,mat)
    s.position.set(x,y,z); s.scale.set(w,d,1); s.rotation.x=-Math.PI/2
    parent.add(s)
  }
  shade(island,.1,-.58,.2,16,13,.49)
  shade(island,0,-.51,0,13,10.9,.47)
  box(island,0x879fda,0,-.34,0,9.25,.24,7.5,true)
  box(island,slab,0,-.135,0,9.4,.25,7.66,true)
  box(island,white,0,-.023,0,9.3,.046,7.55)
  for(let i=-3;i<=3;i++) box(island,0xc9d7f2,i*1.22,.001,0,.013,.005,7.52)
  for(let i=-2;i<=2;i++) box(island,0xc9d7f2,0,.001,i*1.3,9.26,.005,.013)
  // Structure, stair core, recessed glazing, mullions and slab edges.
  const building=group(island,.91,0,-.28)
  box(building,0xa3b6d7,0,.11,0,5.16,.22,4.5)
  box(building,white,0,.25,0,5.25,.12,4.55)
  box(building,0x93a9cb,-.77,2.66,-.55,1.58,4.84,1.96)
  box(building,slab,-.77,5.095,-.55,1.61,.08,2)
  for(let i=0;i<4;i++){
    const y=.31+i*1.1
    const mid=y+.48
    box(building,white,0,y+1.02,0,5,.16,4.31)
    box(building,0x9daed2,0,y+.928,0,4.96,.04,4.27)
    box(building,0xb6c6e1,0,y+.913,0,4.65,.09,3.93)
    for(const x of [-2.25,-.75,.75,2.25]){
      for(const z of [-1.91,0,1.91]){
        box(building,white,x,mid,z,.19,.98,.19)
        box(building,slab,x,y+.835,z,.23,.18,.23)
        shade(building,x,y+.006,z,.87,.73)
      }
    }
    if(i<3) {
      for(const side of [-1,1]) {
        for(let j=0;j<9;j++){
          if(i===2 && j>4 && side===1) continue
          const x=-2+j*.5
          box(building,glass[(j+i)%4],x,mid,side*1.81,.49,.9,.05)
          box(building,navy,x-.25,mid,side*1.83,.037,.92,.072)
          box(building,navy,x,y+.743,side*1.84,.5,.038,.03)
        }
        for(let j=0;j<8;j++){
          if(i===2 && j>=3 && side===1) continue
          const z=-1.66+j*.475
          box(building,glass[(j+1)%3],side*2.13,mid,z,.066,.92,.47)
          box(building,navy,side*2.16,mid,z-.227,.08,.92,.04)
          box(building,navy,side*2.17,y+.743,z,.03,.038,.49)
        }
      }
    }
    if(i>=2) {
      for(const z of [-2.09,2.09]){
        let x0=i===2 ? .15:-2.45
        for(let j=x0;j<2.51;j+=.77) box(building,orange,j,y+.23,z,.034,.46,.034)
        for(const yy of [.24,.45]) box(building,gold,(x0+2.45)/2,y+yy,z,2.45-x0,.032,.03)
      }
      for (const z of [-2,-1.2,-.4,.4,1.2,2]) box(building,orange,2.45,y+.23,z,.034,.46,.034)
      for(const yy of [.24,.45]) box(building,gold,2.45,y+yy,0,.034,.032,4.23)
    }
  }
  // The unfinished top floor and its starter bars.
  for(const x of [-2.25,-.75,.75,2.25]) for(const z of [-1.91,0,1.91]){
    const h=z<0?.76:.39
    box(building,slab,x,4.71+h/2,z,.19,h,.19)
    for (const dx of [-.064,.064]) for(const dz of [-.06,.06])
      box(building,navy,x+dx,4.71+h+.145,z+dz,.018,.32,.018)
    shade(building,x,4.714,z,.7,.6)
  }
  for(const z of [-2.09,2.09]){
    for(let i=0;i<=7;i++) box(building,orange,-2.43+.69*i,4.93,z,.032,.47,.032)
    for(const yy of [4.94,5.16]) box(building,gold,0,yy,z,4.9,.034,.034)
  }
  const stacks=(g,x,y,z,d=1.12)=>{
    shade(g,x,y+.01,z,d*1.8,1.12)
    for(let i=0;i<5;i++) box(g,i%2?0xdf8744:0xffbd6b,x,y+.044+i*.081,z,d,.078,.53)
    for(const s of [-1,1]) box(g,navy,x+s*d*.29,y+.2,z,.046,.42,.54)
  }
  stacks(building,1.45,4.714,-1.15)
  stacks(island,1.4,.01,2.7,1.74)
  stacks(island,-2.8,.01,-2.76)
  // A small site office and pipes.
  const office=group(island,-2.61,0,1.94)
  box(office,blue,0,.48,0,1.96,.93,.98,true)
  box(office,white,0,.972,0,2.03,.09,1.05,true)
  for(let i=0;i<14;i++) box(office,0x284ab3,-.88+i*.136,.48,.484,.029,.85,.024)
  for(const x of [-.38,.45]){
    box(office,white,x,.57,.5,.57,.43,.034)
    box(office,navy,x,.57,.52,.495,.353,.026)
    box(office,white,x,.57,.544,.03,.357,.016)
  }
  box(office,white,.99,.42,.0,.03,.82,.45)
  for(let i=0;i<6;i++){
    const x=3.91+(i%3)*.21-.21,y=.11+Math.floor(i/3)*.2
    beam(island,steel,[x,y,-.88],[x,y,1.16],.098)
    beam(island,dark,[x,y,1.16],[x,y,1.172],.071)
  }
  // Barriers, traffic cones and perimeter landscaping.
  for(const [x,z] of [[-3.08,3.24],[-1.17,3.24],[3.21,3.24]]){
    for(const s of [-1,1]) {
      box(island,navy,x+s*.54,.048,z,.19,.095,.33)
      box(island,steel,x+s*.54,.21,z,.065,.39,.064)
    }
    box(island,white,x,.35,z,1.48,.23,.09)
    for(let i=-2;i<=2;i++) part(island,cube,orange,x+i*.286,.35,z+.05,.15,.227,.013,new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),-.4))
  }
  for(const [x,z] of [[-.25,2.6],[.2,3.04],[3.8,1.69],[-4,1.16],[-.9,2.33]]){
    box(island,dark,x,.03,z,.24,.055,.24)
    part(island,cone,orange,x,.2,z,.105,.31,.105)
    part(island,cyl,white,x,.225,z,.064,.05,.064)
  }
  for(const [x,z,h] of [[-4.12,-2.33,1.65],[-3.46,-1.64,1.1],[3.95,-2.84,1.55],[4.08,-1.94,1.03],[-4.12,2.26,1.01]]){
    beam(island,navy,[x,0,z],[x,h*.8,z],.05)
    shade(island,x,.009,z,1.38,1.1,.5)
    part(island,ball,0x388178,x,h*.68,z,.29*h,.42*h,.28*h)
    part(island,ball,0x4bb399,x-.12,h*.86,z,.238*h,.32*h,.216*h)
  }

  // Tower crane with braced mast, slewing ring, truss jib and moving trolley.
  const tower=group(island,-3.1,0,.03)
  box(tower,steel,0,.2,0,1.43,.4,1.43,true)
  box(tower,navy,0,.39,0,1.22,.16,1.22)
  const a=.345
  for(const s of [-1,1]) for(const t of [-1,1]) {
    box(tower,orange,s*a,4.25,t*a,.098,7.82,.098)
    box(tower,gold,s*a,.64,t*a,.16,.36,.16)
  }
  for(let i=0;i<11;i++){
    const y=.52+i*.685
    for(const s of [-1,1]){
      const f=i%2?1:-1
      beam(tower,gold,[a*s,y,a*f],[a*s,y+.685,-a*f],.047)
      beam(tower,orange,[a*f,y,a*s],[-a*f,y+.685,a*s],.046)
      box(tower,orange,0,y,s*a,.75,.057,.065)
      box(tower,gold,s*a,y,0,.065,.057,.75)
    }
  }
  box(tower,gold,0,8.1,0,1.14,.17,1.14)
  part(tower,cyl,navy,0,8.28,0,.52,.24,.52)
  const jib=group(tower,0,8.42)
  box(jib,orange,0,.04,0,1.12,.26,1.16)
  box(jib,white,.49,.34,.55,.72,.96,.62,true)
  box(jib,navy,.49,.43,.55,.742,.631,.644,true)
  box(jib,0x6687bb,.5,.447,.88,.585,.48,.013)
  box(jib,white,.5,.43,.9,.045,.575,.038)
  box(jib,orange,.49,.864,.55,.79,.1,.68)
  for(const s of [-1,1]){
    box(jib,gold,2.28,.134,s*.237,8.87,.092,.084)
    for(let j=0;j<22;j++){
      const x=-2.15+j*.402
      beam(jib,orange,[x,j%2?.575:.15,j%2?0:s*.237],[x+.402,j%2?.15:.575,j%2?s*.237:0],.041)
    }
    for(const k of [-1,1]) beam(jib,gold,[s*.39,.21,k*.31],[.06,2.02,k*.098],.055)
    for(const end of [-2.04,3.2,6.31]) beam(jib,navy,[.06,1.98,s*.1],[end,.228,s*.21],.018)
  }
  box(jib,orange,2.28,.586,0,8.89,.081,.08)
  box(jib,orange,.057,2.05,0,.22,.172,.29)
  box(jib,white,.057,2.173,0,.12,.1,.134)
  box(jib,orange,-1.49,.17,0,1.33,.208,.92)
  for(let j=0;j<3;j++)box(jib,j===1?steel:navy,-1.98+j*.295,-.165,0,.263,.78,.816,true)
  box(jib,white,-1.059,.434,0,.64,.49,.691,true)
  const runner=group(jib,5.25,.04,0)
  box(runner,navy,0,-.02,0,.47,.21,.63)
  const rope=group(runner)
  for (const z of [-.097,.097]) box(rope,dark,0,-.5,z,.026,1,.026)
  const load=group(runner)
  box(load,orange,0,-.052,0,.28,.292,.325,true)
  box(load,navy,0,-.178,0,.203,.141,.231)
  for(const s of [-1,1]) for(const t of [-1,1])
    beam(load,navy,[0,-.19,0],[s*1.039,-.914,t*.33],.018)
  for(let i=0;i<3;i++){
    box(load,i%2===0?orange:gold,0,-.963-i*.113,0,2.58,.107,.72)
  }
  for(const s of [-1,1])box(load,dark,s*1.034,-1.073,0,.072,.366,.735)

  for (const [parent,byShape] of batches) for (const [geometry,items] of byShape){
    const mesh=new T.InstancedMesh(geometry,surface,items.length)
    items.forEach(({matrix,color},i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)})
    mesh.castShadow=mesh.receiveShadow=true
    parent.add(mesh)
  }
  batches.clear()
  return {
    move(t){
      island.rotation.y=.059*Math.sin(.25*t)
      jib.rotation.y=.29+.18*Math.sin(.46*t)
      runner.position.x=5.25+.61*Math.sin(.46*t-.24)
      const drop=.63+.62*(.5+.5*Math.cos(.92*t))
      rope.scale.y=drop
      load.position.y=-drop
    },
    dispose(){
      island.traverse(o=>{if(o.isInstancedMesh) o.dispose()})
      for(const thing of [texture,plane,...shadows,surface,cube,soft,cyl,cone,ball]) thing.dispose()
    }
  }
}
