// Pruebas del plan canónico y de los artefactos generados. Ejecutar: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const S = require(join(ROOT, 'ops-center', 'schedule.js'));
const json = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const doc = json('tasks.json');
const ids = new Set(doc.tasks.map((t) => t.id));
const members = new Set(doc.members.map((m) => m.id));
const EPS = 1e-6;

test('tasks.json valida sin errores ni advertencias', () => {
  const v = S.validate(doc);
  assert.deepEqual(v.errors, []);
  assert.deepEqual(v.warnings, []);
});

test('no hay ciclos de dependencias', () => {
  assert.equal(S.findCycle(doc.tasks), null);
});

test('ninguna tarea depende de otra de menor prioridad', () => {
  for (const t of doc.tasks) for (const d of t.deps) {
    const dep = doc.tasks.find((x) => x.id === d);
    assert.ok(S.rank(dep.priority) <= S.rank(t.priority), `${t.id} (${t.priority}) depende de ${d} (${dep.priority})`);
  }
});

test('el plan respeta dependencias y una tarea a la vez por persona', () => {
  for (const include of [['P0'], ['P0', 'P1']]) {
    const plan = S.schedule(doc, { include });
    assert.deepEqual(plan.unscheduled, []);
    for (const [id, p] of Object.entries(plan.byId)) {
      const t = doc.tasks.find((x) => x.id === id);
      for (const d of t.deps) if (plan.byId[d]) assert.ok(p.start >= plan.byId[d].end - EPS, `${id} empieza antes que ${d}`);
    }
    for (const m of doc.members) {
      const iv = plan.perMember[m.id].sequence.map((id) => plan.byId[id]).sort((a, b) => a.start - b.start);
      for (let i = 1; i < iv.length; i++) assert.ok(iv[i].start >= iv[i - 1].end - EPS, `${m.id} tiene tareas superpuestas`);
    }
  }
});

test('el alcance comprometido cabe en la capacidad de cada persona', () => {
  const plan = S.schedule(doc, { include: doc.settings.include_priorities });
  const cap = doc.settings.capacity_h;
  assert.ok(plan.makespan <= cap + EPS, `termina en H${plan.makespan} > ${cap}`);
  for (const m of doc.members) assert.ok(plan.perMember[m.id].end <= cap + EPS, `${m.id} termina en H${plan.perMember[m.id].end}`);
});

test('los hitos del alcance comprometido llegan a su meta', () => {
  const plan = S.schedule(doc, { include: doc.settings.include_priorities });
  for (const m of doc.milestones.filter((x) => x.target_h != null)) {
    const end = plan.milestoneEnd[m.id];
    if (end === undefined) continue;
    assert.ok(end <= m.target_h + EPS, `${m.id} termina en H${end} > meta H${m.target_h}`);
  }
});

test('la carga P0 está balanceada entre los 4 integrantes (±4 h)', () => {
  const plan = S.schedule(doc, { include: ['P0'] });
  const loads = doc.members.map((m) => plan.perMember[m.id].load);
  assert.ok(Math.max(...loads) - Math.min(...loads) <= 4, `cargas ${loads.join(', ')}`);
});

test('Javi tiene tareas desde la hora 0 que desbloquean a los devs', () => {
  const plan = S.schedule(doc, { include: ['P0'] });
  const first = plan.perMember.javi.sequence.map((id) => plan.byId[id]);
  assert.ok(first[0].start === 0, 'Javi debe empezar en H0');
  const unblocks = doc.tasks.filter((t) => t.owner !== 'javi' && t.deps.some((d) => doc.tasks.find((x) => x.id === d).owner === 'javi'));
  assert.ok(unblocks.length >= 3, 'las entregas de Javi deben desbloquear tareas técnicas');
});

test('la demo, la arquitectura y el pitch referencian entidades existentes', () => {
  const demo = json('data/demo.json');
  for (const s of demo.steps) {
    assert.ok(members.has(s.owner), `paso ${s.n}: responsable ${s.owner}`);
    for (const id of s.tasks) assert.ok(ids.has(id), `paso ${s.n}: tarea inexistente ${id}`);
  }
  const arch = json('data/architecture.json');
  const nodes = new Set(arch.nodes.map((n) => n.id));
  for (const n of arch.nodes) if (n.owner) assert.ok(members.has(n.owner), `nodo ${n.id}`);
  for (const e of arch.edges) assert.ok(nodes.has(e.from) && nodes.has(e.to), `arista ${e.from}→${e.to}`);
  for (const t of doc.tasks) if (t.component) assert.ok(nodes.has(t.component), `${t.id}: componente ${t.component}`);
  const states = new Set(arch.states.map((s) => s.id));
  for (const [a, b] of arch.transitions) assert.ok(states.has(a) && states.has(b), `transición ${a}→${b}`);
  for (const q of json('data/pitch.json').qa) assert.ok(members.has(q.owner), `pregunta sin responsable válido: ${q.q}`);
  for (const d of json('data/decisions.json').decisions) assert.ok(members.has(d.owner), `${d.id}`);
  for (const r of json('data/risks.json').risks) assert.ok(members.has(r.owner), `${r.id}`);
});

test('el pitch no usa evidencia sin fuente', () => {
  const ev = json('data/evidence.json').claims;
  const bad = ev.filter((c) => c.status === 'no_encontrado').map((c) => c.id);
  const pitch = JSON.stringify(json('data/pitch.json'));
  for (const id of bad) assert.ok(!new RegExp(`\\b${id}\\b`).test(pitch), `el pitch cita ${id}, que no tiene fuente`);
});

