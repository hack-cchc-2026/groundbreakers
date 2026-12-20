// Casos detectados por los agentes del expediente: contexto estructurado del hallazgo, alternativas que dependen
// de su naturaleza y lectura de una propuesta escrita por la persona. Las cifras y la verificación las hace el
// código con los datos del hallazgo (valores, unidades, documento rector, límite normativo); nada se calcula
// con palabras clave sueltas ni con valores fijos de un proyecto.

const strip = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const META = new Set(['revision', 'referencia'])

// Distancia de edición con trasposiciones: tolera errores de tipeo («memora», «altrua», «metors»).
function distance(a, b) {
  const d = Array.from({length: a.length + 1}, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
  }
  return d[a.length][b.length]
}
const close = (word, target) => word === target || (target.length >= 4 && word.length >= 3 && distance(word, target) <= (target.length >= 7 ? 2 : 1))
const words = text => strip(text).match(/[a-zñ0-9²]+/g) || []

// Unidades: familia y factor a la unidad base de la familia.
const UNITS = [
  {unit: 'm2', family: 'superficie', factor: 1, alias: ['m2', 'm²', 'mts2', 'mt2']},
  {unit: 'm', family: 'longitud', factor: 1, alias: ['m', 'mt', 'mts', 'metro', 'metros']},
  {unit: 'pisos', family: 'niveles', factor: 1, alias: ['piso', 'pisos', 'nivel', 'niveles']},
  {unit: 'dia', family: 'tiempo', factor: 1, alias: ['dia', 'dias', 'd']},
  {unit: 'semana', family: 'tiempo', factor: 7, alias: ['semana', 'semanas', 'sem']},
  {unit: 'mes', family: 'tiempo', factor: 30, alias: ['mes', 'meses']},
  {unit: 'UF', family: 'dinero', factor: 1, alias: ['uf', 'ufs']},
]
function unitOf(token, next) {
  if (!token) return null
  if (token === 'metros' && /^cuadrad/.test(next || '')) return UNITS[0]
  return UNITS.find(u => u.alias.includes(token)) || UNITS.find(u => u.alias.some(a => a.length >= 4 && close(token, a))) || null
}
// Número en formato chileno (32.000 · 15,50) o con punto decimal (15.5).
function number(raw) {
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(raw)) return Number(raw.replace(/\./g, '').replace(',', '.'))
  return Number(raw.replace(',', '.'))
}
// Cantidades de un texto con su unidad (si la tiene): [{value, unit, family, base}]
export function quantities(text) {
  // Los códigos de documento (MEM-01) y las revisiones (R02) no son cifras.
  const t = strip(text).replace(/\b[a-z]{2,5}-\d{2,3}\b/g, ' ').replace(/\br\d{1,2}\b/g, ' ').replace(/(\d)\s*(m2|m²)/g, '$1 m2')
  const out = []
  const re = /(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?)\s*([a-zñ²]+\d?)?(?:\s+([a-zñ]+))?/g
  let m
  while ((m = re.exec(t))) {
    const u = unitOf(m[2], m[3])
    const value = number(m[1])
    if (!Number.isFinite(value)) continue
    out.push({value, unit: u?.unit ?? null, family: u?.family ?? null, base: u ? value * u.factor : value})
  }
  return out
}
const fieldQuantity = text => quantities(text)[0] || null
const fmt = (value, unit) => new Intl.NumberFormat('es-CL', {minimumFractionDigits: unit === 'm' ? 2 : 0, maximumFractionDigits: 2}).format(value) +
  ({m: ' m', m2: ' m²', pisos: value === 1 ? ' piso' : ' pisos', dia: value === 1 ? ' día' : ' días', semana: ' semanas', mes: ' meses', UF: ' UF'}[unit] || '')

/**
 * Contexto completo de un caso del expediente: hallazgo, agente, documento afectado, documento rector, valores
 * actuales y esperados, límites aplicables, evidencia, historial y la sugerencia vigente con su decisión.
 */
