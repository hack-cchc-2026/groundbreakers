#!/usr/bin/env node
// Genera desde 02_planificacion/tasks.json, 02_planificacion/data/*.json y el mock compartido:
//   - ops-center/data.js            datos empaquetados para el centro de operaciones
//   - TASKS.md, PITCH.md, DEMO_SCRIPT.md, DECISIONS.md, RISKS.md   (completos)
//   - secciones <!-- AUTOGEN:x:start --> … <!-- AUTOGEN:x:end --> en el resto de los .md
// Uso: node scripts/build.mjs           escribe los archivos
//      node scripts/build.mjs --check   falla (exit 1) si algún archivo generado está desactualizado
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const S = require(join(ROOT, 'ops-center', 'schedule.js'));
const CHECK = process.argv.includes('--check');

const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const tasksDoc = readJson('tasks.json');
const data = {};
for (const f of readdirSync(join(ROOT, 'data')).filter((x) => x.endsWith('.json')).sort()) {
  data[f.replace(/\.json$/, '')] = readJson(join('data', f));
}
data.demo_contract = readJson('contracts/mock_data.json');

const v = S.validate(tasksDoc);
if (v.errors.length) {
  console.error('tasks.json tiene errores:\n - ' + v.errors.join('\n - '));
  process.exit(1);
}

const include = tasksDoc.settings.include_priorities || ['P0', 'P1'];
const plan = S.schedule(tasksDoc, { include });
const planP0 = S.schedule(tasksDoc, { include: ['P0'] });
const planAll = S.schedule(tasksDoc, { include: ['P0', 'P1'] });
const T = new Map(tasksDoc.tasks.map((t) => [t.id, t]));
const M = new Map(tasksDoc.members.map((m) => [m.id, m]));
const name = (id) => (M.get(id) || { name: id || '—' }).name;
const STATUS_L = { backlog: 'Backlog', ready: 'Listo', in_progress: 'En curso', review: 'En revisión', blocked: 'Bloqueado', done: 'Hecho' };
const PRI_L = { P0: 'Imprescindible', P1: 'Importante', P2: 'Deseable', P3: 'Visión' };
const n1 = (x) => (Math.round(x * 100) / 100).toString().replace('.', ',');
const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
const table = (headers, rows) => ['| ' + headers.join(' | ') + ' |', '|' + headers.map(() => '---').join('|') + '|', ...rows.map((r) => '| ' + r.map(cell).join(' | ') + ' |')].join('\n');
const GEN = (src) => `<!-- Archivo generado por scripts/build.mjs desde ${src}. No editar a mano: edita la fuente y ejecuta \`node scripts/build.mjs\`. -->`;
const sumH = (ts) => ts.reduce((s, t) => s + t.estimate_h, 0);
const planOf = (id) => (plan.byId[id] ? `H${n1(plan.byId[id].start)}–H${n1(plan.byId[id].end)}` : 'fuera del plan');

// ---------------------------------------------------------------- data.js
const bundle = { tasks: tasksDoc, data };
const builtAt = new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
const dataJs = `window.OPS_BUILT_AT = ${JSON.stringify(builtAt)};\n// Generado por scripts/build.mjs desde tasks.json, data/*.json y contracts/mock_data.json.\nwindow.OPS_DATA = ${JSON.stringify(bundle)};\n`;

