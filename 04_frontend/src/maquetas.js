import * as T from 'three'
import {createSite} from './model'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

export function addModel(g, model) {
  if(model==='obra') return createSite(g)
  const box=new T.BoxGeometry(),round=new RoundedBoxGeometry(1,1,1,2,.065),sphere=new T.SphereGeometry(1,18,14),cylinder=new T.CylinderGeometry(1,1,1,12)
  const mats=new Map()
  const v=(...xyz)=>new T.Vector3(...xyz)
  const W=0xf8f8fa,S=0xc4cee2,TINT=0xdbe4f1,D=0x203556,M=0x516789,C=0x87b7e4,BL=0x2655b8,G=0x71b68b,O=0xff7624,Y=0xffad2f,SEA=0x2eaba8
  function obj(col,x,y,z,w,h,d,geometry=box,parent=g){
   if(!mats.has(col))mats.set(col,new T.MeshStandardMaterial({color:col,roughness:.68}))
   const o=new T.Mesh(geometry,mats.get(col));o.position.set(x,y,z);o.scale.set(w,h,d);o.castShadow=o.receiveShadow=true;parent.add(o);return o
  }
  function beam(c,p,q,r){
   let a=v(...p),b=v(...q),m=a.clone().lerp(b,.5)
   let o=obj(c,...m.toArray(),r,a.distanceTo(b),r,cylinder)
   o.quaternion.setFromUnitVectors(v(0,1,0),b.sub(a).normalize())
  }
  function tree(x,z,h=1.7,y=0){
   obj(0x674540,x,y+h*.24,z,.058,h*.5,.058,cylinder)
   for(const [a,b,d,k,col] of [[.04,.58,-.03,.28,0x418877],[-.09,.74,.02,.21,0x71b570],[.1,.67,.068,.181,0x50985f]]) obj(col,x+a*h,y+b*h,z+d*h,h*k,h*k*1.34,h*k,sphere)
  }
  function car(x,z,col,y=0,scale=1){
   const a=new T.Group();g.add(a);a.position.set(x,y,z);a.scale.setScalar(scale)
   const part=(c,i,j,k,w,h,d)=>obj(c,i,j,k,w,h,d,round,a)
   part(col,0,.216,0,1.16,.26,.54)
   part(D,-.04,.383,0,.74,.22,.48)
   part(col,-.04,.503,0,.67,.04,.47)
   part(col,-.04,.4,0,.07,.18,.497)
   for(const t of [-1,1]){
   part(W,.579,.25,t*.17,.02,.063,.1)
   for(const s of [-1,1]){
   obj(D,.356*s,.13,t*.247,.132,.09,.132,cylinder,a).rotation.x=Math.PI/2
   obj(S,.356*s,.13,t*.30,.064,.014,.064,cylinder,a).rotation.x=Math.PI/2
   }}
  }
  function land(w=10,d=7,grass=0x93bb89,road=true){
   obj(0x99abc4,0,-.266,0,w,.375,d,round)
   obj(grass,0,-.058,0,w+.02,.13,d+.02,round)
   if(road){
   const z=d/2-.85
   obj(M,0,.023,z,w,.038,1.41)
   for(const i of [-1,1])obj(W,0,.065,z+i*.751,w,.10,.12)
   for(let i=-w/2+.41;i<w/2;i+=.88)obj(W,i,.052,z,.43,.012,.05)
   car(-w*.26,z+.36,Y,.048,.83);car(w*.16,z-.36,BL,.048,.86)
   }
  }
  function glass(x,z,y,w,d,n,col=C,h=1.05){
   obj(D,x,y+.5*n*h,z,w-.12,h*n,d-.12)
   for(let i=0;i<n;i++){
   let a=i*h+y
   obj(W,x,a,z,w+.18,.127,d+.17)
   const nw=Math.round(w*2),nd=Math.round(d*2)
   for(let j=0;j<nw;j++){
   let xx=x-w/2+w*(j+.5)/nw
   obj((i+j)%4==1?col:0x5c98c4,xx,a+h*.51,z+d/2,w/nw-.032,h*.77,.069)
   obj(col,xx,a+h*.51,z-d/2,w/nw-.032,h*.77,.069)
   obj(M,xx-w/nw/2,a+h*.535,z+d/2,.035,h*.94,.085)
   }
   for(let j=0;j<nd;j++){
   let zz=z-d/2+d*(j+.5)/nd
   obj(col,x-w/2,a+h*.51,zz,.071,h*.79,d/nd-.03)
   obj((i+j)%4==1?0x557da8:col,x+w/2,a+h*.51,zz,.071,h*.79,d/nd-.03)
   }
   }
   const top=y+h*n
   obj(W,x,top,z,w+.19,.18,d+.19)
   obj(TINT,x,top+.089,z,w-.22,.055,d-.22)
   obj(W,x-w*.13,top+.265,z-.23,w*.46,.42,d*.43)
   for(let i=0;i<3;i++)obj(M,x+w*.25,top+.24,z-.34+i*.32,.47,.37,.27,round)
  }
  function clinic(){
   land(10.6,7.4)
   obj(S,0,.024,-.59,9,.035,5.34)
   glass(-1.55,-1.51,.05,4.45,2.86,4,0x61c3c3)
   glass(2.05,-.67,.05,3.42,3.84,3,0x67c3c5)
   for(let i=0;i<4;i++)obj(W,-1.6,1.05*i+.14,-.08,4.42,.26,.24)
   obj(W,-.65,2.37,.22,1.93,4.66,1.4)
   obj(SEA,-.65,2.45,.94,1.48,4.49,.07)
   obj(W,-.65,3.76,.99,1.06,.33,.06)
   obj(W,-.65,3.76,.99,.33,1.06,.06)
   obj(D,-.65,.65,1.05,1.26,1.26,.14)
   obj(0x58beda,-.65,.56,1.146,1.09,.95,.07)
   obj(W,-.65,.56,1.195,.07,1,.04)
   obj(W,-.65,1.38,1.43,3.18,.19,1.41)
   obj(SEA,-.65,1.29,2.14,3.18,.13,.09)
   for(let i of [-1,1])obj(W,-.65+i*1.46,.67,1.97,.12,1.32,.12)
   for(let i=0;i<3;i++)obj(W,-.65,.075+i*.05,1.68-i*.14,2.15,.11,.78)
   for(let i=0;i<5;i++)obj(W,.52+i*.74,1.655,1.29,.128,3.2,.253)
   for(let i=0;i<6;i++)obj(W,1.22+i*.41,.064,1.75,.085,.034,.61)
   for(const [x,z,h] of [[-4.51,-2.48,2.43],[-4.63,.9,1.66],[-3.16,1.25,1.34],[4.4,-2.21,2.45],[4.48,.64,1.8],[3.79,1.54,.9]])tree(x,z,h)
  }
  function house(x,z,roof){
   obj(0xeee8da,x,1.1,z,3.15,2.19,2.62)
   for (const side of [-1,1]){
   obj(roof,x,2.52,z+side*.74,3.49,.16,1.69).rotation.x=.437*side
   for(let k=0;k<17;k++)obj(0xc6532e,x-1.6+k*.2,2.58,z+side*.74,.042,.06,1.69).rotation.x=.437*side
   }
   for(let i=0;i<14;i++)obj(W,x,2.18+i*.044,z,3.13,.066,2.61-.184*i)
   for(let k=0;k<2;k++){
   for(let j=0;j<3;j++){
   let a=x-1+j
   obj(D,a,.61+k*1.05,z+1.32,.71,.79,.051)
   obj(0x6295b3,a,.61+k*1.05,z+1.35,.57,.676,.03)
   obj(W,a,.61+k*1.05,z+1.375,.04,.702,.027)
   obj(0x537d9c,x+1.586,.63+k*1.05,z-.82+j*.82,.05,.74,.48)
   }}
   obj(0x865334,x+.92,.554,z+1.4,.79,1.09,.16)
   obj(W,x,1.12,z+1.56,3.48,.12,.78)
   for(const s of [-1,1])obj(0xbe8551,x+s*1.49,.61,z+1.85,.108,1.15,.108)
   obj(0x80624a,x-1,2.71,z-.36,.394,1.41,.44)
   obj(W,x-1,3.44,z-.36,.45,.09,.5)
   for(let i=0;i<4;i++)obj(TINT,x+.93,.04,z+1.66+i*.31,.66,.056,.25)
  }
  function homes(){
   land(10,7.7,0x8dbb70)
   house(-2.19,-1.02,0xdc612f);house(1.97,-1.55,0xdf6e32)
   for (const [x,z,h] of [[-4.56,-2,2.35],[-4.4,1,1.67],[-.14,-2.39,2.66],[-.3,.8,1.38],[4.2,-2.52,1.97],[4.3,.97,1.61]])tree(x,z,h)
   for(const x of [-3.43,1.4])obj(0x488e5e,x,.27,1.56,1.85,.56,.6,round)
   for(let i=0;i<6;i++)obj(0x5b9a60,.44+i*.51,.205,-3.33,.55,.42,.7,round)
  }
  function bridge(){
   land(13,6.14,0x56b8d2,false)
   for(const s of [-1,1]){
   obj(G,5.35*s,.204,0,2.3,.4,6.12,round)
   obj(S,4.9*s,.8,0,.674,1.58,2.2)
   for(let z of [-.94,.94]){
   obj(W,2.42*s,2.66,z,.255,5.62,.24)
   for(let k=1;k<=5;k++)for(const t of [-1,1]){
   beam(0xf9f5eb,[2.42*s,5.46-k*.377,z],[2.42*s+t*(2.43-.4*(k-1)),1.96,z],.036)
   }}
   obj(W,2.42*s,5.33,0,.253,.215,1.89)
   obj(W,2.42*s,4.03,0,.25,.19,1.89)
   obj(S,2.42*s,.15,0,.72,.33,2.56,round)
   for(const z of [-1.54,1.54]){
   tree(5.51*s,z,1.32,.4);tree(4.64*s,z*1.48,1.73,.4)
   }}
   obj(0x45608d,0,1.67,0,12.88,.47,2.04)
   obj(M,0,1.91,0,12.89,.09,2.13)
   for(let i=-6;i<=6;i++)obj(W,i,1.966,0,.47,.02,.049)
   for(const z of [-1,1]){obj(0xff842d,0,1.79,z,12.93,.21,.16);obj(W,0,2.05,z,12.9,.17,.082)}
   car(1.73,.4,Y,1.97);car(-3.81,-.41,BL,1.97);car(-.64,.39,W,1.97)
   for(let j=0;j<9;j++)obj(0x8cdce2,Math.cos(j*4)*3.28,.021,Math.sin(j*3.8)*2.92,.12,.015,.56)
  }
  function depot(){
   land(11.2,7.4,S)
   obj(0x728498,0,1.43,-1.37,8.43,2.87,3.89)
   for(let i=0;i<4;i++){
   const x=-3.19+2.12*i
   for(const s of [-1,1])obj(W,x+.536*s,3,-1.39,1.22,.16,4.2).rotation.z=-s*.26
   obj(0x344b69,x,1.38,.591,1.51,1.98,.121)
   for(let j=0;j<11;j++)obj(0xb8c4d6,x,.44+.14*j,.664,1.3,.123,.078)
   obj(Y,x,2.81,.69,2.12,.29,.144)
   for(const j of [-.86,.86])obj(Y,x+j,.51,.82,.099,1.03,.099)
   for(let k=0;k<3;k++)obj(0x6582a4,x-.37,3.135,-2.58+k*.97,.657,.078,.85).rotation.z=.26
   }
   obj(0x344b69,0,.2,.86,8.6,.4,1)
   for(let i=0;i<22;i++)obj(S,4.235,1.49,-3.26+i*.18,.092,2.8,.04)
   for(let i=0;i<2;i++){
   let x=1.36-i*4.6,z=1.78
   obj(D,x,.276,z,2.46,.28,.73)
   obj(i?BL:Y,x-.28,.792,z,1.855,.852,.789,round)
   obj(D,x+.97,.72,z,.614,.698,.75,round)
   obj(W,x+.97,.48,z,.647,.437,.77)
   obj(W,x+.97,1.06,z,.625,.129,.78)
   for(let n=0;n<3;n++)beam(D,[x-.91+n*.84,.243,z-.39],[x-.91+n*.84,.243,z+.39],.21)
   }
   for(const x of [-5.07,5.12])for(let z=-2.8;z<=1;z+=1.74)tree(x,z,1.31)
  }
  function towers(){
   land()
   obj(S,0,.049,-.72,7.76,.1,5.69)
   glass(-1.66,-1.3,.151,3.11,3.42,9,0x4f88cf,.738)
   glass(1.66,-.51,.151,3.22,3.5,6,0x4f88cf,.738)
   for(const [x,z,h] of [[-1.66,-1.3,6.9],[1.66,-.51,4.7]]){
   for(const s of [-1,1])obj(W,x+s*1.5,h/2,z+1.83,.146,h,.216)
   for(let i=-3;i<=3;i++)obj(D,x+i*.357,h/2,z+1.77,.044,h,.096)
   obj(0x3862ac,x-1.55,h*.51,z+1.6,.29,h,.64)
   }
   for(const x of [-4.25,4.21])for(let z=-2.4;z<2;z+=1.74)tree(x,z,1.55)
   obj(W,0,1.07,1.26,5.52,.12,1)
   for(const x of [-2.56,0,2.55])obj(D,x,.56,1.59,.08,1,.08)
  }
  const make={clinica:clinic,casas:homes,puente:bridge,bodega:depot,torres:towers}
  make[model]()
  // Batch fixed geometry so a rotated preview needs only a handful of draw calls.
  const groups=new Map()
  g.updateMatrixWorld(true)
  g.traverse(child=>{
    if(!child.isMesh) return
    const batch=groups.get(child.geometry)??[]
    batch.push(child)
    groups.set(child.geometry,batch)
  })
  g.clear()
  const surface=new T.MeshStandardMaterial({roughness:.68})
  for(const [geometry,parts] of groups){
    const batch=new T.InstancedMesh(geometry,surface,parts.length)
    parts.forEach((p,i)=>{batch.setMatrixAt(i,p.matrixWorld);batch.setColorAt(i,p.material.color)})
    batch.castShadow=batch.receiveShadow=true
    g.add(batch)
  }
  for(const mat of mats.values()) mat.dispose()
  return {dispose(){
    g.children.forEach(batch=>batch.dispose())
    groups.forEach((_,geo)=>geo.dispose())
    surface.dispose()
  }}
}