export function caseContext(item, evaluation, project) {
  const a = item?.auto
  if (!a) return null
  const s = a.sugerencia ? (evaluation?.discrepancias || []).find(d => d.id === a.sugerencia) || null : null
  const docs = evaluation?.documentos || []
  const docOf = code => docs.find(d => d.codigo === code || d.archivo === code) || (code ? {codigo: code, archivo: code} : null)
  const fields = (s?.cambios || a.cambios || []).filter(c => !META.has(c.campo)).map(c => {
    const actual = fieldQuantity(c.valor_actual), expected = fieldQuantity(c.valor_propuesto)
    // Límite normativo del mismo dato: el control con su unidad y el valor vigente del campo.
    const vigente = evaluation?.vigentes?.[c.campo]?.valor
    const control = (evaluation?.normativa?.controles || []).find(k => k.limite != null && k.unidad === (expected?.unit || actual?.unit) &&
      (k.valor === vigente || k.valor === expected?.value || k.valor === actual?.value))
    return {...c, actual, expected, unit: expected?.unit || actual?.unit || null, family: expected?.family || actual?.family || null,
      limit: control ? {value: control.limite, unit: control.unidad, nombre: control.nombre, regla: control.regla, maximo: !/m[ií]nim/i.test(control.detalle || ''),
        zona: evaluation?.normativa?.zona, comuna: evaluation?.normativa?.comuna} : null}
  })
  const affected = docOf(s?.documento || a.documento?.archivo)
  return {
    kind: a.kind, agente: a.agente, tipo: a.tipo, hallazgo: item.description, regla: a.regla,
    documento: affected ? {...affected, ubicacion: fields[0]?.ubicacion || a.documento?.ubicacion, texto: fields[0]?.texto_actual || a.documento?.texto} : null,
    rector: s?.origen ? {...docOf(s.origen.codigo || s.origen.archivo), revision: s.origen.revision} : a.fuente?.documento ? {codigo: a.fuente.documento, revision: a.fuente.revision} : null,
    fields, valor: a.valor, permitido: a.permitido, norma: a.fuente?.cita ? a.fuente : null,
    evidencia: a.documento, historial: a.eventos || [], propuestas: item.proposals || [],
    sugerencia: s, aplicable: Boolean(s?.aplicable), decision: s ? project?.expediente?.decisiones?.[s.id] || null : null,
    documentos: docs, cerrado: item.closed,
  }
}

const code = d => d ? [d.codigo || d.archivo, d.revision].filter(Boolean).join(' ') : ''
const ARTICLE = {plano: 'el', memoria: 'la', especificaciones: 'las', presupuesto: 'el', ficha: 'la', programa: 'el', cronograma: 'el'}
const kindName = d => (ARTICLE[d?.tipo] || 'el') + ' ' + (d?.tipo_nombre || 'documento').toLowerCase()