// ---------------------------------------------------------------- TASKS.md
function tasksMd() {
  const L = [GEN('02_planificacion/tasks.json'), '', `# Tareas del equipo — ${tasksDoc.project.name}`, ''];
  L.push(`> ${tasksDoc.project.tagline}`, '');
  L.push('Fuente única de verdad: `02_planificacion/tasks.json`. El centro de operaciones (`02_planificacion/ops-center/index.html`) lee estos mismos datos. Horas relativas desde el inicio (H0); no hay horario oficial cargado.', '');
  L.push('## Resumen', '');
  const byP = S.PRIORITIES.map((p) => [p, PRI_L[p], tasksDoc.tasks.filter((t) => t.priority === p).length, n1(sumH(tasksDoc.tasks.filter((t) => t.priority === p))) + ' h']);
  L.push(table(['Prioridad', 'Significado', 'Tareas', 'Horas'], byP), '');
  L.push(`Alcance comprometido (${include.join('+')}): termina en **H${n1(plan.makespan)}** con capacidad de ${tasksDoc.settings.capacity_h} h por persona. Si se agrega todo P1 (stretch): H${n1(planAll.makespan)}, con P1 después del feature freeze; por eso P1 se toma solo con holgura real.`, '', `> ${tasksDoc.settings.note}`, '');
  L.push(table(['Integrante', 'Rol', `Horas ${include.join('+')}`, 'Termina', 'Holgura'], tasksDoc.members.map((m) => {
    const pm = plan.perMember[m.id];
    return [m.name, m.role, n1(pm.load) + ' h (' + pm.count + ' tareas)', 'H' + n1(pm.end), n1(tasksDoc.settings.capacity_h - pm.end) + ' h'];
  })), '');
  L.push('### Cadena crítica', '', plan.criticalIds.map((id) => `\`${id}\``).join(' → '), '');
  L.push('Atrasar cualquiera de estas tareas atrasa el pitch. Revisar en cada stand-up.', '');

  // Bloqueadores y dependencias entre personas
  const dependents = new Map(tasksDoc.tasks.map((t) => [t.id, []]));
  for (const t of tasksDoc.tasks) for (const d of t.deps) dependents.get(d).push(t.id);
  const blockers = [...dependents.entries()].filter(([id]) => include.includes(T.get(id).priority)).sort((a, b) => b[1].length - a[1].length).slice(0, 10);
  L.push('### Tareas que más bloquean', '', table(['Tarea', 'Responsable', 'Plan', 'Desbloquea'], blockers.map(([id, ds]) => [`${id} ${T.get(id).title}`, name(T.get(id).owner), planOf(id), ds.join(', ')])), '');
  const pairs = {};
  for (const t of tasksDoc.tasks) for (const d of t.deps) {
    const a = T.get(d).owner;
    if (a !== t.owner) (pairs[`${name(a)} → ${name(t.owner)}`] ||= []).push(`${d}→${t.id}`);
  }
  L.push('### Dependencias entre integrantes', '', table(['Entrega → recibe', 'Cantidad', 'Ejemplos'], Object.entries(pairs).sort((a, b) => b[1].length - a[1].length).map(([k, v]) => [k, v.length, v.slice(0, 5).join(', ')])), '');
  const integ = tasksDoc.tasks.filter((t) => t.area === 'integracion');
  L.push('### Puntos de integración', '', table(['Tarea', 'Responsable', 'Plan', 'Verificación'], integ.map((t) => [`${t.id} ${t.title}`, name(t.owner), planOf(t.id), (t.acceptance || []).join('; ')])), '');
  const cont = tasksDoc.tasks.filter((t) => t.contingency);
  L.push('### Contingencias por tarea', '', table(['Tarea', 'Plan B'], cont.map((t) => [`${t.id} ${t.title}`, t.contingency])), '');

  L.push('## Hitos', '', table(['Hito', 'Nombre', 'Meta', 'Fin según plan', 'Verificación'], tasksDoc.milestones.map((m) => [m.id, m.name, m.target_h == null ? '—' : 'H' + n1(m.target_h), plan.milestoneEnd[m.id] ? 'H' + n1(plan.milestoneEnd[m.id]) : '—', m.verification])), '');

  const milestones = new Map(tasksDoc.milestones.map((m) => [m.id, m]));
  L.push('## Tareas por integrante', '',
    tasksDoc.members.map((m) => `[${m.name}](#${m.name.toLowerCase().replaceAll(' ', '-')})`).join(' · '), '');
  for (const member of tasksDoc.members) {
    const ts = tasksDoc.tasks.filter((t) => t.owner === member.id);
    ts.sort((a, b) => S.rank(a.priority) - S.rank(b.priority)
      || (plan.byId[a.id]?.start ?? Infinity) - (plan.byId[b.id]?.start ?? Infinity)
      || a.id.localeCompare(b.id));
    const modules = data.architecture.nodes.filter((node) => node.owner === member.id).map((node) => node.name);
    L.push(`### ${member.name}`, '', `**${member.role}.** ${member.focus}`, '',
      `**Módulos:** ${modules.join(', ') || '—'}`, '',
      table(['Tarea', 'Prioridad', 'Hito', 'Horas', 'Plan'], ts.map((t) => [
        `[${t.id}](#${t.id.toLowerCase()}) · ${t.title}`, t.priority, t.milestone, n1(t.estimate_h), planOf(t.id),
      ])), '');
    for (const t of ts) {
      L.push(`#### ${t.id}`, '', `**${t.title}**`, '');
      L.push(`- **Responsable:** ${name(t.owner)}${t.collab?.length ? ' (colabora: ' + t.collab.map(name).join(', ') + ')' : ''}`);
      L.push(`- **Hito:** ${t.milestone} · ${milestones.get(t.milestone).name}`);
      L.push(`- **Prioridad:** ${t.priority} · **Estimación:** ${n1(t.estimate_h)} h · **Estado:** ${STATUS_L[t.status]} · **Plan:** ${planOf(t.id)}${plan.byId[t.id]?.critical ? ' · **cadena crítica**' : ''}`);
      L.push(`- **Depende de:** ${t.deps.length ? t.deps.join(', ') : '—'} · **Desbloquea:** ${dependents.get(t.id).join(', ') || '—'}`);
      L.push(`- **Descripción:** ${t.description}`);
      if (t.objective) L.push(`- **Objetivo:** ${t.objective}`);
      if (t.inputs?.length) L.push(`- **Entradas:** ${t.inputs.join('; ')}`);
      L.push(`- **Entregable:** ${t.deliverable}`);
      L.push('- **Criterios de aceptación:**');
      for (const a of t.acceptance || []) L.push(`  - [${t.status === 'done' ? 'x' : ' '}] ${a}`);
      if (t.risks?.length) L.push(`- **Riesgos:** ${t.risks.join('; ')}`);
      if (t.files?.length) L.push(`- **Archivos/módulos:** ${t.files.map((f) => '`' + f + '`').join(', ')}`);
      if (t.contingency) L.push(`- **Contingencia:** ${t.contingency}`);
      L.push('');
    }
  }
  return L.join('\n');
}

