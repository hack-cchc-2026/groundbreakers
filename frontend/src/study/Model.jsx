import React,{useState,useId} from 'react'
import {Rotate3D} from 'lucide-react'

// Axonometric projection of the slabs, glazing and roof of each proposal.
export default function Model({option:o,large=false}){
  const [turn,setTurn]=useState(false)
  const id=useId().replaceAll(':','')
  const angle=turn?1.02:.58,ct=Math.cos(angle),st=Math.sin(angle)
  const floors=o.levels
  const width=Math.min(22,Math.max(8,14*Math.sqrt(o.plate/400)*(o.id==='D'?1.24:1)))
  const depth=10, h=2.34*floors
  const zoom=Math.min(10.6,174/(h+2))
  function point(x,y,z){return [180+zoom*(x*ct-y*st),129+zoom*(h*.44+.405*(x*st+y*ct)-z)]}
  const poly=(pts,fill)=><polygon points={pts.map(v=>point(...v).join(',')).join(' ')} fill={fill}/>
  function box(x,y,z,w,d,t,top,left,right){
    const a=x+w,b=y+d,c=z+t
    return <>
      {poly([[x,b,z],[a,b,z],[a,b,c],[x,b,c]],left)}
      {poly([[a,y,z],[a,b,z],[a,b,c],[a,y,c]],right)}
      {poly([[x,y,c],[a,y,c],[a,b,c],[x,b,c]],top)}
    </>
  }
  function tree(x,y,n){
    const [cx,cy]=point(x,y,.35)
    return <g key={x+'_'+y} transform={'translate('+cx+' '+cy+') scale('+zoom*n+')'}>
      <ellipse rx="1.23" ry=".41" fill="#0c475c" opacity=".19"/>
      <path d="M0 0V-2.7" stroke="#815537" strokeWidth=".23"/>
      <ellipse cy="-2.3" rx="1.08" ry="1.67" fill={'url(#'+id+'leaf)'}/>
      <ellipse cx="-.48" cy="-2.07" rx=".54" ry=".95" fill="#72be9c" opacity=".55"/>
    </g>
  }
  const x=-width/2,y=-depth/2
  const n=Math.round(width/1.85)
  return <div className="architectural-model">
    <svg viewBox="0 0 360 258" role="img" aria-label={'Maqueta esquemática de '+o.label+', '+o.levels+' pisos'}>
      <defs>
        <linearGradient id={id+'glass'} x2="1" y2="1"><stop stopColor="#3662a5"/><stop offset=".68" stopColor="#86b5eb"/><stop offset="1" stopColor="#cbe6fd"/></linearGradient>
        <radialGradient id={id+'leaf'} cx=".28" cy=".25" r=".83"><stop stopColor="#b3dc88"/><stop offset=".56" stopColor="#55af86"/><stop offset="1" stopColor="#297570"/></radialGradient>
      </defs>
      <g transform="translate(0 -5)">
        <ellipse cx="183" cy={141+zoom*h*.44} rx={zoom*13} ry={zoom*5} fill="#6483b7" opacity=".15"/>
        {box(x-3,-8,-.67,width+6,17,.85,'#e9eff9','#abbfdc','#95adcd')}
        {box(x-3,6.4,.19,width+6,2.54,.05,'#8399b5','#7187aa','#697da1')}
        {Array.from({length:8},(_,i)=><g key={i}>{box(x-2.6+i*(width+6)/8,7.57,.245,1.28,.13,.02,'#fff','#fff','#fff')}</g>)}
        {box(x-2.7,-7.5,.19,2.42,13.6,.15,'#9bcfa9','#6daa89','#609c80')}
        {[-6,-3,0,4].map((ty,i)=>tree(x-1.6,ty,i%2?.82:1.15))}
        {Array.from({length:floors},(_,i)=>{
          const z=.25+2.34*i
          const accent=i>=4||o.id==='D'||o.id==='E'
          return <g key={i}>
            {box(x-.22,y-.22,z,width+.44,depth+.44,.28,'#f7fbff',accent?'#5175ed':'#ecf3fa',accent?'#284ec2':'#b7c8e4')}
            {box(x,y,z+.28,width,depth,2.06,'#e7f3ff','url(#'+id+'glass)','#2b5085')}
            {Array.from({length:n+1},(_,j)=><g key={j}>{box(x+j*width/n-.085,4.97,z+.28,.17,.15,2.06,'#fff','#eff5fb','#b6cbe2')}</g>)}
            {Array.from({length:6},(_,j)=><g key={j}>{box(-x-.01,-5+j*2-.09,z+.28,.17,.18,2.06,'#c6daec','#eff5ff','#9ab6d6')}</g>)}
            {box(x+width*.22,5.12,z+.16,1.18,.4,2.33,'#ffcf8a','#ed9956','#ba683a')}
            {i===0&&box(-1.3,5,z+1.83,3.4,1.35,.21,'#fff','#e5ecf7','#bbd1ea')}
          </g>
        })}
        {box(x-.21,y-.21,h+.25,width+.42,depth+.42,.36,'#fbfdff','#e0eafa','#b2c6e0')}
        {box(x+.38,y+.38,h+.62,width-.76,depth-.76,.04,'#dce7f4','#eee','#acbede')}
        {box(-1.8,-2,h+.67,3.7,2.8,1.05,'white','#afc5df','#839fc0')}
        {[0,1,2].map(i=><g key={i}>{box(2.65,-3.1+i*1.4,h+.68,1.6,.94,.45,'#fff','#abbfdb','#8ca6c8')}</g>)}
        {box(-x+.5,-7,.2,2.05,13,.16,'#9bcfa9','#83ba94','#70ab8a')}
        {[-5,-1.5,3.7].map((ty,i)=>tree(-x+1.58,ty,i===1?1.26:.92))}
        {tree(x+.6,5.79,.76)}
      </g>
    </svg>
    {large&&<button aria-label="Girar maqueta" title="Girar maqueta" onClick={()=>setTurn(!turn)}><Rotate3D size={20}/></button>}
  </div>
}