// Alternativas según la naturaleza del hallazgo y lo que el sistema puede ejecutar de verdad.
export function contextOptions(ctx) {
  if (!ctx) return []
  if (ctx.kind === 'documental') {
    const f = ctx.fields[0]
    const change = f ? f.nombre.toLowerCase() + ' ' + f.valor_actual + ' → ' + f.valor_propuesto : 'los datos del documento'
    return [
      ...(ctx.aplicable && ctx.decision?.estado !== 'aprobada' ? [{action: 'apply', topic: 'Documentos', title: 'Aplicar la corrección sugerida',
        detail: 'Corregir ' + code(ctx.documento) + ': ' + change + (ctx.rector ? ', según ' + code(ctx.rector) : '') + '. Requiere tu aprobación.'}] : []),
      ...(ctx.rector ? [{action: 'source', topic: 'Documentos', title: 'Revisar el documento de origen',
        detail: 'Abrir ' + code(ctx.rector) + (f?.ubicacion ? ', ' + f.ubicacion : '') + ', que rige este dato.'}] : []),
      {action: 'custom', topic: 'Documentos', title: 'Proponer una corrección diferente', detail: 'Escribir el valor que debe quedar en ' + code(ctx.documento) + '. Se contrasta con el documento rector y la normativa.'},
      ...(ctx.sugerencia && ctx.decision?.estado !== 'rechazada' && ctx.decision?.estado !== 'aprobada' ? [{action: 'reject', topic: 'Documentos', title: 'Rechazar la sugerencia',
        detail: 'Dejar constancia de que no se aplica. El caso sigue abierto hasta que los documentos coincidan.'}] : []),
    ]
  }
  if (ctx.kind === 'normativa') return [
    {action: 'custom', topic: 'Normativa', title: 'Proponer una modificación que cumpla', detail: 'Indicar el nuevo valor de diseño' + (ctx.permitido ? ' dentro del límite (' + ctx.permitido + ')' : '') + '. Se verifica contra la norma.'},
    ...(ctx.norma ? [{action: 'norm', topic: 'Normativa', title: 'Revisar la fuente normativa', detail: ctx.norma.cita}] : []),
    {action: 'design', topic: 'Normativa', title: 'Evaluar otro diseño', detail: 'Cargar una revisión del documento de diseño' + (ctx.documento ? ' (' + code(ctx.documento) + ')' : '') + '. Los agentes afectados vuelven a evaluar el expediente.'},
  ]
  return [
    {action: 'custom', topic: 'Información', title: 'Indicar el dato faltante', detail: 'Escribir el valor y el documento donde debe constar.'},
    ...(ctx.norma ? [{action: 'norm', topic: 'Información', title: 'Revisar la fuente normativa', detail: ctx.norma.cita}] : []),
    {action: 'design', topic: 'Información', title: 'Cargar el documento que lo declara', detail: 'Agregar o reemplazar el documento en Documentos para que se vuelva a evaluar.'},
  ]
}

// Documento al que se refiere la propuesta: por código (MEM-01, «mem 01») o por su tipo («memoria», «plano»).
function mentioned(text, docs) {
  const t = strip(text), ws = words(text)
  const byCode = docs.filter(d => d.codigo && new RegExp('\\b' + strip(d.codigo).replace('-', '[\\s-]?') + '\\b').test(t))
  if (byCode.length) return byCode
  return docs.filter(d => d.tipo_nombre && ws.some(w => close(w, strip(d.tipo_nombre).split(' ')[0])))
}

const sameValue = (a, b) => a != null && b != null && Math.abs(a - b) < 0.005
const inBase = (q, field) => {
  const u = UNITS.find(x => x.unit === field.unit)
  return q.unit ? q.base / (u?.factor || 1) : q.value
}

/**
 * Lee una propuesta de la persona dentro del contexto del caso y decide qué hacer:
 * - apply: corrige el documento con el valor que rige (vista previa y aprobación).
 * - contradicts: el valor contradice el documento rector o supera el límite normativo.
 * - design: la propuesta cambia el documento rector, es decir, el diseño; se evalúa como cambio de diseño.
 * - missing: falta solo el dato que realmente se necesita (sin pedir costos ni plazos ajenos al caso).
 */