// ---------------------------------------------------------------- PITCH.md
function pitchMd() {
  const P = data.pitch;
  const E = data.evidence.claims;
  const L = [GEN('02_planificacion/data/pitch.json y 02_planificacion/data/evidence.json'), '', '# Pitch — ' + tasksDoc.project.name, '', `**Idea central:** ${P.big_idea}`, ''];
  L.push('## Lo que pide el track y cómo lo respondemos', '', table(['Indicación', 'Respuesta'], data.research.track_requirements.map((r) => [r.ask, r.answer])), '');
  const total = P.sections.reduce((s, x) => s + x.seconds, 0);
  L.push(`## Estructura (${total} s)`, '', table(['#', 'Sección', 'Segundos', 'Mensaje', 'Contenido'], P.sections.map((s, i) => [i + 1, s.title, s.seconds, s.message, s.content])), '');
  L.push('## Guion de 60 segundos', '', P.scripts.s60, '', '## Guion de 3 minutos', '', P.scripts.s180, '', '## Guion de 5 minutos', '', P.scripts.s300, '');
  L.push('## Evidencia utilizable (redacción segura)', '', 'Solo cifras con estado *verificado* o *parcialmente verificado*, con la redacción revisada. Detalle y ubicación en la fuente: `RESEARCH_PLAN.md`.', '');
  L.push(table(['Id', 'Estado', 'Redacción para el pitch', 'Fuente'], E.map((c) => [c.id, c.status, c.pitch_safe_wording, [c.source_title, c.year].filter(Boolean).join(', ')])), '');
  L.push('## Preguntas difíciles del jurado', '');
  for (const q of P.qa) L.push(`**${q.q}** _(responde ${name(q.owner)})_`, '', q.a, '');
  L.push('## Checklist', '', ...P.checklist.map((c) => `- [ ] ${c}`), '');
  return L.join('\n');
}

