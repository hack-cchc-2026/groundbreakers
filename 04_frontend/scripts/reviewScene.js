// Original 3D scene used to render the compact review animation.
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

export function reviewScene(canvas){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true})
  renderer.setSize(1024,608)
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  const scene=new T.Scene()
  const camera=new T.OrthographicCamera(-3.53,3.53,2.096,-2.096,.1,45)
  const light=new T.DirectionalLight(0xfff0e0,2.3)
  light.position.set(-3,8,5)
  light.castShadow=true
  light.shadow.mapSize.set(1536,1536)
  Object.assign(light.shadow.camera,{left:-5,right:5,bottom:-4,top:5,near:.2,far:25})
  light.shadow.normalBias=.008;light.shadow.bias=-.00015;light.shadow.radius=4
  const fill=new T.DirectionalLight(0xe0f1ff,1.65)
  fill.position.set(3,5,-6)
  scene.add(light,fill,new T.HemisphereLight(0xfffaff,0xabbfe8,1.94))
  const navy=0x223253, denim=0x364c7d, blue=0x3158de, white=0xfffdfc, tan=0xffb12d
  const vec=(...p)=>new T.Vector3(...p)
  const geo={box:new RoundedBoxGeometry(1,1,1,3,.13),sphere:new T.SphereGeometry(1,28,20),disc:new T.CylinderGeometry(1,1,1,64),tube:new T.CylinderGeometry(1,1,1,20)}
  const materials=new Map()
  function group(parent,x=0,y=0,z=0){
    const g=new T.Group()
    parent.add(g);g.position.set(x,y,z);return g
  }
  function part(g,shape,col,x,y,z,w,h,d){
    if(!materials.has(col)) materials.set(col,new T.MeshStandardMaterial({color:col,roughness:.72}))
    const mesh=new T.Mesh(geo[shape],materials.get(col))
    mesh.position.set(x,y,z);mesh.scale.set(w,h,d)
    mesh.castShadow=mesh.receiveShadow=true
    g.add(mesh);return mesh
  }
  const ball=(g,col,...args)=>part(g,'sphere',col,...args)
  const box=(g,col,...args)=>part(g,'box',col,...args)
  const disc=(g,col,...args)=>part(g,'disc',col,...args)
  const up=vec(0,1,0)
  function pose(mesh,a,b){
    mesh.position.copy(a).lerp(b,.5)
    mesh.quaternion.setFromUnitVectors(up,b.clone().sub(a).normalize())
    mesh.scale.y=a.distanceTo(b)
    return mesh
  }
  const rod=(g,c,a,b,r)=>pose(part(g,'tube',c,0,0,0,r,1,r),vec(...a),vec(...b))
  const paper=0xe8f1ff
  const ground=disc(scene,0xb8d0fa,0,-.05,0,35,.1,35)
  ground.castShadow=false
  // Contact shadows under the chairs, feet and meeting table.
  const tex=document.createElement('canvas');tex.width=tex.height=128
  const ctx=tex.getContext('2d'),grad=ctx.createRadialGradient(64,64,0,64,64,64)
  grad.addColorStop(0,'#1c3278');grad.addColorStop(1,'#1c327800')
  ctx.fillStyle=grad;ctx.fillRect(0,0,128,128)
  const map=new T.CanvasTexture(tex)
  function shadow(g,x,y,z,w,d,opacity=.22){
    const mesh=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({map,opacity,transparent:true,depthWrite:false}))
    mesh.rotation.x=-Math.PI/2;mesh.position.set(x,y,z);g.add(mesh)
  }
  shadow(scene,0,.004,0,5,3.8,.2)
  for(const x of [-.8,.8]){
    disc(scene,denim,x,.06,0,.38,.105,.36)
    disc(scene,0x7a92b9,x,.64,0,.09,1.13,.09)
    shadow(scene,x,.006,0,1.2,1.1)
  }
  const desk=group(scene,0,1.27,0)
  disc(desk,0xac7651,0,-.086,0,1.72,.11,.98)
  disc(desk,0xe5ba85,0,-.035,0,1.735,.07,.99)
  const plan=group(desk,0,.007,0)
  plan.rotation.y=-.18
  box(plan,white,0,0,0,1.56,.012,1)
  box(plan,0x457bcf,0,.008,0,1.51,.008,.95)
  for(let i=-6;i<=6;i++)box(plan,0x90b7dc,i*.11,.013,0,.006,.002,.91)
  for(let j=-4;j<=4;j++)box(plan,0x90b7dc,0,.013,j*.105,1.45,.002,.006)
  for(let i=-1;i<=1;i++){
    const x=i*.252, levels=[2,4,3][i+1]
    box(plan,0x44689b,x,.025+levels*.064,0,.223,levels*.127,.32)
    for(let k=0;k<=levels;k++)box(plan,white,x,.024+k*.127,0,.254,.036,.35)
    for(let s=-1;s<=1;s++)box(plan,paper,x+s*.082,.028+levels*.064,.16,.012,levels*.127,.015)
  }
  for(const s of [-1,1]){
    const sheet=group(desk,1.1*s,.01,.13)
    sheet.rotation.y=.31*s
    box(sheet,white,0,0,0,.45,.014,.55)
    for(let i=0;i<5;i++)box(sheet,i?0x86a5c2:blue,-.025,.01,-.16+i*.071,.29,.005,i?.012:.045)
    rod(sheet,tan,[-.12,.035,.23],[.19,.035,.09],.016)
    const cup=group(desk,s*.87,.01,-.52)
    disc(cup,s>0?blue:0x169b92,0,.09,0,.081,.18,.081)
    disc(cup,white,0,.18,0,.082,.008,.082)
    disc(cup,0x683c2c,0,.186,0,.066,.008,.066)
  }
  const actors=[]
  function person(x,z,turn,skin,hair,shirt,pants,hat,style,delay){
    const g=group(scene,x,0,z)
    g.rotation.y=turn
    const side=Math.sign(x), front=z>0
    shadow(g,0,.005,0,1.6,1.6,.29)
    // Chair shell and legs.
    box(g,denim,0,.704,.015,.785,.152,.773)
    box(g,0x5b78a4,0,1.057,-.347,.771,.784,.13).rotation.x=-.14
    for(const i of [-1,1]){
      for(const j of [-1,1])rod(g,navy,[i*.285,.679,j*.245],[i*.335,.025,j*.326],.034)
      const hip=[i*.172,.864,.01],knee=[i*.218,.811,.626+i*.033]
      const ankle=[i*.225,.182,.6+i*.106]
      rod(g,pants,hip,knee,.148)
      ball(g,pants,...knee,.149,.15,.151)
      rod(g,pants,knee,ankle,.122)
      box(g,0x18233c,ankle[0],.122,ankle[2]+.085,.253,.182,.421)
      box(g,0xced8e7,ankle[0],.046,ankle[2]+.085,.256,.06,.425)
      shadow(g,ankle[0],.006,ankle[2],.55,.9,.28)
    }
    ball(g,pants,0,.868,.006,.351,.183,.28)
    const torso=group(g,0,.922,0)
    box(torso,shirt,0,.361,0,.664,.797,.429)
    ball(torso,shirt,0,.644,0,.332,.153,.202)
    disc(torso,skin,0,.841,0,.122,.29,.122)
    disc(torso,front?navy:white,0,.771,0,.161,.065,.163)
    box(torso,front?navy:white,0,.35,.214,.016,.69,.012)
    if(hat){
      for(const i of [-1,1]){
        box(torso,0xffefaa,i*.19,.366,.215,.072,.676,.014)
        box(torso,0xffefaa,i*.33,.234,0,.013,.075,.344)
      }
      box(torso,white,0,.234,.216,.597,.075,.016)
    } else {
      box(torso,white,-.154,.491,.215,.134,.092,.019)
      box(torso,blue,-.154,.51,.228,.086,.021,.009)
    }
    const head=group(torso,0,.89,0)
    ball(head,skin,0,.244,0,.301,.363,.299)
    ball(head,skin,0,.185,.285,.05,.053,.068)
    const eyes=[]
    for(const i of [-1,1]){
      ball(head,skin,i*.29,.207,-.006,.054,.077,.049)
      eyes.push(ball(head,0x17203a,i*.122,.235,.269,.027,.043,.024))
      ball(head,hair,i*.125,.322,.264,.068,.018,.019).rotation.z=i*.045
    }
    const mouth=ball(head,0x6b332d,0,.09,.265,.059,.015,.015)
    ball(head,hair,0,.377,-.056,.322,.315,.289)
    ball(head,hair,0,.261,-.133,.31,.283,.211)
    if(hat){
      disc(head,hat,0,.427,.042,.375,.058,.4)
      ball(head,hat,0,.452,0,.35,.256,.344)
      box(head,hat,0,.633,.02,.084,.176,.44)
      box(head,blue,0,.529,.33,.109,.063,.015)
    }else{
      ball(head,hair,-.107,.476,.164,.224,.119,.164).rotation.z=.32
      ball(head,hair,.16,.48,.132,.158,.121,.167)
      if(style==='bun'){
        ball(head,hair,0,.579,-.28,.191,.19,.164)
        ball(head,hair,0,.149,-.22,.293,.284,.155)
      } else {
        ball(head,hair,0,.241,-.233,.305,.431,.159)
        ball(head,hair,0,.415,-.371,.174,.187,.195)
      }
    }
    const arms=[-1,1].map(i=>{
      const shoulder=vec(i*.326,.632,0)
      ball(torso,shirt,...shoulder.toArray(),.126,.132,.133)
      const upper=rod(torso,shirt,[0,0,0],[0,1,0],.12)
      const elbow=ball(torso,shirt,0,0,0,.112,.109,.111)
      const lower=rod(torso,shirt,[0,0,0],[0,1,0],.093)
      const cuff=rod(torso,hat?navy:shirt,[0,0,0],[0,1,0],.096)
      const hand=group(torso)
      ball(hand,skin,0,0,.058,.075,.065,.122)
      ball(hand,skin,-i*.059,.039,.039,.042,.042,.068)
      return (talk,t)=>{
        const lift=talk*(i===side?.91:.32)
        const bend=vec(i*(.405+.067*lift),.261+.112*lift,.22+.105*lift)
        const reach=vec(i*(.283+.13*lift),.445+lift*(.397+.093*Math.sin(t*10)),.641-.163*lift)
        pose(upper,shoulder,bend);elbow.position.copy(bend)
        pose(lower,bend,reach)
        pose(cuff,bend.clone().lerp(reach,.89),reach)
        hand.position.copy(reach)
        hand.rotation.x=-.12-lift*(.85+.22*Math.sin(t*10))
        hand.rotation.y=-.17*i
      }
    })
    const bubble=group(scene,x-side*.17,2.8,z)
    box(bubble,blue,0,0,0,.637,.299,.132)
    const dots=[-1,0,1].map(i=>ball(bubble,white,.137*i,0,.073,.038,.038,.038))
    ball(bubble,blue,.11*side,-.16,0,.068,.069,.068)
    actors.push(t=>{
      const phase=(t+6.6-delay)%6.6
      const speak=phase<1.65?Math.min(1,phase*5,(1.65-phase)*5):0
      torso.rotation.x=.046+.072*speak+.011*Math.sin(3*t+delay)
      head.rotation.y=(front?side:-side)*((front?.55:.29)+.14*Math.sin(t*2+delay))
      head.rotation.x=.06+.078*Math.sin(4*t+delay)+speak*.033*Math.cos(t*8)
      mouth.scale.y=.014+.038*speak*Math.abs(Math.sin(t*11))
      for(const eye of eyes)eye.scale.y=Math.cos(phase*2.7)>.993?.007:.043
      arms.forEach(move=>move(speak,t))
      bubble.visible=speak>.01
      bubble.scale.setScalar(speak)
      bubble.quaternion.copy(camera.quaternion)
      dots.forEach((dot,i)=>{dot.position.y=.033*Math.sin(t*9-i*1.1)})
    })
  }
  person(-.89,-1.39,.39,0xbd724c,0x2e1f24,0xff8726,navy,tan,'',0)
  person(.89,-1.39,-.39,0xf5bc98,0x502829,0x129b98,denim,null,'bun',3.3)
  person(-2.22,.57,1.79,0xf1ad80,0x201e33,blue,navy,null,'tail',4.95)
  person(2.22,.57,-1.79,0x9b5536,0x241927,0xed7929,0x344262,white,'',1.65)
  return t=>{
    const yaw=.125*Math.sin(t*Math.PI/3.3)
    camera.position.set(10*Math.sin(yaw),5.54,10*Math.cos(yaw))
    camera.lookAt(0,1.489,0)
    actors.forEach(move=>move(t))
    renderer.render(scene,camera)
  }
}
