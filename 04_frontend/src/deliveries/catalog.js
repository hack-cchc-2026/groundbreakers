// Starter checklists, not a determination of legal applicability.
export const recipients=[
  {id:'dom',title:'Municipalidades',subtitle:'Permisos, modificaciones, observaciones y recepción de obras.'},
  {id:'bid',title:'Licitaciones',subtitle:'Ofertas técnicas y económicas, bases y anexos.'},
  {id:'owner',title:'Mandantes',subtitle:'Solicitudes de cambio, ajustes de presupuesto y plazo.'},
  {id:'team',title:'Gestión interna',subtitle:'Informes ejecutivos, riesgos y decisiones del equipo.'}
]
const fields={
  address:['Dirección del predio','Ej. Avenida y número'],rol:['Rol de avalúo','Ej. 123-45'],owner:['Propietario o representante','Nombre o razón social'],
  architect:['Arquitecto responsable','Nombre del profesional'],area:['Superficie de la ampliación (m²)','800','number'],
  previous:['Permiso autorizado y fecha','N.º de permiso y fecha de aprobación'],act:['Acta y fecha','N.º de acta y fecha'],
  reply:['Observaciones y respuestas','Un punto por línea. Incluye observación, respuesta, lámina y revisión.','long'],
  id:['ID de licitación','Ej. 4280-20-LR24'],method:['Metodología y etapas','Explica la secuencia, entregas y responsables.','long'],
  price:['Total ofertado en PDF (CLP)','Precio total en pesos','number'],sheet:['Total en Excel (CLP)','Mismo alcance e impuestos','number'],
  duration:['Plazo ofertado (días)','Días según las bases','number'],schedule:['Duración en carta Gantt (días)','Usa la misma base de días','number'],
  experience:['Experiencia acreditable','Obras, mandantes y referencias a los certificados.','long'],
  contract:['Contrato o encargo','Código o referencia del contrato'],request:['Solicitud al mandante','Explica la decisión que se necesita y su motivo.','long'],
  extra:['Monto solicitado (UF)','Solo el incremento','number'],days:['Extensión solicitada (días)','Solo los días adicionales','number']
}
const permits=['Certificado de Informaciones Previas','Planos de arquitectura','Cuadro de superficies','Antecedentes de los profesionales','Factibilidad sanitaria','Memoria y planos de cálculo estructural','Accesibilidad y otros estudios aplicables']
const procurement=['Bases y aclaraciones vigentes','Anexos administrativos','Acreditación de experiencia','Equipo de trabajo','Carta Gantt']
const t=(id,group,title,detail,keys='',docs=[],form='')=>({id,group,title,detail,form,
  fields:keys?keys.split(' ').map(key=>({key,label:fields[key][0],hint:fields[key][1],type:fields[key][2]||'text'})):[],
  checks:docs.map((label,i)=>({key:'file-'+i,label,required:i===0||label.endsWith('(PDF)')||label.endsWith('(Excel)')||label==='Carta Gantt',ext:label.endsWith('(PDF)')?'pdf':label.endsWith('(Excel)')?'xlsx?':''}))
})
export const catalog=[
  t('pre','dom','Anteproyecto de obra nueva','Ficha preliminar e índice de antecedentes.','address rol owner architect',permits.slice(0,3),'2-1.1'),
  t('new','dom','Permiso de obra nueva','Antecedentes del predio y del equipo profesional.','address rol owner architect',permits,'2-3.1'),
  t('extension','dom','Permiso de ampliación mayor a 100 m²','Para solicitar el permiso inicial de la ampliación.','address rol owner architect area',permits,'2-3.2'),
  t('modify','dom','Modificación de obra nueva','Cambios respecto del proyecto autorizado.','address rol previous architect',['Permiso y resoluciones anteriores','Planos modificados','Cuadro de superficies','Especificaciones de las modificaciones'],'2-5.1'),
  t('modifyExt','dom','Modificación de ampliación mayor a 100 m²','Para modificar una ampliación que ya tiene permiso.','address rol previous architect',['Permiso y resoluciones anteriores','Planos modificados','Cuadro de superficies','Especificaciones de las modificaciones','Presupuesto de obras complementarias'],'2-5.2'),
  t('reply','dom','Respuesta a observaciones','Borrador de respuesta por punto del acta.','address act architect reply',['Acta de observaciones','Respaldos de las correcciones']),
  ...['2-7.1','2-7.2'].map((form,i)=>t('end'+i,'dom','Recepción definitiva de '+(i?'ampliación mayor a 100 m²':'obra nueva'),'Control previo a la solicitud de recepción.','address rol previous architect',['Permiso y modificaciones','Informe del arquitecto','Declaración del constructor','Certificados de instalaciones','Informe de inspección técnica, si procede'],form)),
  t('work','bid','Oferta de construcción','Revisión de antecedentes técnicos, administrativos y económicos.','id method price sheet duration schedule',[...procurement,'Análisis de precios unitarios','Presupuesto por partidas (PDF)','Presupuesto por partidas (Excel)','Flujo de caja']),
  t('design','bid','Oferta de diseño y especialidades','Metodología, profesionales y experiencia del consultor.','id method experience duration schedule',procurement),
  t('control','bid','Control de bases y anexos','Matriz adaptable a los requisitos de la convocatoria.','id',['Bases y aclaraciones vigentes']),
  t('change','owner','Solicitud de cambio','Alcance, justificación y respaldo de la decisión.','contract request',['Respaldo técnico del cambio']),
  t('cost','owner','Ajuste de presupuesto','Costo adicional y justificación contractual.','contract request extra',['Presupuesto actualizado','Respaldo del ajuste']),
  t('time','owner','Ampliación de plazo','Extensión solicitada y efecto en la programación.','contract request days',['Programa actualizado','Respaldo del atraso']),
  t('executive','team','Informe ejecutivo','Estado de la obra, casos y variaciones aprobadas.'),
  t('risk','team','Matriz de riesgos','Alertas abiertas, incidencia, prioridad y origen.'),
  t('cases','team','Registro de decisiones','Evaluaciones y decisiones vigentes por caso.'),
  t('versions','team','Control de modificaciones','Historial de versiones, documentos y cambios de la obra.')
]
export const template=id=>catalog.find(c=>c.id===id)
export const recipient=id=>recipients.find(r=>r.id===id)
export const isChange=id=>['modify','modifyExt'].includes(id)
export const minvu='https://www.minvu.gob.cl/elementos-tecnicos/formularios/formularios-de-permisos-de-edificacion/'
export const catemu='https://www.mercadopublico.cl/Procurement/Modules/RFB/DetailsAcquisition.aspx?qs=DxAfn5vfrsRyEhdpy8aniw%3D%3D'