// ---------------------------------------------------------------- DEMO_SCRIPT.md
function demoMd() {
  const X = data.demo;
  const C = data.demo_contract.case_inputs;
  const L = [GEN('02_planificacion/data/demo.json y 02_planificacion/contracts/mock_data.json'), '', '# Guion de demo', '', `## Escenario: ${X.scenario.title}`, '', X.scenario.summary, ''];
  L.push(table(['Parámetro de zona', 'Valor'], X.scenario.zone_params.map((p) => [p.name, p.value])), '');
  L.push(table(['Proyecto demo (sintético)', 'Valor'], X.scenario.project.map((p) => [p.name, p.value])), '');
  L.push(`**Valores de referencia (para verificar, no para mostrar):** ${X.scenario.expected}`, '');
  const sale = C.constraints.precio_venta_uf;
  const costLimit = sale * (1 - C.constraints.margen_min_ratio);
  const baseArea = C.base.pisos * C.base.superficie_planta_m2;
  const candidate = C.alternatives.find((a) => a.version_id === data.demo_contract.supplier_draft.version_id);
  const margin = (cost) => n1((sale - cost) / sale * 100) + ' %';
  L.push('### Alternativas del caso simulado', '', table(
    ['Escenario', 'Pisos', 'Altura (m)', 'Superficie adicional (m²)', 'Costo adicional (UF)', 'Días adicionales'],
    C.alternatives.map((a) => [a.id + ' · ' + a.label, a.pisos, a.pisos * C.base.altura_entrepiso_m,
      a.pisos * a.superficie_planta_m2 - baseArea, a.costo_uf, a.plazo_dias]),
  ), '');
  L.push('### Cierre vial y umbral de margen', '', table(
    ['Respuesta', 'Costo adicional (UF)', 'Días adicionales', 'Margen sobre venta', 'Holgura (UF)'],
    [
      ['B sin cierre', candidate.costo_uf, candidate.plazo_dias],
      ['Esperar desvío', candidate.costo_uf + C.logistics.wait_extra_uf,
        candidate.plazo_dias + C.logistics.wait_extra_days],
      ...C.logistics.storage_costs_uf.map((acopio) => [
        `Anticipar y acopiar (${acopio} UF)`, candidate.costo_uf + acopio,
        candidate.plazo_dias + C.logistics.storage_extra_days,
      ]),
    ].map(([label, cost, days]) => [label, cost, days, margin(cost), n1(costLimit - cost)]),
  ), '');
  L.push('El equipo compara el margen sin redondear. La revisión estructural, sanitaria, urbanística y de disponibilidad de acopio sigue pendiente.', '');
  L.push('> La interfaz muestra los datos y cálculos de la API. Las cifras salen siempre del código. En el modo replay, el agente usa respuestas grabadas de Mistral y OpenRouter; si falta una grabación, cae a un cálculo sin modelo y la pantalla lo indica.', '');
  const elapsed = X.steps.filter((s) => !s.optional).reduce((total, s) => total + s.seconds, 0);
  L.push(`## Pasos (${elapsed} s)`, '');
  for (const s of X.steps) {
    L.push(`### ${s.n}. ${s.title}${s.optional ? ' (opcional)' : ''} — ${s.seconds} s · ${name(s.owner)}`, '');
    L.push(`- **Usuario:** ${s.user}`, `- **Sistema:** ${s.system}`, `- **Agentes:** ${s.agents.join(', ') || '—'}`, `- **Tareas que lo habilitan:** ${s.tasks.join(', ')}`, `- **Plan B:** ${s.fallback}`, '');
  }
  L.push('## Datos necesarios', '', ...X.dataset.map((d) => `- ${d}`), '');
  L.push('## Pruebas', '', table(['Id', 'Prueba', 'Cómo'], X.tests.map((t) => [t.id, t.name, t.how])), '');
  L.push('## Contingencia', '', table(['Si falla', 'Hacer'], X.contingency.map((c) => [c.failure, c.action])), '');
  L.push('## Checklist final', '', ...X.checklist.map((c) => `- [ ] ${c}`), '');
  L.push('## Orden de recorte si falta tiempo', '', ...X.cut_list.map((c) => `${c.order}. **${c.item}** — ${c.keeps}`), '', '**Nunca recortar:** ' + X.never_cut.join('; ') + '.', '');
  return L.join('\n');
}

