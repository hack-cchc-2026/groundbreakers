import {getFile} from './client.js'
import {date} from '../study/study.js'

export const fileName=name=>name.replace(/[\\/:*?"<>|\x00-\x1F]/g,'-').replace(/^\.+/,'').trim().slice(0,150)||'documento'
const warning='Documento de trabajo. Requiere las firmas y los formatos oficiales que correspondan.'
export function lines(s){
  return [
    ['Proyecto',s.source.name+' · '+s.source.location],
    ['Destinatario',s.to],
    ['Versión','Proyecto V'+s.source.version+' · Documento R'+s.revision+' · '+date(s.at)],
    ...s.sections,...s.annexes.map((a,i)=>['Anexo '+(i+1)+' · '+a.label,a.reference]),
    ['Revisión interna',s.approval?s.approval.by+' · '+date(s.approval.at):'Borrador sin revisar'],
    ['Alcance de la entrega',warning]
  ]
}
export async function pdf(s){
  const {jsPDF}=await import('jspdf')
  const doc=new jsPDF({unit:'mm',format:'a4',compress:true})
  let y
  function head(){
    doc.setTextColor('#2349c4').setFont('helvetica','bold').setFontSize(13).text('GroundZero',18,17)
    doc.setFontSize(9).text(s.approval?'REVISADO INTERNAMENTE':'BORRADOR',192,17,{align:'right'})
    doc.setDrawColor('#d5dfef').line(18,22,192,22)
    doc.setTextColor('#64748b').setFontSize(9).text('V'+s.source.version+'   /   R'+s.revision+'     ·     '+s.group,18,284).text(String(doc.getNumberOfPages()),192,284,{align:'right'})
    y=33
  }
  function write(value,size,bold,leading){
    doc.setFont('helvetica',bold?'bold':'normal').setFontSize(size)
    const rows=doc.splitTextToSize(String(value).replaceAll('→',' a '),171)
    for(const row of rows){
      if(y>271){doc.addPage();head()}
      doc.setFont('helvetica',bold?'bold':'normal').setTextColor(bold?'#14284a':'#40516a').setFontSize(size).text(row,18,y)
      y+=leading
    }
  }
  head()
  write(s.title,20,true,9);y+=3
  for(const [label,value] of lines(s)){
    if(y>258){doc.addPage();head()}
    write(label,11,true,6);write(value,10.5,false,5.5);y+=4
  }
  return new Uint8Array(doc.output('arraybuffer'))
}
export async function word(s){
  const {Document,Paragraph,TextRun,Packer}=await import('docx')
  const para=(text,bold=false,size=22,color='344664')=>new Paragraph({keepNext:bold,spacing:{after:bold?90:240},children:String(text).split('\n').map((line,i)=>new TextRun({text:line,bold,color,size,break:i?1:0,font:'Calibri'}))})
  const doc=new Document({creator:'GroundZero',title:s.title,sections:[{children:[
    para('GroundZero   /   '+(s.approval?'REVISADO INTERNAMENTE':'BORRADOR'),true,20,'3159CD'),
    para(s.title,true,38,'14284A'),...lines(s).flatMap(([k,v])=>[para(k,true,24,'1D3765'),para(v)])
  ]}]})
  return new Uint8Array(await (await Packer.toBlob(doc)).arrayBuffer())
}
export async function excel(s){
  const {default:write}=await import('write-excel-file/universal-single-thread')
  const row=(values,header=false)=>{
    const cells=values.map(value=>({type:String,value:String(value),wrap:true,alignVertical:'center',fontWeight:header?'bold':'normal',backgroundColor:header?'#2349C4':'#F3F6FC',textColor:header?'#FFFFFF':'#213657'}))
    cells.height=Math.min(405,Math.max(32,...values.map(v=>String(v).split('\n').reduce((n,l)=>n+Math.max(1,Math.ceil(l.length/45)),0)*17+12)))
    return cells
  }
  const data=[row([s.title,s.approval?'Revisado internamente':'Borrador'],true),...lines(s).map(pair=>row(pair))]
  const sheets=[{sheet:'Informe',columns:[{width:42},{width:80}],data}]
  if(s.annexes.length)sheets.push({sheet:'Control documental',columns:[{width:41},{width:57},{width:20}],data:[row(['Requisito','Respaldo o motivo','Verificación'],true),...s.annexes.map(a=>row([a.label,a.reference,a.file?'Manual':'No aplica']))]})
  return new Uint8Array(await write(sheets).toArrayBuffer())
}
const formats={pdf,docx:word,xlsx:excel}
export async function render(s,format,include=false){
  if(formats[format])return formats[format](s)
  if(format!=='zip')throw new Error('Formato no disponible.')
  const {zipSync}=await import('fflate')
  const output={}
  for(const [ext,fn] of Object.entries(formats))output['Informe.'+ext]=await fn(s)
  if(include){
    const added=new Set()
    for(const [i,a] of s.annexes.entries()){
      if(!a.file||added.has(a.file.id))continue
      const f=await getFile(s.project,a.file)
      output['Respaldos/'+(i+1)+'-'+fileName(a.file.name)]=new Uint8Array(await f.arrayBuffer())
      added.add(a.file.id)
    }
  }
  return zipSync(output,{level:0})
}
export async function download(s,format,include){
  const bytes=await render(s,format,include)
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([bytes],{type:format==='pdf'?'application/pdf':'application/octet-stream'}))
  link.download=fileName(s.source.name+' - '+s.title)+'-V'+s.source.version+'-R'+s.revision+(s.approval?'':'-borrador')+'.'+format
  document.body.append(link);link.click();link.remove()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