export function interpret(ctx, text) {
  const draft = String(text || '').trim()
  if (!ctx) return null
  const quantities_ = quantities(draft)
  const targets = mentioned(draft, ctx.documentos)
  const rectorCode = ctx.rector?.codigo
  const affectedCode = ctx.documento?.codigo || ctx.documento?.archivo
  const toRector = rectorCode && targets.some(d => d.codigo === rectorCode) && !targets.some(d => (d.codigo || d.archivo) === affectedCode)
  // Campo al que se refiere: por unidad compatible y, si hay varios, por el nombre más cercano.
  const pick = q => {
    const fit = ctx.fields.filter(f => !q.family || f.family === q.family)
    if (fit.length <= 1) return fit[0] || null
    const ws = words(draft)
    return fit.find(f => words(f.nombre).some(n => n.length > 3 && ws.some(w => close(w, n)))) || fit[0]
  }
  const pairs = quantities_.map(q => ({q, field: pick(q)})).filter(p => p.field)
  const f = pairs[0]?.field || (ctx.fields.length === 1 ? ctx.fields[0] : null)
  const base = {draft, field: f, documento: ctx.documento, rector: ctx.rector, agente: ctx.agente}
  if (ctx.kind === 'documental' && !ctx.fields.length)
    return {...base, intent: 'missing', status: 'missing', message: 'Este hallazgo no tiene un documento rector: indica cuál documento debe regir el dato para corregir los demás.'}
  if (!pairs.length) {
    const unit = f?.unit ? ' en ' + ({m: 'metros', m2: 'm²', dia: 'días', semana: 'semanas', mes: 'meses', UF: 'UF', pisos: 'pisos'}[f.unit] || f.unit) : ''
    const hint = f?.expected ? ' ' + code(ctx.rector) + ' indica ' + f.valor_propuesto + '.' : ''
    return {...base, intent: 'missing', status: 'missing',
      message: 'Falta un dato: el valor que debe quedar para ' + (f ? f.nombre.toLowerCase() : 'el dato observado') + unit + '.' + hint}
  }
  const value = inBase(pairs[0].q, f)
  const shown = fmt(value, f.unit)
  const limit = f.limit
  const exceeds = limit && (limit.maximo ? value > limit.value + 1e-9 : value < limit.value - 1e-9)
  const limitText = limit ? (limit.maximo ? 'supera el máximo' : 'queda bajo el mínimo') + ' de ' + fmt(limit.value, limit.unit) + ' de ' + (limit.zona ? 'la zona ' + limit.zona : 'la norma') : ''
  if (toRector || ctx.kind === 'normativa') {
    // Cambiar el documento que rige el dato es un cambio de diseño: se verifica la norma y se pide la revisión del documento.
    const status = exceeds ? 'blocked' : 'ok'
    return {...base, intent: 'design', status, value,
      message: (exceeds ? 'La propuesta de ' + shown + ' para ' + f.nombre.toLowerCase() + ' ' + limitText + '.' :
        'La propuesta de ' + shown + ' para ' + f.nombre.toLowerCase() + ' cumple' + (limit ? ' el límite de ' + fmt(limit.value, limit.unit) : ' los controles conocidos') + '.') +
        ' Es un cambio de diseño: carga la revisión de ' + code(ctx.rector || ctx.documento) + ' con ese valor y los agentes afectados volverán a evaluar el expediente.'}
  }
  if (sameValue(value, f.expected?.value)) {
    return {...base, intent: 'apply', status: 'ok', value,
      message: 'La modificación coincide con el valor de ' + f.nombre.toLowerCase() + ' indicado en ' + kindName(ctx.rector) + ' ' + code(ctx.rector) + '. Se actualizará ' + kindName(ctx.documento) + ' de ' + f.valor_actual + ' a ' + f.valor_propuesto + '.',
      preview: {documento: ctx.documento?.archivo, ubicacion: f.ubicacion, actual: f.valor_actual, propuesto: f.valor_propuesto, fuente: code(ctx.rector), motivo: f.motivo}}
  }
  const reasons = [code(ctx.rector) ? 'contradice ' + code(ctx.rector) + ', que rige este dato y declara ' + f.valor_propuesto : null, exceeds ? limitText : null].filter(Boolean)
  return {...base, intent: 'contradicts', status: 'blocked', value,
    message: shown + ' ' + (reasons.join(', y ') || 'no coincide con el documento rector') + '. ' +
      (ctx.aplicable ? 'La corrección que coincide con el diseño vigente es ' + f.valor_propuesto + '.' : '') +
      (code(ctx.rector) ? ' Si el diseño debe cambiar, corresponde una revisión de ' + code(ctx.rector) + '.' : '')}
}

// Registro de una propuesta como revisión del mismo caso: conserva auto, clave, sugerencia, evidencia e historial.
export function recordProposal(item, result, at = Date.now()) {
  const entry = {at, texto: result.draft, intencion: result.intent, estado: result.status, respuesta: result.message, autor: 'Usuario'}
  return {...item, proposals: [...(item.proposals || []), entry],
    auto: {...item.auto, eventos: [...(item.auto.eventos || []), {at, tipo: 'propuesta', detalle: 'Propuesta del usuario: «' + result.draft + '». ' + result.message}]}}
}