// ---------------------------------------------------------------- DECISIONS.md
function decisionsMd() {
  const L = [GEN('02_planificacion/data/decisions.json'), '', '# Registro de decisiones', '', 'Formato ADR liviano. Estados: propuesta → aceptada / reemplazada / descartada. Las propuestas se confirman en el kickoff (CORE-01).', ''];
  L.push(table(['Id', 'Decisión', 'Responsable', 'Estado', 'Fecha'], data.decisions.decisions.map((d) => [d.id, d.title, name(d.owner), d.status, d.date])), '');
  for (const d of data.decisions.decisions) {
    L.push(`## ${d.id} — ${d.title}`, '', `- **Estado:** ${d.status} · **Responsable:** ${name(d.owner)} · **Fecha:** ${d.date}`, `- **Contexto:** ${d.context}`, `- **Decisión:** ${d.decision}`, `- **Alternativas:** ${d.alternatives.join('; ')}`, `- **Justificación:** ${d.justification}`, `- **Consecuencias:** ${d.consequences}`, '');
  }
  return L.join('\n');
}

// ---------------------------------------------------------------- RISKS.md
function risksMd() {
  const L = [GEN('02_planificacion/data/risks.json'), '', '# Riesgos', '', 'Revisar en cada stand-up (cada 4 h). El responsable vigila el disparador y activa la contingencia.', ''];
  L.push(table(['Id', 'Riesgo', 'Prob.', 'Impacto', 'Responsable', 'Mitigación', 'Contingencia', 'Disparador'], data.risks.risks.map((r) => [r.id, r.risk, r.probability, r.impact, name(r.owner), r.mitigation, r.contingency, r.trigger])), '');
  return L.join('\n');
}

