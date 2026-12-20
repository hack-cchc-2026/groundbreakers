import {templates} from './projectData.js'
const number = new Intl.NumberFormat('es-CL',{maximumFractionDigits:2})
export function summary(fields,model,change){
  const value=key=>fields[key]?.valor
  const parts=[(templates[model]?.type || 'Proyecto')+(value('pisos')?' de '+value('pisos')+' pisos':''),
    value('superficie_total_m2')&&'con '+number.format(value('superficie_total_m2'))+' m² construidos',
    value('location.comuna')&&'en '+value('location.comuna')].filter(Boolean)
  const money=[change?.costo_cambio_uf&&'costo del cambio de '+number.format(change.costo_cambio_uf.valor)+' UF',
    value('presupuesto_total_uf')!=null&&'presupuesto de '+number.format(value('presupuesto_total_uf'))+' UF',
    value('plazo_dias')&&'plazo de '+number.format(value('plazo_dias'))+' días'].filter(Boolean)
  return parts.join(' ')+'.'+(money.length?' Los archivos indican '+money.join(' y ')+'.':'')
}