test('el caso de Providencia comparte revisiones, evidencia y ventana logística coherentes', () => {
  const mock = json('contracts/mock_data.json');
  const { base, alternatives, zone, constraints, history, logistics } = mock.case_inputs;
  const revisions = mock.revisions.map((r) => [r.version_id, r.pisos, r.altura_m]);
  assert.deepEqual(revisions, [['rev_A', 4, 12], ['rev_B', 6, 18], ['rev_C', 5, 15]]);
  assert.equal(mock.approved_version_id, 'rev_A');
  assert.equal(mock.project_version.project_id, mock.agent_input.project_id);
  assert.equal(mock.match_output.evaluation_id, mock.agent_input.evaluation_id);
  assert.equal(mock.match_output.version_id, mock.agent_input.version_id);
  assert.deepEqual(mock.project_version.sheet, mock.agent_input.sheet);
  assert.deepEqual(mock.match_output.matches, mock.agent_input.match_context);

  const requested = alternatives.find((a) => a.version_id === 'rev_B');
  const candidate = alternatives.find((a) => a.version_id === 'rev_C');
  assert.ok(requested.pisos > zone.pisos_max && requested.pisos * base.altura_entrepiso_m > zone.altura_max_m);
  assert.equal(candidate.pisos * candidate.superficie_planta_m2 - base.pisos * base.superficie_planta_m2,
    constraints.area_extra_min_m2);
  assert.equal(candidate.costo_uf, mock.revisions[2].costo_extra_uf);
  assert.equal(candidate.plazo_dias, mock.revisions[2].plazo_extra_dias);
  assert.equal(mock.revisions[2].status, 'pendiente');

  const records = mock.match_output.sanitary_records;
  assert.equal(records.length, history.sanitary_adjustments);
  assert.equal(mock.match_output.history_summary.eligible_count, history.comparables);
  assert.equal(records.reduce((sum, record) => sum + record.costo_ajuste_uf, 0) / records.length, history.mean_adjustment_uf);
  for (const record of records) {
    assert.match(record.evidence.locator, /Página \d+|!.+/);
    assert.match(record.evidence.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(record.evidence.data_origin, 'sintetico');
  }
  assert.equal(mock.supplier_draft.estado, 'pendiente_aprobacion_humana');

  const relevant = (closure) => closure.segment_id === logistics.delivery_segment &&
    closure.start_day <= logistics.delivery_end_day && closure.end_day >= logistics.delivery_start_day;
  assert.ok(relevant(mock.external_closure));
  assert.ok(mock.external_closure_controls.every((closure) => !relevant(closure)));
});

test('el margen de la demo distingue holgura, límite exacto e incumplimiento', () => {
  const fixture = json('contracts/mock_data.json');
  const { alternatives, constraints, logistics } = fixture.case_inputs;
  const candidate = alternatives.find((a) => a.version_id === 'rev_C');
  const ceiling = constraints.precio_venta_uf * (1 - constraints.margen_min_ratio);
  assert.equal(ceiling, 17850);
  const costs = logistics.storage_costs_uf.map((uf) => candidate.costo_uf + uf);
  assert.deepEqual(costs, [17800, 17850, 17900]);
  assert.deepEqual(costs.map((uf) => ceiling - uf), [50, 0, -50]);
  assert.deepEqual(costs.map((uf) => ((1 - uf / constraints.precio_venta_uf) * 100).toFixed(2)),
    ['15.24', '15.00', '14.76']);
  assert.equal(candidate.plazo_dias + logistics.storage_extra_days, 49);
  assert.ok(candidate.plazo_dias + logistics.wait_extra_days > constraints.plazo_extra_max_dias);
  const seconds = json('data/demo.json').steps.filter((s) => !s.optional).reduce((sum, step) => sum + step.seconds, 0);
  assert.equal(seconds, json('data/pitch.json').sections.find((s) => s.id === 'demo').seconds);
});

test('las cifras de mercado declaran si están verificadas', () => {
  const ok = new Set(['verificado', 'estimación', 'hipótesis']);
  for (const m of json('data/competitors.json').market) assert.ok(ok.has(m.status), `${m.metric}: estado ${m.status}`);
});

test('los archivos generados están al día (node scripts/build.mjs --check)', () => {
  execFileSync(process.execPath, [join(ROOT, 'scripts', 'build.mjs'), '--check'], { stdio: 'pipe' });
});

test('data.js carga los mismos datos que tasks.json', () => {
  const ctx = { window: {} };
  vm.runInNewContext(readFileSync(join(ROOT, 'ops-center', 'data.js'), 'utf8'), ctx);
  assert.equal(ctx.window.OPS_DATA.tasks.tasks.length, doc.tasks.length);
  assert.ok(ctx.window.OPS_DATA.data.architecture && ctx.window.OPS_DATA.data.demo);
  assert.equal(JSON.stringify(ctx.window.OPS_DATA.data.demo_contract), JSON.stringify(json('contracts/mock_data.json')));
});

test('app.js y schedule.js tienen sintaxis válida', () => {
  for (const f of ['app.js', 'schedule.js']) execFileSync(process.execPath, ['--check', join(ROOT, 'ops-center', f)]);
});

test('los documentos de planificación requeridos existen', () => {
  for (const f of ['PROJECT_CONTEXT.md', 'ARCHITECTURE.md', 'TASKS.md', 'tasks.json', 'ROADMAP.md', 'TECH_STACK.md', 'TEAM_RESPONSIBILITIES.md', 'API_CONTRACTS.md', 'DATA_MODEL.md', 'RESEARCH_PLAN.md', 'COMPETITIVE_ANALYSIS.md', 'PITCH.md', 'DEMO_SCRIPT.md', 'RISKS.md', 'DECISIONS.md', 'DEFINITION_OF_DONE.md']) {
    assert.ok(existsSync(join(ROOT, f)), `falta 02_planificacion/${f}`);
  }
});