// ---------------------------------------------------------------- Secciones AUTOGEN
const sections = {
  roadmap() {
    const L = [table(['Hito', 'Nombre', 'Meta', 'Fin según plan', 'Tareas', 'Verificación'], tasksDoc.milestones.map((m) => {
      const ts = tasksDoc.tasks.filter((t) => t.milestone === m.id);
      return [m.id, m.name, m.target_h == null ? '—' : 'H' + n1(m.target_h), plan.milestoneEnd[m.id] ? 'H' + n1(plan.milestoneEnd[m.id]) : '—', ts.length, m.verification];
    })), ''];
    L.push(`Alcance comprometido (${include.join('+')}) termina en H${n1(plan.makespan)}; con todo P1 (stretch) H${n1(planAll.makespan)}. Capacidad: ${tasksDoc.settings.capacity_h} h de trabajo por persona en ${tasksDoc.settings.total_hours} h de reloj.`, '');
    L.push('### Secuencia por integrante', '');
    for (const m of tasksDoc.members) {
      const seq = plan.perMember[m.id].sequence;
      L.push(`**${m.name}** (${n1(plan.perMember[m.id].load)} h, termina H${n1(plan.perMember[m.id].end)}): ` + seq.map((id) => `${id} (H${n1(plan.byId[id].start)}–${n1(plan.byId[id].end)})`).join(' → '), '');
    }
    L.push('### Cadena crítica', '', plan.criticalIds.join(' → '), '');
    return L.join('\n');
  },
  components() {
    const A = data.architecture;
    return table(['Componente', 'Capa', 'Dueño', 'Tecnología', 'Contrato', 'Entradas → Salidas'], A.nodes.map((n) => [n.name, A.columns[n.col], n.owner ? name(n.owner) : '—', n.tech, n.contract || '—', (n.inputs || []).join(', ') + ' → ' + (n.outputs || []).join(', ')]));
  },
  stack() {
    const SD = data.stack_decisions;
    const cats = new Map(data.stack.categories.map((c) => [c.id, c]));
    const L = [table(['Categoría', 'Elección', 'Respaldo', 'Prioridad', 'Por qué'], SD.choices.map((c) => [cats.get(c.category)?.name || c.category, c.pick, c.backup, c.priority, c.why])), ''];
    L.push('### Alternativas investigadas por categoría', '', `Metadatos verificados el ${String(data.stack.generated_at || '').slice(0, 10)}. Método: ${data.stack.method}`, '');
    const KIND = { open_source: 'Open source', open_core: 'Open core', freemium: 'Freemium', paid: 'Pago' };
    for (const c of data.stack.categories) {
      L.push(`#### ${c.name}`, '', c.why, '');
      L.push(table(['Opción', 'Tipo', 'Licencia', 'Madurez', 'Costo', 'Ajuste', 'Riesgos', 'Enlace'], c.options.map((o) => [o.name + (o.verified ? '' : ' (sin verificar)'), KIND[o.kind] || o.kind, o.license, `${o.maturity}: ${o.maturity_evidence}`, o.cost, `${o.hackathon_fit}/5`, [...(o.limitations || []), ...(o.risks || [])].join('; '), o.url])), '');
    }
    return L.join('\n');
  },
  hypotheses() {
    const R = data.research;
    const L = [table(['Id', 'Hipótesis', 'Métrica', 'Método', 'Éxito', 'Estado', 'Evidencia'], R.hypotheses.map((h) => [h.id, h.hypothesis, h.metric, h.method, h.success, h.status, h.evidence])), ''];
    L.push('### Guion de entrevista (15 min)', '');
    for (const s of R.interview_guide) L.push(`**${s.section}**`, '', ...s.questions.map((q, i) => `${i + 1}. ${q}`), '');
    L.push('### Evidencia verificada', '', table(['Id', 'Estado', 'Redacción segura', 'Fuente', 'Ubicación', 'URL'], data.evidence.claims.map((c) => [c.id, c.status, c.pitch_safe_wording, [c.source_title, c.publisher, c.year].filter(Boolean).join(', '), c.locator, c.source_url])), '');
    L.push('### Fuentes públicas chilenas', '', table(['Fuente', 'Institución', 'Acceso', 'Auth', 'Hackathon', 'Prioridad', 'Restricciones', 'URL'], data.sources.sources.map((s) => [s.name, s.institution, s.access, s.auth, s.usable_in_hackathon, s.mvp_priority, s.restrictions, s.api_url || (s.sources || [])[0] || ''])), '');
    const dc = data.sources.demo_comuna;
    L.push(`### Comuna demo: ${dc.comuna}, ${dc.zone}`, '', dc.instrument, '', table(['Parámetro', 'Valor', 'Unidad', 'Referencia', 'Verificado'], dc.parameters.map((p) => [p.name, p.value, p.unit, p.reference, p.verified ? 'sí' : 'no'])), '', dc.notes, '', `Documento: ${dc.document_url}`, '');
    L.push('### Artículos OGUC', '', table(['Artículo', 'Tema', 'Resumen', 'URL'], data.sources.oguc_articles.map((a) => [a.article, a.topic, a.summary, a.url])), '');
    return L.join('\n');
  },
  matrix() {
    const C = data.competitors;
    const F = [['historical_match', 'Match histórico'], ['change_impact', 'Impacto de cambios'], ['inconsistency_detection', 'Inconsistencias'], ['regulatory_check', 'Normativa'], ['cost_estimation', 'Costos'], ['continuous_monitoring', 'Monitoreo'], ['externalities', 'Externalidades'], ['chile_localized', 'Chile']];
    const L = [table(['Producto', 'País', 'Amenaza', ...F.map((f) => f[1]), 'Precio'], C.competitors.map((c) => [c.name + (c.is_reference ? ' (referente)' : ''), c.country, c.threat_level, ...F.map((f) => c.features?.[f[0]] ?? '?'), c.pricing])), ''];
    L.push('### Detalle por competidor', '');
    for (const c of C.competitors) L.push(`**${c.name}** — ${c.what_it_does}`, '', `_Nuestra diferencia:_ ${c.our_difference}`, '', `Fuentes: ${(c.sources || []).join(' · ')}`, '');
    L.push('### Datos de mercado', '', table(['Métrica', 'Valor', 'Año', 'Estado', 'Fuente', 'URL'], C.market.map((m) => [m.metric, m.value, m.year, m.status, m.source, m.source_url])), '');
    L.push('### Herramientas que ya usan las oficinas técnicas', '', table(['Herramienta', 'Uso', 'Integración'], C.ecosystem_tools.map((t) => [t.name, t.use, t.integration_note])), '');
    return L.join('\n');
  },
};

function replaceSections(text, file) {
  return text.replace(/<!-- AUTOGEN:(\w+):start -->[\s\S]*?<!-- AUTOGEN:\1:end -->/g, (all, key) => {
    if (!sections[key]) throw new Error(`${file}: sección AUTOGEN desconocida "${key}"`);
    return `<!-- AUTOGEN:${key}:start -->\n<!-- Sección generada por scripts/build.mjs. No editar a mano. -->\n\n${sections[key]()}\n\n<!-- AUTOGEN:${key}:end -->`;
  });
}

// ---------------------------------------------------------------- Escritura / verificación
const outputs = [
  ['ops-center/data.js', dataJs, (a, b) => a.split('\n').slice(1).join('\n') === b.split('\n').slice(1).join('\n')],
  ['TASKS.md', tasksMd()],
  ['PITCH.md', pitchMd()],
  ['DEMO_SCRIPT.md', demoMd()],
  ['DECISIONS.md', decisionsMd()],
  ['RISKS.md', risksMd()],
];
for (const f of ['ROADMAP.md', 'ARCHITECTURE.md', 'TECH_STACK.md', 'RESEARCH_PLAN.md', 'COMPETITIVE_ANALYSIS.md']) {
  const p = join(ROOT, f);
  if (!existsSync(p)) {
    console.warn(`Aviso: falta ${f}; se omiten sus secciones generadas.`);
    continue;
  }
  outputs.push([f, replaceSections(readFileSync(p, 'utf8'), f)]);
}

let stale = 0;
for (const [rel, content, same] of outputs) {
  const p = join(ROOT, rel);
  const cur = existsSync(p) ? readFileSync(p, 'utf8') : null;
  const equal = cur !== null && (same ? same(cur, content) : cur === content);
  if (CHECK) {
    if (!equal) {
      stale++;
      console.error(`Desactualizado: ${rel}`);
    }
  } else if (!equal) {
    writeFileSync(p, content);
    console.log(`Escrito ${rel}`);
  }
}
if (v.warnings.length) console.warn(`${v.warnings.length} advertencias en tasks.json (ver centro de operaciones → Ajustes).`);
console.log(`Plan ${include.join('+')}: termina en H${n1(plan.makespan)} · con P1: H${n1(planAll.makespan)} · ${tasksDoc.tasks.length} tareas.`);
if (CHECK && stale) {
  console.error(`${stale} archivo(s) desactualizado(s). Ejecuta: node scripts/build.mjs`);
  process.exit(1);
}
