/*
 * Centro de operaciones del equipo GroundZero (hackathon CChC, Track 1).
 * Sin dependencias ni build: funciona abriendo index.html (file://) o con un servidor estático.
 * Fuente de verdad: 02_planificacion/tasks.json y 02_planificacion/data/*.json, empaquetados en data.js por
 * scripts/build.mjs. Abierto desde el repo, los cambios se guardan en localStorage de este navegador.
 * Publicado como artifact de claude.ai con la capacidad db, el estado (estados, notas, criterios,
 * decisiones, entrevistas, checklists y ajustes) se comparte en vivo con todo el equipo.
 */
(function () {
  'use strict';

  const BASE = window.OPS_DATA;
  const S = window.OpsSchedule;
  const view = document.getElementById('view');
  if (!BASE || !S) {
    view.innerHTML = '<div class="card warn"><h2>Faltan datos</h2><p>No se encontró <code>data.js</code> o <code>schedule.js</code>. Ejecuta <code>cd 02_planificacion && node scripts/build.mjs</code> y recarga.</p></div>';
    return;
  }
  const D = BASE.data;
  const KEY = 'hackcchc-ops-v1';
  const THEME_KEY = 'hackcchc-ops-theme';

  // ---------- Etiquetas ----------
  const STATUS_L = { backlog: 'Backlog', ready: 'Listo para empezar', in_progress: 'En curso', review: 'En revisión', blocked: 'Bloqueado', done: 'Hecho' };
  const PRI_L = { P0: 'Imprescindible', P1: 'Importante', P2: 'Deseable', P3: 'Visión' };
  const AREA_L = { core: 'Núcleo', frontend: 'Frontend', datos: 'Datos', agentes: 'Agentes', api: 'API', integracion: 'Integración', demo: 'Demo', investigacion: 'Investigación', pitch: 'Pitch' };
  const KIND_L = { open_source: 'Open source', open_core: 'Open core', freemium: 'Freemium', paid: 'Pago' };
  const HYP_L = { sin_validar: 'Sin validar', en_validacion: 'En validación', validada: 'Validada', refutada: 'Refutada', ajustada: 'Ajustada' };
  const EVI_L = { verificado: 'Verificado', parcialmente_verificado: 'Parcialmente verificado', no_encontrado: 'No encontrado', estimación: 'Estimación', estimacion: 'Estimación', hipótesis: 'Hipótesis', hipotesis: 'Hipótesis' };

  const NAV = [
    { grp: 'Operación' },
    { id: 'guia', name: 'Guía rápida', icon: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm-1 13h2v2h-2zm1-10a3 3 0 0 1 1.5 5.6c-.6.4-.5.8-.5 1.4h-2c0-1.2.3-2 1.3-2.6A1 1 0 1 0 11 9H9a3 3 0 0 1 3-3z' },
    { id: 'dashboard', name: 'Panel general', icon: 'M3 13h8V3H3zm10 8h8V11h-8zM3 21h8v-6H3zm10-18v6h8V3z' },
    { id: 'kanban', name: 'Kanban', icon: 'M4 4h4v16H4zm6 0h4v10h-4zm6 0h4v13h-4z' },
    { id: 'gantt', name: 'Cronograma', icon: 'M3 5h10v3H3zm4 5h12v3H7zm-2 5h8v3H5z' },
    { id: 'equipo', name: 'Equipo', icon: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 19c0-3 3-5 6-5s6 2 6 5zm12 0c0-1.5-.6-2.8-1.6-3.8.6-.1 1-.2 1.6-.2 3 0 6 2 6 4z' },
    { grp: 'Producto' },
    { id: 'arquitectura', name: 'Arquitectura', icon: 'M4 4h6v5H4zm10 0h6v5h-6zM9 15h6v5H9zM7 9v3h10V9M12 12v3' },
    { id: 'stack', name: 'Stack', icon: 'M12 3l9 5-9 5-9-5zm-9 9l9 5 9-5M3 16l9 5 9-5' },
    { id: 'demo', name: 'Demo', icon: 'M5 4l14 8-14 8z' },
    { grp: 'Negocio' },
    { id: 'investigacion', name: 'Investigación', icon: 'M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12zm5 11l5 5' },
    { id: 'pitch', name: 'Pitch', icon: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4' },
    { id: 'decisiones', name: 'Decisiones', icon: 'M5 4h14v16H5zM8 8h8M8 12h8M8 16h5' },
    { grp: '' },
    { id: 'ajustes', name: 'Ajustes y exportar', icon: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM4 12h2m12 0h2M12 4v2m0 12v2' },
  ];

  // ---------- Persistencia ----------
  // Modo "local": index.html abierto desde el repo; todo queda en localStorage de este navegador.
  // Modo "shared": artifact de claude.ai con base de datos; un documento por elemento editado,
  // visible en vivo para todo el equipo. "connecting": esperando la base (edición bloqueada).
  const IN_ARTIFACT = !!(window.claude && typeof window.claude.use === 'function');
  const COLL = { task: 'tasks', newTask: 'newtasks', decision: 'decisions', interview: 'interviews', hyp: 'hyp', decStatus: 'decstatus', check: 'checks', settings: 'settings' };
  const sync = { mode: IN_ARTIFACT ? 'connecting' : 'local', db: null, user: null, me: null, readOnly: false, stale: false, meta: {}, names: {}, parts: {} };
  function emptyStore() {
    return { v: 1, base: null, tasks: {}, newTasks: [], settings: {}, decisions: [], interviews: [], hyp: {}, checks: {}, decStatus: {} };
  }
  function loadStore() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return emptyStore();
      return Object.assign(emptyStore(), JSON.parse(raw));
    } catch (e) {
      return emptyStore();
    }
  }
  let store = IN_ARTIFACT ? emptyStore() : loadStore();
  let storageOk = true;
  function save() {
    if (sync.mode !== 'local') return;
    try {
      localStorage.setItem(KEY, JSON.stringify(store));
      storageOk = true;
    } catch (e) {
      storageOk = false;
      toast('No se pudo guardar en este navegador (almacenamiento bloqueado o lleno).');
    }
  }
  const shared = () => sync.mode === 'shared';
  const savedMsg = () => (shared() ? 'Guardado para el equipo' : 'Guardado en este navegador');
  const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  function canEdit() {
    if (sync.mode === 'connecting') {
      toast(sync.stale ? 'Sin conexión con el estado del equipo: los cambios no se guardan todavía.' : 'Conectando con el estado del equipo…');
      return false;
    }
    if (sync.readOnly) {
      toast('Solo lectura: tu acceso a esta página no permite guardar cambios.');
      return false;
    }
    return true;
  }
  // Guarda un elemento. Local: el store completo en localStorage. Compartido: un documento por elemento,
  // una escritura a la vez por documento (cola por ruta).
  const queues = {};
  function persist(kind, key, body) {
    if (sync.mode !== 'shared') return save();
    const path = COLL[kind] + '/' + String(key).replace(/[^A-Za-z0-9_.~:@+-]/g, '_');
    const ref = sync.db.doc(path);
    const doc = body ? Object.assign(JSON.parse(JSON.stringify(body)), { by: sync.me || null, at: Date.now() }) : null;
    const run = () => (doc ? ref.set(doc) : ref.delete());
    const retry = (e) => (e && e.code === 'unavailable' ? new Promise((r) => setTimeout(r, 400 + Math.random() * 800)).then(run) : Promise.reject(e));
    queues[path] = (queues[path] || Promise.resolve()).then(() => run().catch(retry)).catch(writeFailed);
  }
  function writeFailed(e) {
    const c = e && e.code;
    if (c === 'invalid_argument' || c === 'revoked' || c === 'not_granted') {
      sync.readOnly = true;
      banner();
      toast(c === 'invalid_argument' ? 'No se guardó: tu acceso a esta página es de solo lectura.' : 'Se perdió la conexión con el estado del equipo.');
    } else if (c === 'quota_exceeded') toast('La base compartida está llena: no se guardó el cambio.');
    else toast('No se pudo guardar el cambio (' + (c || 'error') + '). Reintenta en un momento.');
  }

  // ---------- Estado compartido (artifact) ----------
  function clean(d) {
    const o = JSON.parse(JSON.stringify(d || {}));
    delete o.by;
    delete o.at;
    return o;
  }
  function applyRemote() {
    const P = (c) => (sync.parts[c] || []).slice().sort((a, b) => (a[1].at || 0) - (b[1].at || 0));
    const tasks = {};
    const meta = {};
    for (const [id, d] of P('tasks')) {
      tasks[id] = clean(d);
      meta[id] = { by: d.by || null, at: d.at || 0, status: d.status };
    }
    store.tasks = tasks;
    sync.meta = meta;
    store.newTasks = P('newtasks').map(([id, d]) => Object.assign(clean(d), { id, isNew: true }));
    store.decisions = P('decisions').map(([key, d]) => Object.assign(clean(d), { key }));
    store.interviews = P('interviews').map(([key, d]) => Object.assign(clean(d), { key }));
    store.hyp = Object.fromEntries(P('hyp').map(([id, d]) => [id, d.value]));
    store.decStatus = Object.fromEntries(P('decstatus').map(([id, d]) => [id, d.value]));
    store.checks = {};
    for (const [, d] of P('checks')) if (d.list) (store.checks[d.list] = store.checks[d.list] || {})[d.i] = !!d.value;
    const st = P('settings').find((x) => x[0] === 'main');
    store.settings = st ? clean(st[1]) : {};
    resolveNames();
    schedule();
  }
  function resolveNames() {
    if (!sync.user || typeof sync.user.profiles !== 'function') return;
    const ids = [...new Set(Object.values(sync.meta).map((m) => m.by))].filter((id) => id && !(id in sync.names));
    if (!ids.length) return;
    for (const id of ids) sync.names[id] = '';
    Promise.resolve(sync.user.profiles(ids)).then((ps) => {
      for (const id of ids) sync.names[id] = (ps && ps[id] && ps[id].name) || '';
      schedule();
    }, () => {});
  }
  const nameOf = (id) => (id && sync.names[id]) || (id && id === sync.me ? 'Tú' : 'Alguien del equipo');
  function ago(at) {
    if (!at) return '';
    const min = Math.round((Date.now() - at) / 60000);
    if (min < 1) return 'hace un momento';
    if (min < 60) return 'hace ' + min + ' min';
    if (min < 24 * 60) return 'hace ' + Math.round(min / 60) + ' h';
    return new Date(at).toLocaleString('es-CL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }
  let queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    setTimeout(() => { queued = false; refresh(); }, 30);
  }
  // No redibuja mientras alguien escribe: espera a que el campo pierda el foco.
  function typing() {
    const a = document.activeElement;
    return !!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'checkbox' && a.type !== 'radio' && a.id !== 'q' && (view.contains(a) || layer().contains(a)));
  }
  function refresh() {
    buildModel();
    if (typing()) { ui.dirty = true; return; }
    ui.dirty = false;
    render();
    if (ui.drawer && layer().querySelector('.drawer')) openTask(ui.drawer, true);
  }
  document.addEventListener('focusout', () => setTimeout(() => { if (ui.dirty && !typing()) refresh(); }, 60));
  function banner() {
    const el = document.getElementById('banner');
    if (!el) return;
    let b;
    let t;
    if (sync.mode === 'local') {
      b = 'Los cambios se guardan solo en este navegador.';
      t = 'No se sincronizan entre dispositivos ni con el equipo: exporta <code>tasks.json</code> y haz commit en <code>02_planificacion/</code> para compartirlos.';
    } else if (sync.mode === 'connecting') {
      b = sync.stale ? 'Todavía no hay conexión con el estado del equipo.' : 'Conectando con el estado del equipo…';
      t = sync.stale ? 'Ves el plan base del repositorio; la edición se activa al reconectar.' : 'La edición se activa en cuanto llegan los datos.';
    } else if (sync.readOnly) {
      b = 'Solo lectura.';
      t = 'Ves el estado compartido del equipo, pero tu acceso no permite guardar. Pide al dueño de la página acceso de colaborador.';
    } else {
      b = 'Estado compartido con el equipo.';
      t = 'Estados, notas, criterios, decisiones, entrevistas, checklists y ajustes se guardan para todas las personas con acceso a esta página y se ven en vivo.' + (sync.stale ? ' <span class="crit">Sin conexión: puede estar desactualizado.</span>' : '');
    }
    el.className = 'banner ' + sync.mode + (sync.readOnly ? ' ro' : '');
    el.innerHTML = '<b>' + b + '</b> <span>' + t + '</span> <a href="#ajustes">Cómo colaborar</a>';
    const ex = document.getElementById('top-export');
    if (ex) ex.title = IN_ARTIFACT ? 'Copiar tasks.json con el estado actual' : 'Descargar tasks.json con tus cambios';
  }
  function subscribe() {
    const pending = new Set(Object.values(COLL));
    const timer = setTimeout(() => { if (pending.size) { sync.stale = true; banner(); } }, 10000);
    const listen = (c, tries) => {
      sync.db.collection(c).onSnapshot((snap) => {
        sync.parts[c] = snap.docs.filter((d) => d.exists).map((d) => [d.id, d.data()]);
        if (!snap.metadata.fromCache && pending.delete(c) && !pending.size) {
          clearTimeout(timer);
          sync.stale = false;
          if (sync.mode === 'connecting') sync.mode = 'shared';
          banner();
        }
        applyRemote();
      }, (e) => {
        if (e && e.code === 'unavailable' && tries < 3) return setTimeout(() => listen(c, tries + 1), 4000 * (tries + 1));
        if (e && e.code === 'revoked') sync.readOnly = true;
        sync.stale = true;
        clearTimeout(timer);
        banner();
      });
    };
    for (const c of Object.values(COLL)) listen(c, 0);
  }
  async function initSync() {
    if (!IN_ARTIFACT) return;
    banner();
    let db = null;
    try { db = await window.claude.use('db'); } catch (e) { db = null; }
    if (!db) {
      sync.mode = 'local';
      store = loadStore();
      banner();
      rerender();
      return;
    }
    sync.db = db;
    try { sync.user = await window.claude.use('user'); } catch (e) { sync.user = null; }
    if (sync.user) {
      try { sync.me = (await sync.user.id()) || null; } catch (e) { sync.me = null; }
      try { if ((await sync.user.can('data.write')) === false) sync.readOnly = true; } catch (e) { /* sin dato: deciden las escrituras */ }
    }
    banner();
    subscribe();
  }

  // ---------- Modelo combinado ----------
  let M = null; // { data, tasks, byId, plan, ... }
  function baseTasks() {
    return store.base || BASE.tasks;
  }
  function buildModel() {
    const src = baseTasks();
    const settings = Object.assign({}, src.settings, store.settings);
    const tasks = src.tasks
      .concat(store.newTasks)
      .map((t) => {
        const o = store.tasks[t.id] || {};
        const m = Object.assign({}, t);
        for (const k of ['status', 'owner', 'priority', 'estimate_h', 'notes']) if (o[k] !== undefined) m[k] = o[k];
        m.checks = o.checks || [];
        m.isNew = !!t.isNew;
        return m;
      });
    const data = Object.assign({}, src, { settings, tasks });
    const byId = new Map(tasks.map((t) => [t.id, t]));
    const dependents = new Map(tasks.map((t) => [t.id, []]));
    for (const t of tasks) for (const d of t.deps || []) if (dependents.has(d)) dependents.get(d).push(t.id);
    const include = settings.include_priorities || ['P0', 'P1'];
    const plan = S.schedule(data, { include });
    const planP0 = S.schedule(data, { include: ['P0'] });
    const planP01 = S.schedule(data, { include: ['P0', 'P1'] });
    const check = S.validate(data);
    const scope = tasks.filter((t) => include.includes(t.priority));
    const cuts = S.cutSuggestions(data, plan, settings.capacity_h, include);
    M = { data, settings, tasks, byId, dependents, plan, planP0, planP01, check, scope, include, cuts };
    return M;
  }
  function member(id) {
    return M.data.members.find((m) => m.id === id) || { id, name: id || '—', color: '#888' };
  }
  function depsPending(t) {
    return (t.deps || []).filter((d) => M.byId.get(d) && M.byId.get(d).status !== 'done');
  }

  // ---------- Tiempo ----------
  function clock() {
    const s = M.settings;
    if (!s.start_iso) return null;
    const start = new Date(s.start_iso).getTime();
    if (isNaN(start)) return null;
    const now = Date.now();
    const elapsed = (now - start) / 3600000;
    const total = Number(s.total_hours) || 38;
    const remaining = total - elapsed;
    const planHour = Math.max(0, Math.min(total, elapsed)) * ((Number(s.capacity_h) || total) / total);
    return { elapsed, remaining, total, planHour, started: elapsed >= 0, end: new Date(start + total * 3600000) };
  }
  function fmtH(h) {
    const neg = h < 0;
    h = Math.abs(h);
    const hh = Math.floor(h);
    const mm = Math.round((h - hh) * 60);
    return (neg ? '−' : '') + hh + ' h ' + String(mm === 60 ? 0 : mm).padStart(2, '0') + ' min';
  }
  const fmtN = (n, d) => Number(n).toLocaleString('es-CL', { maximumFractionDigits: d === undefined ? 1 : d });

  // ---------- Utilidades de HTML ----------
  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function url(u) {
    return /^https?:\/\//i.test(u || '') ? esc(u) : '#';
  }
  function ext(u, label) {
    if (!u) return '';
    return '<a href="' + url(u) + '" target="_blank" rel="noopener noreferrer">' + esc(label || shortUrl(u)) + '</a>';
  }
  function shortUrl(u) {
    try {
      const x = new URL(u);
      return x.hostname.replace(/^www\./, '') + (x.pathname.length > 1 ? x.pathname.slice(0, 28) + (x.pathname.length > 28 ? '…' : '') : '');
    } catch (e) {
      return u;
    }
  }
  const dot = (id) => '<span class="dot" style="background:' + esc(member(id).color) + '"></span>';
  const who = (id) => (id ? dot(id) + ' ' + esc(member(id).name) : '<span class="muted">—</span>');
  const pri = (p) => '<span class="pri ' + esc(p) + '" title="' + esc(PRI_L[p] || '') + '">' + esc(p) + '</span>';
  const st = (s) => '<span class="st ' + esc(s) + '">' + esc(STATUS_L[s] || s) + '</span>';
  const pct = (x) => Math.round(Math.max(0, Math.min(1, x || 0)) * 100);
  const bar = (x, cls) => '<div class="bar ' + (cls || '') + '" role="progressbar" aria-valuenow="' + pct(x) + '" aria-valuemin="0" aria-valuemax="100"><i style="width:' + pct(x) + '%"></i></div>';
  const taskLink = (id) => {
    const t = M.byId.get(id);
    if (!t) return '<span class="tid">' + esc(id) + '</span>';
    return '<button class="link" data-act="open-task" data-id="' + esc(id) + '"><span class="tid">' + esc(id) + '</span> <span class="ttl">' + esc(t.title) + '</span></button>';
  };
  const chipTask = (id) => '<button class="chip" data-act="open-task" data-id="' + esc(id) + '">' + (M.byId.get(id) ? dot(M.byId.get(id).owner) : '') + esc(id) + '</button>';
  function head(title, sub, right) {
    return '<div class="head"><div><h1>' + esc(title) + '</h1>' + (sub ? '<p>' + sub + '</p>' : '') + '</div>' + (right ? '<div class="row">' + right + '</div>' : '') + '</div>';
  }
  function tabs(group, items, current) {
    return '<div class="tabs" role="tablist">' + items.map((it) => '<button role="tab" aria-selected="' + (it[0] === current) + '" data-act="tab" data-group="' + esc(group) + '" data-tab="' + esc(it[0]) + '">' + esc(it[1]) + '</button>').join('') + '</div>';
  }
  function sumH(ts) {
    return ts.reduce((s, t) => s + (Number(t.estimate_h) || 0), 0);
  }
  function progress(ts) {
    const tot = sumH(ts);
    return tot ? sumH(ts.filter((t) => t.status === 'done')) / tot : 0;
  }

  // ---------- Estado de UI (no persistido) ----------
  const ui = {
    route: 'dashboard',
    sub: null,
    f: { owner: '', priority: '', milestone: '', area: '', critical: false, scope: 'plan' },
    tab: { inv: 'hipotesis', pitch: 's60', stack: 'decision' },
    arch: { sel: null, owner: '' },
    gantt: { deps: false, scope: 'plan' },
    q: '',
    confirmReset: false,
    drawer: null,
    dirty: false,
    acopio: null,
    shown: '',
  };

  // ---------- Vistas ----------
  const views = {};

  views.dashboard = function () {
    const c = clock();
    const s = M.settings;
    const scope = M.scope;
    const done = scope.filter((t) => t.status === 'done');
    const blocked = M.tasks.filter((t) => t.status === 'blocked');
    const inprog = M.tasks.filter((t) => t.status === 'in_progress');
    const prog = progress(scope);
    let expected = null;
    if (c && c.started) {
      const totalPlan = sumH(scope);
      const exp = scope.filter((t) => M.plan.byId[t.id] && M.plan.byId[t.id].end <= c.planHour);
      expected = totalPlan ? sumH(exp) / totalPlan : 0;
    }
    const ready = demoReadiness();
    let html = head('Panel general', esc(M.data.project.tagline), '<a class="btn" href="#kanban">Ir al kanban</a>');

    // Fila principal
    html += '<div class="hero">';
    html += '<div class="card clock"><div class="muted small">Tiempo restante</div>';
    if (c) {
      html += '<div class="kpi">' + (c.started ? fmtH(Math.max(0, c.remaining)) : 'Empieza en ' + fmtH(-c.elapsed)) + '</div>';
      html += '<div class="muted small" style="margin-top:6px">Fin estimado ' + esc(c.end.toLocaleString('es-CL', { weekday: 'short', hour: '2-digit', minute: '2-digit' })) + ' · hora de plan ≈ H' + fmtN(c.planHour) + '</div>';
    } else {
      html += '<div class="kpi" style="font-size:26px">Sin hora de inicio</div><p class="small muted">No hay horario oficial cargado. Ingresa la hora real de inicio en <a href="#ajustes" style="color:inherit">Ajustes</a>; el plan usa horas relativas (H0, H1…).</p>';
    }
    html += '</div>';
    html += kpiCard('Avance del alcance', pct(prog) + '<small>%</small>', bar(prog) + '<div class="small muted" style="margin-top:6px">' + fmtN(sumH(done)) + ' de ' + fmtN(sumH(scope)) + ' h · ' + M.include.join(' + ') + (expected !== null ? ' · esperado ' + pct(expected) + '%' : '') + '</div>');
    html += kpiCard('Tareas', done.length + '<small>/ ' + scope.length + ' hechas</small>', '<div class="small" style="margin-top:6px">' + inprog.length + ' en curso · <span class="' + (blocked.length ? 'crit' : '') + '">' + blocked.length + ' bloqueadas</span> · ' + (scope.length - done.length) + ' pendientes</div>');
    html += kpiCard('Preparación de la demo', pct(ready.ratio) + '<small>%</small>', bar(ready.ratio, 'accent') + '<div class="small muted" style="margin-top:6px">' + ready.ok + ' de ' + ready.total + ' pasos con sus tareas hechas · <a href="#demo">ver demo</a></div>');
    html += '</div>';

    // Alertas
    const alerts = [];
    if (M.check.errors.length) alerts.push('<b>' + M.check.errors.length + ' errores en el backlog:</b> ' + esc(M.check.errors.slice(0, 3).join(' · ')));
    for (const cu of M.cuts) {
      alerts.push(dot(cu.member) + ' <b>' + esc(member(cu.member).name) + '</b> termina en H' + fmtN(cu.over + Number(s.capacity_h)) + ', ' + fmtN(cu.over) + ' h sobre la capacidad (' + s.capacity_h + ' h). ' + (cu.cut.length ? 'Recorte sugerido: ' + cu.cut.map(chipTask).join(' ') : '') + (cu.stillOver > 0 ? ' <span class="crit">Aun recortando faltan ' + fmtN(cu.stillOver) + ' h: reasignar P0.</span>' : ''));
    }
    if (M.plan.makespan > Number(s.capacity_h)) alerts.push('El plan ' + M.include.join('+') + ' termina en H' + fmtN(M.plan.makespan) + ' y la capacidad es ' + s.capacity_h + ' h. Solo P0 termina en H' + fmtN(M.planP0.makespan) + '.');
    if (!M.include.includes('P1')) {
      const freeze = (M.data.milestones.find((m) => m.id === 'M4') || {}).target_h;
      const p1 = M.tasks.filter((t) => t.priority === 'P1' && t.status !== 'done');
      if (p1.length && freeze) alerts.push('<b>Stretch P1:</b> ' + p1.length + ' tareas (' + fmtN(sumH(p1)) + ' h) fuera del alcance comprometido. Holgura antes del freeze (H' + fmtN(freeze) + '): ' + M.data.members.map((m) => dot(m.id) + esc(m.name) + ' ' + fmtN(Math.max(0, freeze - freeBefore(m.id, freeze))) + ' h').join(' · ') + '. Tómalas solo si tu siguiente P0 está bloqueada o vas adelantado.');
    }
    if (blocked.length) alerts.push('<b>Bloqueadas:</b> ' + blocked.map((t) => chipTask(t.id)).join(' '));
    if (alerts.length) html += '<div class="card warn" style="margin-bottom:16px"><h3>Atención</h3><ul class="list">' + alerts.map((a) => '<li style="display:block">' + a + '</li>').join('') + '</ul></div>';

    // Hitos
    html += '<div class="card" style="margin-bottom:16px"><div class="row" style="justify-content:space-between"><h3>Hitos</h3><span class="small muted">Meta vs. fin según plan (horas de trabajo desde el inicio)</span></div><div class="ms" style="margin-top:8px">';
    for (const m of M.data.milestones.filter((x) => x.target_h !== null)) {
      const ts = M.tasks.filter((t) => t.milestone === m.id && M.include.includes(t.priority));
      const p = progress(ts);
      const planEnd = M.plan.milestoneEnd[m.id];
      const isDone = ts.length && ts.every((t) => t.status === 'done');
      const late = !isDone && ((planEnd && planEnd > m.target_h + 0.01) || (c && c.started && c.planHour > m.target_h));
      html += '<div class="m ' + (isDone ? 'done' : late ? 'late' : '') + '" title="' + esc(m.description) + '"><b>' + esc(m.id) + ' · ' + esc(m.name) + '</b><span class="muted">Meta H' + fmtN(m.target_h) + (planEnd ? ' · plan H' + fmtN(planEnd) : '') + '</span>' + bar(p) + '<span class="tiny muted">' + pct(p) + '% · ' + ts.length + ' tareas' + (isDone ? ' · <span class="yes">cumplido</span>' : late ? ' · <span class="crit">en riesgo</span>' : '') + '</span></div>';
    }
    html += '</div></div>';

    // Equipo
    html += '<div class="grid g4" style="margin-bottom:16px">';
    for (const m of M.data.members) html += memberCard(m, true);
    html += '</div>';

    // Cadena crítica
    html += '<div class="card"><div class="row" style="justify-content:space-between"><h3>Cadena crítica</h3><span class="small muted">Plan ' + M.include.join('+') + ' termina en H' + fmtN(M.plan.makespan) + '. Atrasar cualquiera de estas atrasa el pitch.</span></div><div class="chain" style="margin-top:8px">' + M.plan.criticalIds.map((id, i) => (i ? '<span class="muted">→</span>' : '') + chipTask(id).replace('class="chip"', 'class="chip' + (M.byId.get(id).status === 'done' ? ' on' : '') + '"')).join('') + '</div></div>';
    if (shared()) {
      const recent = Object.entries(sync.meta).filter(([id, m]) => m.at && M.byId.get(id)).sort((a, b) => b[1].at - a[1].at).slice(0, 8);
      html += '<div class="card" style="margin-top:16px"><div class="row" style="justify-content:space-between"><h3>Actividad reciente del equipo</h3><span class="small muted">Últimas tareas cambiadas en esta página</span></div>' +
        (recent.length ? '<ul class="list" style="margin-top:8px">' + recent.map(([id, m]) => '<li>' + taskLink(id) + st(M.byId.get(id).status) + ' <span class="small muted">' + esc(nameOf(m.by)) + ' · ' + esc(ago(m.at)) + '</span></li>').join('') + '</ul>' : '<p class="small muted">Todavía nadie cambió una tarea. Abre una tarjeta del kanban y cambia su estado para empezar.</p>') + '</div>';
    }
    return html;
  };
  function freeBefore(mid, limit) {
    // Horas ocupadas por P0 del integrante antes del límite (para calcular holgura antes del freeze).
    let busy = 0;
    for (const id of (M.planP0.perMember[mid] || { sequence: [] }).sequence) {
      const p = M.planP0.byId[id];
      busy += Math.max(0, Math.min(p.end, limit) - Math.min(p.start, limit));
    }
    return busy;
  }
  function kpiCard(label, value, extra) {
    return '<div class="card"><div class="muted small">' + esc(label) + '</div><div class="kpi">' + value + '</div>' + (extra || '') + '</div>';
  }
  function memberCard(m, compact) {
    const mine = M.scope.filter((t) => t.owner === m.id);
    const p = progress(mine);
    const pm = M.plan.perMember[m.id] || { load: 0, end: 0 };
    const cap = Number(M.settings.capacity_h);
    const next = nextAction(m.id);
    let html = '<div class="card member-card" style="--c:' + esc(m.color) + '">';
    html += '<div class="row" style="justify-content:space-between"><h3><a href="#equipo-' + esc(m.id) + '" style="color:inherit;text-decoration:none">' + esc(m.name) + '</a></h3><span class="small muted">' + pct(p) + '%</span></div>';
    html += '<div class="small muted">' + esc(m.role) + '</div>' + bar(p);
    html += '<div class="small" style="margin-top:6px">Carga ' + fmtN(pm.load) + ' h · termina H' + fmtN(pm.end) + (pm.end > cap + 0.01 ? ' <span class="crit">(+' + fmtN(pm.end - cap) + ' h)</span>' : '') + '</div>';
    html += '<div class="next"><b>Siguiente:</b> ' + next.html + '</div>';
    if (!compact) html += '<p class="small" style="margin-top:8px">' + esc(m.focus) + '</p>';
    return html + '</div>';
  }
  function nextAction(mid) {
    const seq = (M.plan.perMember[mid] || { sequence: [] }).sequence;
    const pend = seq.map((id) => M.byId.get(id)).filter((t) => t && t.status !== 'done');
    const doing = pend.find((t) => t.status === 'in_progress' || t.status === 'review');
    if (doing) return { task: doing, html: 'continuar ' + taskLink(doing.id) };
    const free = pend.find((t) => t.status !== 'blocked' && depsPending(t).length === 0);
    if (free) return { task: free, html: 'empezar ' + taskLink(free.id) };
    if (!pend.length) return { task: null, html: 'todo lo planificado está hecho. Ayuda en la cadena crítica.' };
    const t = pend[0];
    const waits = depsPending(t);
    return { task: t, html: 'esperando ' + waits.map((d) => chipTask(d)).join(' ') + ' para ' + taskLink(t.id) };
  }
  function demoReadiness() {
    const steps = (D.demo.steps || []).filter((s) => !s.optional);
    let ok = 0;
    for (const s of steps) if (s.tasks.every((id) => !M.byId.get(id) || M.byId.get(id).status === 'done')) ok++;
    return { ok, total: steps.length, ratio: steps.length ? ok / steps.length : 0 };
  }

  // Guía rápida: los 16 criterios de éxito del brief, respondidos con enlaces a la vista que los detalla.
  views.guia = function () {
    const G = D.guide;
    let html = head('Guía rápida', 'Las preguntas que cualquier integrante debe poder responder al abrir este centro. Cada respuesta enlaza a la vista con el detalle.');
    html += '<div class="grid g2">' + G.questions.map((x, i) => '<div class="card"><div class="row" style="justify-content:space-between;align-items:flex-start"><h3>' + (i + 1) + '. ' + esc(x.q) + '</h3><a class="btn sm" href="' + esc(x.link) + '">' + esc(x.label) + ' →</a></div><p class="small">' + esc(x.a) + '</p></div>').join('') + '</div>';
    html += '<div class="card" style="margin-top:16px"><h3>Los 12 diferenciadores y cómo los cumple el diseño</h3><div class="grid g3" style="margin-top:10px">' + G.differentiators.map((d) => '<div><b class="small">' + d.n + '. ' + esc(d.name) + '</b><div class="small muted">' + esc(d.how) + '</div></div>').join('') + '</div></div>';
    return html;
  };

  // Kanban
  views.kanban = function () {
    const f = ui.f;
    const crit = new Set(M.plan.criticalIds);
    let ts = M.tasks.filter((t) => {
      if (f.scope === 'plan' && !M.include.includes(t.priority) && !t.isNew) return false;
      if (f.owner && t.owner !== f.owner && !(t.collab || []).includes(f.owner)) return false;
      if (f.priority && t.priority !== f.priority) return false;
      if (f.milestone && t.milestone !== f.milestone) return false;
      if (f.area && t.area !== f.area) return false;
      if (f.critical && !crit.has(t.id)) return false;
      return matchQ(t, ui.q);
    });
    ts.sort((a, b) => ((M.plan.byId[a.id] || { start: 999 }).start - (M.plan.byId[b.id] || { start: 999 }).start) || a.id.localeCompare(b.id));
    let html = head('Kanban', 'Arrastra una tarjeta para cambiar su estado, o ábrela para editar responsable, prioridad y estimación. ' + ts.length + ' tareas visibles.', '<button class="btn primary" data-act="new-task">+ Nueva tarea</button>');
    html += filtersBar();
    html += '<div class="board">';
    for (const stt of S.STATUSES) {
      const col = ts.filter((t) => t.status === stt);
      html += '<section class="col" data-drop="' + stt + '" aria-label="' + esc(STATUS_L[stt]) + '"><h3><span>' + esc(STATUS_L[stt]) + '</span><span class="muted">' + col.length + ' · ' + fmtN(sumH(col)) + ' h</span></h3>';
      html += col.map((t) => card(t, crit)).join('') || '<div class="empty">Sin tareas</div>';
      html += '</section>';
    }
    return html + '</div>';
  };
  function card(t, crit) {
    const waits = depsPending(t);
    const p = M.plan.byId[t.id];
    return '<button class="tcard' + (crit.has(t.id) ? ' critical' : '') + '" draggable="true" data-drag="' + esc(t.id) + '" data-act="open-task" data-id="' + esc(t.id) + '" style="--c:' + esc(member(t.owner).color) + '">' +
      '<div class="meta"><span class="tid">' + esc(t.id) + '</span>' + pri(t.priority) + (crit.has(t.id) ? '<span class="crit" title="Cadena crítica">● crítica</span>' : '') + '</div>' +
      '<span class="ttl">' + esc(t.title) + '</span>' +
      '<div class="meta">' + dot(t.owner) + esc(member(t.owner).name) + ' · ' + fmtN(t.estimate_h) + ' h' + (p ? ' · H' + fmtN(p.start) + '–' + fmtN(p.end) : '') + (t.milestone ? ' · ' + esc(t.milestone) : '') + '</div>' +
      (waits.length && t.status !== 'done' ? '<div class="wait">Espera: ' + waits.map(esc).join(', ') + '</div>' : '') +
      '</button>';
  }
  function filtersBar() {
    const f = ui.f;
    const sel = (key, label, opts) => '<select class="inline" data-change="filter" data-key="' + key + '" aria-label="' + esc(label) + '"><option value="">' + esc(label) + '</option>' + opts.map((o) => '<option value="' + esc(o[0]) + '"' + (f[key] === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select>';
    return '<div class="filters">' +
      M.data.members.map((m) => '<button class="chip' + (f.owner === m.id ? ' on' : '') + '" data-act="filter-owner" data-id="' + esc(m.id) + '">' + dot(m.id) + esc(m.name) + '</button>').join('') +
      sel('priority', 'Prioridad', S.PRIORITIES.map((p) => [p, p + ' · ' + PRI_L[p]])) +
      sel('milestone', 'Hito', M.data.milestones.map((m) => [m.id, m.id + ' · ' + m.name])) +
      sel('area', 'Área', Object.keys(AREA_L).map((a) => [a, AREA_L[a]])) +
      '<select class="inline" data-change="filter" data-key="scope" aria-label="Alcance"><option value="plan"' + (f.scope === 'plan' ? ' selected' : '') + '>Alcance del plan (' + esc(M.include.join('+')) + ')</option><option value="all"' + (f.scope === 'all' ? ' selected' : '') + '>Todas las prioridades</option></select>' +
      '<label class="chip"><input type="checkbox" data-change="filter-critical"' + (f.critical ? ' checked' : '') + '> Solo cadena crítica</label>' +
      (f.owner || f.priority || f.milestone || f.area || f.critical || ui.q ? '<button class="btn sm ghost" data-act="clear-filters">Limpiar filtros</button>' : '') +
      '</div>';
  }
  function matchQ(t, q) {
    if (!q) return true;
    q = q.toLowerCase();
    return [t.id, t.title, t.description, (t.files || []).join(' '), t.deliverable].join(' ').toLowerCase().includes(q);
  }

  // Equipo
  views.equipo = function () {
    const mid = ui.sub && M.data.members.some((m) => m.id === ui.sub) ? ui.sub : M.data.members[0].id;
    const m = member(mid);
    const seq = (M.plan.perMember[mid] || { sequence: [] }).sequence;
    const mine = M.tasks.filter((t) => t.owner === mid);
    const outOfPlan = mine.filter((t) => !seq.includes(t.id));
    const collab = M.tasks.filter((t) => (t.collab || []).includes(mid));
    let html = head('Equipo', 'Vista por integrante: secuencia planificada, dependencias y siguiente acción recomendada.');
    html += '<div class="tabs">' + M.data.members.map((x) => '<a class="btn' + (x.id === mid ? ' primary' : '') + '" href="#equipo-' + esc(x.id) + '">' + dot(x.id) + ' ' + esc(x.name) + '</a>').join('') + '</div>';
    html += '<div class="grid g2" style="margin-bottom:16px">' + memberCard(m, false);
    // Dependencias cruzadas
    const iWait = [];
    const waitMe = [];
    for (const t of mine) for (const d of depsPending(t)) if (M.byId.get(d).owner !== mid) iWait.push([t.id, d]);
    for (const t of M.tasks) if (t.owner !== mid && t.status !== 'done') for (const d of t.deps || []) { const dt = M.byId.get(d); if (dt && dt.owner === mid && dt.status !== 'done') waitMe.push([t.id, d]); }
    html += '<div class="card"><h3>Dependencias con el equipo</h3>';
    html += '<h4 class="small muted" style="margin:8px 0 4px">' + esc(m.name) + ' espera de otros</h4>' + (iWait.length ? '<ul class="list">' + iWait.slice(0, 8).map((x) => '<li>' + chipTask(x[1]) + '<span class="muted">→</span>' + chipTask(x[0]) + '</li>').join('') + '</ul>' : '<div class="empty">Nada pendiente de otros.</div>');
    html += '<h4 class="small muted" style="margin:12px 0 4px">Otros esperan de ' + esc(m.name) + '</h4>' + (waitMe.length ? '<ul class="list">' + waitMe.slice(0, 10).map((x) => '<li>' + chipTask(x[1]) + '<span class="muted">→</span>' + chipTask(x[0]) + '</li>').join('') + '</ul>' : '<div class="empty">Nadie espera entregables pendientes.</div>');
    html += '</div></div>';
    html += '<div class="card"><h3>Secuencia planificada (' + esc(M.include.join('+')) + ')</h3><div class="scroll"><table class="stack"><thead><tr><th>Horario</th><th>Tarea</th><th>Prioridad</th><th>Estado</th><th>Entregable</th><th>Depende de</th></tr></thead><tbody>';
    for (const id of seq) {
      const t = M.byId.get(id);
      const p = M.plan.byId[id];
      html += '<tr><td data-l="Horario" class="tid">H' + fmtN(p.start) + '–' + fmtN(p.end) + (p.critical ? ' <span class="crit">●</span>' : '') + '</td><td data-l="Tarea">' + taskLink(id) + '</td><td data-l="Prioridad">' + pri(t.priority) + '</td><td data-l="Estado">' + st(t.status) + '</td><td data-l="Entregable" class="small">' + esc(t.deliverable) + '</td><td data-l="Depende de">' + (t.deps || []).map(chipTask).join(' ') + '</td></tr>';
    }
    html += '</tbody></table></div></div>';
    if (outOfPlan.length) html += '<div class="card" style="margin-top:16px"><h3>Fuera del alcance actual</h3><ul class="list">' + outOfPlan.map((t) => '<li>' + pri(t.priority) + taskLink(t.id) + '</li>').join('') + '</ul></div>';
    if (collab.length) html += '<div class="card" style="margin-top:16px"><h3>Colabora en</h3><ul class="list">' + collab.map((t) => '<li>' + who(t.owner) + ' ' + taskLink(t.id) + ' ' + st(t.status) + '</li>').join('') + '</ul></div>';
    return html;
  };

  // Gantt
  views.gantt = function () {
    const plan = ui.gantt.scope === 'p01' ? M.planP01 : M.plan;
    const members = M.data.members;
    const pxh = 34;
    const left = 110;
    const laneH = 64;
    const top = 34;
    const horizon = Math.max(Math.ceil(plan.makespan) + 1, Number(M.settings.capacity_h) + 1, 30);
    const W = left + horizon * pxh + 20;
    const H = top + members.length * laneH + 40;
    const c = clock();
    let svg = '<svg class="gantt" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Cronograma por integrante">';
    for (let h = 0; h <= horizon; h++) {
      const x = left + h * pxh;
      svg += '<line class="grid" x1="' + x + '" y1="' + (top - 6) + '" x2="' + x + '" y2="' + (H - 30) + '" stroke-width="' + (h % 4 === 0 ? 1 : 0.4) + '"/>';
      if (h % 2 === 0) svg += '<text class="axis" x="' + x + '" y="' + (top - 12) + '" text-anchor="middle">H' + h + '</text>';
    }
    const cap = Number(M.settings.capacity_h);
    svg += '<line x1="' + (left + cap * pxh) + '" y1="' + (top - 6) + '" x2="' + (left + cap * pxh) + '" y2="' + (H - 30) + '" stroke="var(--bad)" stroke-width="2"/><text class="ms-l" x="' + (left + cap * pxh + 4) + '" y="' + (H - 16) + '">Capacidad H' + cap + '</text>';
    for (const m of M.data.milestones.filter((x) => x.target_h !== null)) {
      const x = left + m.target_h * pxh;
      svg += '<line x1="' + x + '" y1="' + (top - 6) + '" x2="' + x + '" y2="' + (H - 30) + '" stroke="var(--sky-ink)" stroke-dasharray="4 4"/><text class="ms-l" x="' + (x + 3) + '" y="' + (H - 32 + (m.id.charCodeAt(1) % 2) * 12) + '">' + esc(m.id) + '</text>';
    }
    if (c && c.started) {
      const x = left + c.planHour * pxh;
      svg += '<line x1="' + x + '" y1="' + (top - 10) + '" x2="' + x + '" y2="' + (H - 30) + '" stroke="var(--accent)" stroke-width="2"/><text class="ms-l" x="' + (x + 3) + '" y="' + (top - 2) + '" fill="var(--accent)">ahora</text>';
    }
    members.forEach((m, i) => {
      const y = top + i * laneH;
      svg += '<rect x="0" y="' + y + '" width="' + W + '" height="' + laneH + '" fill="' + (i % 2 ? 'transparent' : 'var(--sunk)') + '" opacity=".6"/>';
      svg += '<circle cx="14" cy="' + (y + laneH / 2) + '" r="5" fill="' + esc(m.color) + '"/><text class="lane-l" x="26" y="' + (y + laneH / 2 + 4) + '">' + esc(m.name) + '</text>';
    });
    const pos = {};
    for (const id in plan.byId) {
      const t = M.byId.get(id);
      const p = plan.byId[id];
      const li = members.findIndex((m) => m.id === t.owner);
      const x = left + p.start * pxh;
      const w = Math.max(4, (p.end - p.start) * pxh - 2);
      const y = top + li * laneH + 12;
      pos[id] = { x, y, w };
      const doneO = t.status === 'done' ? 0.45 : 1;
      svg += '<g class="bar" data-act="open-task" data-id="' + esc(id) + '" tabindex="0" role="button" aria-label="' + esc(id + ' ' + t.title) + '"><title>' + esc(id + ' · ' + t.title + ' · H' + fmtN(p.start) + '–' + fmtN(p.end) + ' · ' + STATUS_L[t.status]) + '</title>';
      svg += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + (laneH - 24) + '" rx="5" fill="' + esc(member(t.owner).color) + '" opacity="' + doneO + '"' + (p.critical ? ' stroke="var(--accent)" stroke-width="3"' : '') + '/>';
      if (t.area === 'integracion') svg += '<path d="M' + (x + w - 9) + ' ' + (y + 3) + 'l6 0l-3 6z" fill="#fff"/>';
      if (w > 30) svg += '<text class="lbl" x="' + (x + 5) + '" y="' + (y + 16) + '">' + esc(w > 62 ? id : id.split('-')[1] || id) + '</text>';
      if (w > 62) svg += '<text class="lbl" x="' + (x + 5) + '" y="' + (y + 30) + '" opacity=".85">' + esc(fmtN(t.estimate_h) + ' h' + (t.status === 'done' ? ' ✓' : '')) + '</text>';
      svg += '</g>';
    }
    if (ui.gantt.deps) {
      for (const id in plan.byId) {
        const t = M.byId.get(id);
        for (const d of t.deps || []) {
          if (!pos[d] || !pos[id]) continue;
          const a = pos[d];
          const b = pos[id];
          const x1 = a.x + a.w;
          const y1 = a.y + (laneH - 24) / 2;
          const x2 = b.x;
          const y2 = b.y + (laneH - 24) / 2;
          const cross = M.byId.get(d).owner !== t.owner;
          if (!cross) continue;
          svg += '<path d="M' + x1 + ' ' + y1 + ' C ' + (x1 + 20) + ' ' + y1 + ', ' + (x2 - 20) + ' ' + y2 + ', ' + x2 + ' ' + y2 + '" fill="none" stroke="var(--muted)" stroke-width="1" opacity=".7"/>';
        }
      }
    }
    svg += '</svg>';
    let html = head('Cronograma', 'Plan en horas de trabajo desde el inicio (H0). Cada integrante hace una tarea a la vez y ninguna empieza antes que sus dependencias. Borde naranjo: cadena crítica. Triángulo: punto de integración.',
      '<select class="inline" data-change="gantt-scope" aria-label="Alcance"><option value="plan"' + (ui.gantt.scope === 'plan' ? ' selected' : '') + '>Alcance del plan (' + esc(M.include.join('+')) + ')</option><option value="p01"' + (ui.gantt.scope === 'p01' ? ' selected' : '') + '>P0 + P1 (stretch)</option></select>' +
      '<label class="chip"><input type="checkbox" data-change="gantt-deps"' + (ui.gantt.deps ? ' checked' : '') + '> Dependencias entre personas</label>');
    html += '<div class="gwrap">' + svg + '</div>';
    html += '<div class="grid g2" style="margin-top:16px"><div class="card"><h3>Hitos</h3><table><thead><tr><th>Hito</th><th>Meta</th><th>Plan</th><th>Verificación</th></tr></thead><tbody>' +
      M.data.milestones.filter((m) => m.target_h !== null).map((m) => {
        const e = plan.milestoneEnd[m.id];
        return '<tr><td><b>' + esc(m.id) + '</b> ' + esc(m.name) + '</td><td>H' + fmtN(m.target_h) + '</td><td class="' + (e > m.target_h + 0.01 ? 'crit' : '') + '">' + (e ? 'H' + fmtN(e) : '—') + '</td><td class="small">' + esc(m.verification) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    html += '<div class="card"><h3>Carga por integrante</h3><table><thead><tr><th>Integrante</th><th>Horas</th><th>Termina</th><th>Holgura</th></tr></thead><tbody>' +
      M.data.members.map((m) => {
        const pm = plan.perMember[m.id];
        const slack = Number(M.settings.capacity_h) - pm.end;
        return '<tr><td>' + who(m.id) + '</td><td>' + fmtN(pm.load) + ' h (' + pm.count + ')</td><td>H' + fmtN(pm.end) + '</td><td class="' + (slack < 0 ? 'crit' : '') + '">' + fmtN(slack) + ' h</td></tr>';
      }).join('') + '</tbody></table><p class="small muted" style="margin-top:8px">Plan termina en H' + fmtN(plan.makespan) + '. Huecos en una fila = espera por dependencias: úsalos para P1/P2 o para ayudar en la cadena crítica.</p></div></div>';
    return html;
  };

  // Arquitectura
  views.arquitectura = function () {
    const A = D.architecture;
    const nw = 168;
    const nh = 58;
    const cw = 206;
    const rh = 86;
    const ox = 14;
    const oy = 40;
    const W = ox * 2 + A.columns.length * cw - (cw - nw);
    const rows = Math.max.apply(null, A.nodes.map((n) => n.row)) + 1;
    const H = oy + rows * rh + 10;
    const sel = ui.arch.sel;
    const fo = ui.arch.owner;
    const P = {};
    for (const n of A.nodes) P[n.id] = { x: ox + n.col * cw, y: oy + n.row * rh };
    const related = new Set();
    if (sel) {
      related.add(sel);
      for (const e of A.edges) if (e.from === sel || e.to === sel) { related.add(e.from); related.add(e.to); }
    }
    const COLORS = { data: 'var(--sky-ink)', control: 'var(--ink)', monitor: 'var(--accent)' };
    let svg = '<svg class="arch" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Diagrama de componentes"><defs>' +
      Object.keys(COLORS).map((k) => '<marker id="ar-' + k + '" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="' + COLORS[k] + '"/></marker>').join('') + '</defs>';
    A.columns.forEach((c, i) => { svg += '<text class="col-l" x="' + (ox + i * cw) + '" y="22">' + esc(c) + '</text>'; });
    for (const e of A.edges) {
      const a = P[e.from];
      const b = P[e.to];
      if (!a || !b) continue;
      let x1, y1, x2, y2, d;
      if (a.x === b.x) {
        x1 = a.x + nw / 2; y1 = a.y + (b.y > a.y ? nh : 0); x2 = b.x + nw / 2; y2 = b.y + (b.y > a.y ? 0 : nh);
        d = 'M' + x1 + ' ' + y1 + ' L ' + x2 + ' ' + y2;
      } else {
        const fwd = b.x > a.x;
        x1 = a.x + (fwd ? nw : 0); y1 = a.y + nh / 2; x2 = b.x + (fwd ? 0 : nw); y2 = b.y + nh / 2;
        const dx = Math.max(30, Math.abs(x2 - x1) / 2) * (fwd ? 1 : -1);
        d = 'M' + x1 + ' ' + y1 + ' C ' + (x1 + dx) + ' ' + y1 + ', ' + (x2 - dx) + ' ' + y2 + ', ' + x2 + ' ' + y2;
      }
      const on = !sel || e.from === sel || e.to === sel;
      svg += '<path d="' + d + '" fill="none" stroke="' + COLORS[e.type] + '" stroke-width="' + (sel && on ? 2.2 : 1.3) + '"' + (e.type === 'monitor' ? ' stroke-dasharray="5 4"' : '') + ' marker-end="url(#ar-' + e.type + ')" class="' + (on ? '' : 'dim') + '"><title>' + esc(e.label || '') + '</title></path>';
    }
    for (const n of A.nodes) {
      const p = P[n.id];
      const dim = (sel && !related.has(n.id)) || (fo && n.owner !== fo);
      const ts = M.tasks.filter((t) => t.component === n.id && M.include.includes(t.priority));
      const pr = progress(ts);
      svg += '<g class="node' + (sel === n.id ? ' sel' : '') + (dim ? ' dim' : '') + '" data-act="arch-node" data-id="' + esc(n.id) + '" tabindex="0" role="button" aria-label="' + esc(n.name) + '">';
      svg += '<rect x="' + p.x + '" y="' + p.y + '" width="' + nw + '" height="' + nh + '" rx="8"/>';
      if (n.owner) svg += '<rect x="' + p.x + '" y="' + p.y + '" width="5" height="' + nh + '" rx="2" fill="' + esc(member(n.owner).color) + '" style="stroke:none"/>';
      svg += '<text x="' + (p.x + 14) + '" y="' + (p.y + 23) + '" font-size="13" font-weight="600">' + esc(n.name.length > 22 ? n.name.slice(0, 21) + '…' : n.name) + '</text>';
      svg += '<text x="' + (p.x + 14) + '" y="' + (p.y + 42) + '" font-size="11" style="fill:var(--muted)">' + esc((n.owner ? member(n.owner).name : n.kind) + (ts.length ? ' · ' + pct(pr) + '% · ' + ts.length + ' tareas' : '')) + '</text>';
      if (ts.length) svg += '<rect x="' + (p.x + 14) + '" y="' + (p.y + nh - 8) + '" width="' + ((nw - 28) * pr) + '" height="3" rx="1.5" fill="var(--ok)" style="stroke:none"/>';
      svg += '</g>';
    }
    svg += '</svg>';

    let side = '<p class="small muted" style="margin:8px 2px 0">Selecciona un componente para ver qué hace, su contrato, su dueño y sus tareas.</p>';
    const n = A.nodes.find((x) => x.id === sel);
    if (n) {
      const ts = M.tasks.filter((t) => t.component === n.id);
      side = '<div class="card" style="margin-top:12px"><div class="row" style="justify-content:space-between"><h3>' + esc(n.name) + '</h3><button class="btn sm ghost" data-act="arch-node" data-id="">Cerrar</button></div><div class="grid g2"><div>' +
        '<p class="small">' + esc(n.desc) + '</p>' +
        '<table class="small"><tbody><tr><th>Dueño</th><td>' + who(n.owner) + '</td></tr><tr><th>Tecnología</th><td>' + esc(n.tech) + '</td></tr><tr><th>Contrato</th><td><code>' + esc(n.contract || '—') + '</code></td></tr><tr><th>Entradas</th><td>' + esc((n.inputs || []).join(', ') || '—') + '</td></tr><tr><th>Salidas</th><td>' + esc((n.outputs || []).join(', ') || '—') + '</td></tr></tbody></table>' +
        '</div><div><h4 class="small muted" style="margin:0 0 4px">Conexiones</h4><ul class="list small">' + A.edges.filter((e) => e.from === n.id || e.to === n.id).map((e) => '<li>' + (e.from === n.id ? '→ ' + esc(nodeName(e.to)) : '← ' + esc(nodeName(e.from))) + ' <span class="muted">' + esc(e.label || e.type) + '</span></li>').join('') + '</ul>' +
        '<h4 class="small muted" style="margin:12px 0 4px">Tareas (' + ts.length + ')</h4>' + (ts.length ? '<ul class="list">' + ts.map((t) => '<li>' + pri(t.priority) + taskLink(t.id) + st(t.status) + '</li>').join('') + '</ul>' : '<div class="empty">Sin tareas asociadas.</div>') + '</div></div></div>';
    }

    let html = head('Arquitectura', 'Componentes del sistema multiagente, quién es dueño de cada uno y cómo fluye la información. El avance de cada componente sale de sus tareas.');
    html += '<div class="filters">' + '<button class="chip' + (!fo ? ' on' : '') + '" data-act="arch-owner" data-id="">Todos</button>' + M.data.members.map((m) => '<button class="chip' + (fo === m.id ? ' on' : '') + '" data-act="arch-owner" data-id="' + esc(m.id) + '">' + dot(m.id) + esc(m.name) + '</button>').join('') +
      '<span class="legend" style="margin-left:auto"><span><i style="background:var(--sky-ink)"></i>Datos</span><span><i style="background:var(--ink)"></i>Control</span><span><i style="background:var(--accent)"></i>Monitoreo</span></span></div>';
    html += '<div class="card scroll" style="padding:8px"><div style="min-width:860px">' + svg + '</div></div>' + side;

    // Ciclo de monitoreo
    html += '<div class="card" style="margin-top:16px"><h3>Ciclo de cambio y monitoreo continuo</h3><p class="small muted">Lo que ocurre cada vez que llega un evento. Solo se reejecuta lo afectado.</p><div class="grid g3" style="margin-top:10px">' +
      (A.monitor_loop || []).map((s) => '<div style="display:flex;gap:10px"><span class="chip" style="height:28px;min-width:28px;justify-content:center">' + s.n + '</span><div><b class="small">' + esc(s.name) + '</b> ' + dot(s.owner) + '<div class="small muted">' + esc(s.desc) + '</div></div></div>').join('') + '</div></div>';

    // Estados
    html += '<div class="grid g2" style="margin-top:16px"><div class="card"><h3>Estados del proyecto</h3><div class="states" style="margin:8px 0">' + A.states.map((s) => '<span class="chip" title="' + esc(s.desc) + '">' + esc(s.name) + '</span>').join('') + '</div>' +
      '<table class="small"><thead><tr><th>Desde</th><th>Hacia</th><th>Cuándo</th></tr></thead><tbody>' + A.transitions.map((t) => '<tr><td>' + esc(stateName(t[0])) + '</td><td>' + esc(stateName(t[1])) + '</td><td>' + esc(t[2]) + '</td></tr>').join('') + '</tbody></table>' +
      '<p class="small muted" style="margin-top:8px">El estado lo fijan reglas en código, nunca el LLM.</p></div>';
    html += '<div class="card"><h3>Eventos que despiertan al sistema</h3><table class="small"><thead><tr><th>Evento</th><th>Origen</th><th>Ejemplo</th><th>Agentes</th></tr></thead><tbody>' + A.events.map((e) => '<tr><td><code>' + esc(e.type) + '</code></td><td>' + esc(e.source) + '</td><td>' + esc(e.example) + '<div class="muted">' + esc(e.relevance) + '</div></td><td>' + esc(e.agents) + '</td></tr>').join('') + '</tbody></table></div></div>';
    return html;
  };
  function nodeName(id) {
    const n = D.architecture.nodes.find((x) => x.id === id);
    return n ? n.name : id;
  }
  function stateName(id) {
    const s = D.architecture.states.find((x) => x.id === id);
    return s ? s.name : id;
  }

  // Stack
  views.stack = function () {
    const SD = D.stack_decisions;
    const cats = D.stack.categories;
    const tab = ui.tab.stack;
    let html = head('Stack tecnológico', 'Decisión recomendada por categoría y alternativas investigadas (licencia, madurez, costo y riesgos verificados en fuentes oficiales el ' + esc((D.stack.generated_at || '').slice(0, 10)) + ').');
    html += '<div class="grid g3" style="margin-bottom:16px">' + SD.stacks.map((s) => '<div class="card' + (s.id === SD.recommendation.main ? ' warn' : '') + '"><div class="row" style="justify-content:space-between"><h3>' + esc(s.name) + '</h3>' + (s.id === SD.recommendation.main ? '<span class="chip on">Recomendado</span>' : '<span class="chip">Ajuste ' + s.fit + '/5</span>') + '</div><p class="small muted">' + esc(s.summary) + '</p><ul class="small" style="padding-left:18px;margin:6px 0">' + s.items.map((i) => '<li>' + esc(i) + '</li>').join('') + '</ul><div class="small"><b class="yes">A favor:</b> ' + esc(s.pros.join('; ')) + '</div><div class="small"><b class="part">En contra:</b> ' + esc(s.cons.join('; ')) + '</div></div>').join('') + '</div>';
    html += '<div class="card warn" style="margin-bottom:16px"><b>Contingencia:</b> ' + esc(SD.recommendation.contingency) + '<div class="small muted" style="margin-top:6px">Principios: ' + esc(SD.principles.join(' · ')) + '</div></div>';
    html += tabs('stack', [['decision', 'Decisiones por categoría'], ['opciones', 'Todas las alternativas']], tab);
    if (tab === 'decision') {
      html += '<div class="card scroll"><table class="stack"><thead><tr><th>Categoría</th><th>Elección</th><th>Respaldo</th><th>Prioridad</th><th>Por qué</th></tr></thead><tbody>' +
        SD.choices.map((c) => {
          const cat = cats.find((x) => x.id === c.category);
          return '<tr><td data-l="Categoría"><b>' + esc(cat ? cat.name : c.category) + '</b></td><td data-l="Elección">' + esc(c.pick) + '</td><td data-l="Respaldo" class="small">' + esc(c.backup) + '</td><td data-l="Prioridad">' + pri(c.priority) + '</td><td data-l="Por qué" class="small">' + esc(c.why) + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    } else {
      html += cats.map((c) => {
        const pick = SD.choices.find((x) => x.category === c.id);
        return '<details><summary>' + esc(c.name) + ' <span class="muted small">· ' + c.options.length + ' opciones' + (pick ? ' · elegido: ' + esc(pick.pick) : '') + '</span></summary><div><p class="small muted">' + esc(c.why) + '</p><div class="scroll"><table class="stack"><thead><tr><th>Opción</th><th>Tipo y licencia</th><th>Madurez</th><th>Costo</th><th>Ajuste</th><th>Riesgos y limitaciones</th></tr></thead><tbody>' +
          c.options.map((o) => '<tr><td data-l="Opción"><b>' + esc(o.name) + '</b>' + (o.verified ? '' : ' <span class="part" title="No verificado">(sin verificar)</span>') + '<div class="small">' + ext(o.url, 'sitio') + (o.repo ? ' · ' + ext(o.repo, 'repo') : '') + '</div></td><td data-l="Tipo" class="small">' + esc(KIND_L[o.kind] || o.kind) + '<br>' + esc(o.license) + '</td><td data-l="Madurez" class="small">' + esc(o.maturity) + '<div class="muted">' + esc(o.maturity_evidence) + '</div></td><td data-l="Costo" class="small">' + esc(o.cost) + '</td><td data-l="Ajuste">' + esc(o.hackathon_fit) + '/5</td><td data-l="Riesgos" class="small">' + esc([].concat(o.limitations || [], o.risks || []).join(' · ')) + '</td></tr>').join('') +
          '</tbody></table></div></div></details>';
      }).join('');
    }
    return html;
  };

  // Investigación
  views.investigacion = function () {
    const R = D.research;
    const tab = ui.tab.inv;
    let html = head('Investigación y negocio', 'Hipótesis, evidencia verificada, entrevistas, competencia y fuentes de datos. Cada cifra indica si está verificada, es estimación o es hipótesis.');
    html += tabs('inv', [['hipotesis', 'Hipótesis'], ['evidencia', 'Evidencia'], ['entrevistas', 'Entrevistas'], ['competencia', 'Competencia'], ['mercado', 'Mercado'], ['fuentes', 'Fuentes de datos'], ['tareas', 'Tareas de Javi']], tab);
    if (tab === 'hipotesis') {
      html += '<div class="grid g2" style="margin-bottom:16px"><div class="card"><h3>Lo que pide el track</h3><ul class="list">' + R.track_requirements.map((r) => '<li style="display:block"><b>' + esc(r.ask) + '</b><div class="small">' + esc(r.answer) + '</div></li>').join('') + '</ul></div>';
      html += '<div class="card"><h3>Usuarios y comprador</h3><ul class="list">' + R.personas.map((p) => '<li style="display:block"><b>' + esc(p.name) + '</b> <span class="chip">' + esc(p.role) + '</span><div class="small">' + esc(p.pains) + '</div><div class="small muted">Al día siguiente: ' + esc(p.next_day) + '</div></li>').join('') + '</ul></div></div>';
      html += '<div class="card scroll"><table class="stack"><thead><tr><th>Id</th><th>Hipótesis</th><th>Métrica y método</th><th>Criterio de éxito</th><th>Evidencia</th><th>Estado</th></tr></thead><tbody>' +
        R.hypotheses.map((h) => {
          const s = store.hyp[h.id] || h.status;
          return '<tr><td data-l="Id"><b>' + esc(h.id) + '</b></td><td data-l="Hipótesis">' + esc(h.hypothesis) + '</td><td data-l="Métrica" class="small">' + esc(h.metric) + '<div class="muted">' + esc(h.method) + '</div></td><td data-l="Éxito" class="small">' + esc(h.success) + '</td><td data-l="Evidencia" class="small">' + esc(h.evidence || '—') + '</td><td data-l="Estado"><select class="inline" data-change="hyp" data-id="' + esc(h.id) + '">' + Object.keys(HYP_L).map((k) => '<option value="' + k + '"' + (k === s ? ' selected' : '') + '>' + HYP_L[k] + '</option>').join('') + '</select></td></tr>';
        }).join('') + '</tbody></table></div>';
    } else if (tab === 'evidencia') {
      html += '<p class="small muted">Verificación hecha el ' + esc((D.evidence.generated_at || '').slice(0, 10)) + '. Usa en el pitch solo la redacción segura. No presentes pérdidas del sector como ahorro del producto.</p>';
      html += D.evidence.claims.map((c) => {
        const cls = c.status === 'verificado' ? 'yes' : c.status === 'no_encontrado' ? 'crit' : 'part';
        return '<details><summary>' + esc(c.id) + ' · <span class="' + cls + '">' + esc(EVI_L[c.status] || c.status) + '</span> <span class="small" style="font-weight:400">' + esc(c.pitch_safe_wording) + '</span></summary><div class="small"><p><b>Afirmación original:</b> ' + esc(c.claim) + '</p>' + (c.verified_text ? '<p><b>Lo que dice la fuente:</b> ' + esc(c.verified_text) + '</p>' : '') + (c.source_title ? '<p><b>Fuente:</b> ' + esc(c.source_title) + (c.publisher ? ' — ' + esc(c.publisher) : '') + (c.year ? ' (' + esc(c.year) + ')' : '') + ' ' + ext(c.source_url) + '</p>' : '') + (c.locator ? '<p><b>Ubicación:</b> ' + esc(c.locator) + '</p>' : '') + '</div></details>';
      }).join('');
    } else if (tab === 'entrevistas') {
      html += '<div class="grid g2"><div class="card"><h3>Guion (15 min)</h3>' + R.interview_guide.map((s) => '<h4 class="small" style="margin:10px 0 4px">' + esc(s.section) + '</h4><ol class="small" style="margin:0;padding-left:18px">' + s.questions.map((q) => '<li>' + esc(q) + '</li>').join('') + '</ol>').join('') + '</div>';
      html += '<div class="card"><h3>Registrar entrevista</h3><form data-form="interview" class="grid" style="gap:10px">' +
        '<label class="field">Fecha<input name="date" type="date" required></label><label class="field">Cargo y tipo de empresa (sin datos personales)<input name="role" required placeholder="Jefe de OT, constructora mediana"></label>' +
        '<label class="field">Hipótesis tocadas<input name="hyps" placeholder="H2, H5"></label><label class="field">Hallazgos y citas<textarea name="notes" required></textarea></label>' +
        '<button class="btn primary" type="submit">Guardar en este navegador</button></form>';
      html += '<h4 class="small muted" style="margin:16px 0 6px">Entrevistas registradas (' + store.interviews.length + ')</h4>' + (store.interviews.length ? '<ul class="list">' + store.interviews.map((it, i) => '<li style="display:block"><b>' + esc(it.date) + '</b> · ' + esc(it.role) + (it.hyps ? ' · <span class="chip">' + esc(it.hyps) + '</span>' : '') + ' <button class="btn sm ghost" data-act="del-interview" data-i="' + i + '">Eliminar</button><div class="small">' + esc(it.notes) + '</div></li>').join('') + '</ul>' : '<div class="empty">Aún no hay entrevistas. Meta: ≥ 3 antes de la hora 14 (RES-04/RES-05).</div>') + '</div></div>';
    } else if (tab === 'competencia') {
      const F = [['historical_match', 'Match histórico'], ['change_impact', 'Impacto de cambios'], ['inconsistency_detection', 'Inconsistencias'], ['regulatory_check', 'Normativa'], ['cost_estimation', 'Costos'], ['continuous_monitoring', 'Monitoreo'], ['externalities', 'Externalidades'], ['chile_localized', 'Chile']];
      const mark = (v) => v === 'sí' ? '<span class="yes">sí</span>' : v === 'parcial' ? '<span class="part">parcial</span>' : v === 'no' ? '<span class="no">no</span>' : '<span class="no">?</span>';
      html += '<p class="small muted">' + esc(D.competitors.notes || '') + '</p>';
      html += '<div class="card scroll" style="padding:0"><table class="matrix"><thead><tr><th>Producto</th><th>País</th><th>Amenaza</th>' + F.map((f) => '<th>' + esc(f[1]) + '</th>').join('') + '<th>Precio</th></tr></thead><tbody>' +
        D.competitors.competitors.map((c) => '<tr><td><b>' + ext(c.url, c.name) + '</b>' + (c.is_reference ? ' <span class="chip">referente</span>' : '') + '</td><td>' + esc(c.country) + '</td><td class="' + (c.threat_level === 'alta' ? 'crit' : '') + '">' + esc(c.threat_level) + '</td>' + F.map((f) => '<td class="f">' + mark((c.features || {})[f[0]]) + '</td>').join('') + '<td class="small">' + esc(c.pricing) + '</td></tr>').join('') +
        '</tbody></table></div>';
      html += '<div style="margin-top:16px">' + D.competitors.competitors.map((c) => '<details><summary>' + esc(c.name) + ' <span class="muted small">· ' + esc(c.segment || '') + '</span></summary><div class="small"><p>' + esc(c.what_it_does) + '</p><p><b>Nuestra diferencia:</b> ' + esc(c.our_difference) + '</p><p>Fuentes: ' + (c.sources || []).map((s) => ext(s)).join(' · ') + '</p></div></details>').join('') + '</div>';
    } else if (tab === 'mercado') {
      html += '<div class="card scroll"><table class="stack"><thead><tr><th>Métrica</th><th>Valor</th><th>Estado</th><th>Fuente</th></tr></thead><tbody>' +
        D.competitors.market.map((m) => '<tr><td data-l="Métrica">' + esc(m.metric) + (m.note ? '<div class="small muted">' + esc(m.note) + '</div>' : '') + '</td><td data-l="Valor"><b>' + esc(m.value) + '</b><div class="small muted">' + esc(m.year || '') + '</div></td><td data-l="Estado"><span class="' + (m.status === 'verificado' ? 'yes' : 'part') + '">' + esc(EVI_L[m.status] || m.status) + '</span></td><td data-l="Fuente" class="small">' + esc(m.source || '') + ' ' + ext(m.source_url) + '</td></tr>').join('') + '</tbody></table></div>';
      html += '<div class="card" style="margin-top:16px"><h3>Herramientas que ya usan (integrar, no reemplazar)</h3><ul class="list">' + D.competitors.ecosystem_tools.map((t) => '<li style="display:block"><b>' + esc(t.name) + '</b> — ' + esc(t.use) + '<div class="small muted">' + esc(t.integration_note) + '</div></li>').join('') + '</ul></div>';
    } else if (tab === 'fuentes') {
      const dc = D.sources.demo_comuna;
      html += '<div class="card warn" style="margin-bottom:16px"><h3>Comuna demo: ' + esc(dc.comuna) + ' · ' + esc(dc.zone) + '</h3><p class="small">' + esc(dc.instrument) + ' ' + ext(dc.document_url, 'Ordenanza (PDF)') + '</p><div class="scroll"><table class="stack"><thead><tr><th>Parámetro</th><th>Valor</th><th>Referencia</th><th>Verificado</th></tr></thead><tbody>' +
        dc.parameters.map((p) => '<tr><td data-l="Parámetro">' + esc(p.name) + '</td><td data-l="Valor"><b>' + esc(p.value) + '</b> <span class="muted small">' + esc(p.unit) + '</span></td><td data-l="Referencia" class="small">' + esc(p.reference) + '</td><td data-l="Verificado">' + (p.verified ? '<span class="yes">sí</span>' : '<span class="part">no</span>') + '</td></tr>').join('') + '</tbody></table></div><p class="small muted" style="margin-top:8px">' + esc(dc.notes) + '</p></div>';
      html += '<div class="card scroll" style="margin-bottom:16px"><h3>Fuentes públicas chilenas</h3><table class="stack"><thead><tr><th>Fuente</th><th>Qué trae</th><th>Acceso</th><th>¿Hackathon?</th><th>Restricciones / qué simular</th><th>Prioridad</th></tr></thead><tbody>' +
        D.sources.sources.map((s) => '<tr><td data-l="Fuente"><b>' + esc(s.name) + '</b><div class="small muted">' + esc(s.institution) + '</div>' + (s.api_url ? '<div class="small">' + ext(s.api_url, 'endpoint') + '</div>' : '') + '</td><td data-l="Qué trae" class="small">' + esc(s.info) + '</td><td data-l="Acceso" class="small">' + esc(s.access) + ' · auth: ' + esc(s.auth) + '<div class="muted">' + esc(s.format) + '</div></td><td data-l="¿Hackathon?">' + esc(s.usable_in_hackathon) + '</td><td data-l="Restricciones" class="small">' + esc(s.restrictions) + (s.simulate ? '<div class="muted">Simular: ' + esc(s.simulate) + '</div>' : '') + '</td><td data-l="Prioridad">' + pri(s.mvp_priority) + '</td></tr>').join('') + '</tbody></table></div>';
      html += '<div class="card"><h3>Artículos OGUC a cargar con cita</h3><ul class="list">' + D.sources.oguc_articles.map((a) => '<li style="display:block"><b>Art. ' + esc(a.article) + '</b> ' + esc(a.topic) + '<div class="small muted">' + esc(a.summary) + ' ' + ext(a.url, 'BCN') + '</div></li>').join('') + '</ul></div>';
    } else {
      const js = M.tasks.filter((t) => t.owner === 'javi' || (t.collab || []).includes('javi'));
      html += '<div class="card"><h3>Tareas de investigación, negocio y pitch</h3><p class="small muted">Las tareas de Javi desbloquean a Camilo (normativa y proyecto demo) y al pitch. Prioriza RES-01 y DATA-05.</p><ul class="list">' + js.map((t) => '<li>' + pri(t.priority) + taskLink(t.id) + st(t.status) + (t.owner !== 'javi' ? ' <span class="small muted">(colabora)</span>' : '') + '</li>').join('') + '</ul></div>';
    }
    return html;
  };

  // Pitch
  views.pitch = function () {
    const P = D.pitch;
    const total = P.sections.reduce((s, x) => s + x.seconds, 0);
    const checks = store.checks.pitch || {};
    const nCheck = P.checklist.filter((_, i) => checks[i]).length;
    const ptasks = M.tasks.filter((t) => t.area === 'pitch');
    const readiness = (nCheck / P.checklist.length + progress(ptasks)) / 2;
    let html = head('Pitch', '<b>Idea central:</b> ' + esc(P.big_idea), '<span class="chip on">Preparación ' + pct(readiness) + '%</span>');
    html += '<div class="card" style="margin-bottom:16px"><h3>Estructura (' + total + ' s)</h3><div class="secbar" style="margin-top:8px">' + P.sections.map((s) => '<div style="flex:' + s.seconds + '" title="' + esc(s.title + ' · ' + s.seconds + ' s') + '">' + esc(s.title) + '</div>').join('') + '</div></div>';
    html += '<div class="grid g3" style="margin-bottom:16px">' + P.sections.map((s, i) => '<div class="card"><div class="row" style="justify-content:space-between"><h3>' + (i + 1) + '. ' + esc(s.title) + '</h3><span class="chip">' + s.seconds + ' s</span></div><p class="small"><b>' + esc(s.message) + '</b></p><p class="small muted">' + esc(s.content) + '</p></div>').join('') + '</div>';
    html += tabs('pitch', [['s60', 'Guion 60 s'], ['s180', 'Guion 3 min'], ['s300', 'Guion 5 min'], ['qa', 'Preguntas del jurado'], ['check', 'Checklist']], ui.tab.pitch);
    const t = ui.tab.pitch;
    if (P.scripts[t]) html += '<div class="card"><p style="max-width:75ch;font-size:16px;line-height:1.7">' + esc(P.scripts[t]) + '</p><button class="btn sm" data-act="copy" data-text="' + esc(P.scripts[t]) + '">Copiar</button></div>';
    else if (t === 'qa') html += P.qa.map((q) => '<details><summary>' + esc(q.q) + ' <span class="small" style="font-weight:400">' + dot(q.owner) + esc(member(q.owner).name) + '</span></summary><div class="small">' + esc(q.a) + '</div></details>').join('');
    else html += '<div class="card acc">' + P.checklist.map((c, i) => '<label><input type="checkbox" data-change="check" data-list="pitch" data-i="' + i + '"' + (checks[i] ? ' checked' : '') + '> ' + esc(c) + '</label>').join('') + '</div>';
    html += '<div class="card" style="margin-top:16px"><h3>Tareas de pitch</h3><ul class="list">' + ptasks.map((x) => '<li>' + pri(x.priority) + taskLink(x.id) + st(x.status) + '</li>').join('') + '</ul></div>';
    return html;
  };

  // Demo
  views.demo = function () {
    const X = D.demo;
    const checks = store.checks.demo || {};
    const tests = store.checks.tests || {};
    const r = demoReadiness();
    let html = head('Demo', esc(X.scenario.summary), '<span class="chip on">Pasos listos ' + r.ok + '/' + r.total + '</span>');
    html += caseCard();
    html += '<div class="grid g3" style="margin-bottom:16px"><div class="card"><h3>Zona (ordenanza)</h3><table class="small"><tbody>' + X.scenario.zone_params.map((p) => '<tr><th>' + esc(p.name) + '</th><td>' + esc(p.value) + '</td></tr>').join('') + '</tbody></table></div>' +
      '<div class="card"><h3>Proyecto demo <span class="chip">sintético</span></h3><table class="small"><tbody>' + X.scenario.project.map((p) => '<tr><th>' + esc(p.name) + '</th><td>' + esc(p.value) + '</td></tr>').join('') + '</tbody></table></div>' +
      '<div class="card"><h3>Valores de referencia</h3><p class="small">' + esc(X.scenario.expected) + '</p></div></div>';
    html += '<div class="steps">' + X.steps.map((s) => {
      const ok = s.tasks.every((id) => !M.byId.get(id) || M.byId.get(id).status === 'done');
      return '<div class="step' + (ok ? ' ready' : '') + (s.optional ? ' opt' : '') + '"><span class="n">' + s.n + '</span><div><b>' + esc(s.title) + '</b>' + (s.optional ? ' <span class="chip">opcional</span>' : '') + ' <span class="small muted">· ' + s.seconds + ' s</span><div class="small"><b>Usuario:</b> ' + esc(s.user) + '</div><div class="small"><b>Sistema:</b> ' + esc(s.system) + '</div><div class="small muted"><b>Agentes:</b> ' + esc(s.agents.join(', ') || '—') + ' · <b>Plan B:</b> ' + esc(s.fallback) + '</div><div class="chain" style="margin-top:6px">' + s.tasks.map(chipTask).join('') + '</div></div><div class="small">' + who(s.owner) + '<div class="muted" style="margin-top:4px">' + (ok ? '<span class="yes">Listo</span>' : s.tasks.filter((id) => M.byId.get(id) && M.byId.get(id).status !== 'done').length + ' tareas pendientes') + '</div></div></div>';
    }).join('') + '</div>';
    html += '<div class="grid g2" style="margin-top:16px"><div class="card acc"><h3>Pruebas de la demo</h3>' + X.tests.map((t) => '<label><input type="checkbox" data-change="check" data-list="tests" data-i="' + esc(t.id) + '"' + (tests[t.id] ? ' checked' : '') + '> <span><b>' + esc(t.id) + ' ' + esc(t.name) + ':</b> ' + esc(t.how) + '</span></label>').join('') + '</div>';
    html += '<div class="card acc"><h3>Checklist final</h3>' + X.checklist.map((c, i) => '<label><input type="checkbox" data-change="check" data-list="demo" data-i="' + i + '"' + (checks[i] ? ' checked' : '') + '> ' + esc(c) + '</label>').join('') + '</div></div>';
    html += '<div class="grid g2" style="margin-top:16px"><div class="card"><h3>Contingencia</h3><table class="small"><thead><tr><th>Si falla</th><th>Hacer</th></tr></thead><tbody>' + X.contingency.map((c) => '<tr><td>' + esc(c.failure) + '</td><td>' + esc(c.action) + '</td></tr>').join('') + '</tbody></table><h4 class="small muted" style="margin:12px 0 4px">Datos de la demo</h4><ul class="small" style="padding-left:18px;margin:0">' + X.dataset.map((d) => '<li>' + esc(d) + '</li>').join('') + '</ul></div>';
    html += '<div class="card"><h3>Si falta tiempo: orden de recorte</h3><ol class="small" style="padding-left:18px">' + X.cut_list.map((c) => '<li><b>' + esc(c.item) + '</b><div class="muted">' + esc(c.keeps) + '</div></li>').join('') + '</ol><h4 class="small muted" style="margin:12px 0 4px">Nunca recortar</h4><ul class="small" style="padding-left:18px;margin:0">' + X.never_cut.map((c) => '<li>' + esc(c) + '</li>').join('') + '</ul></div></div>';
    return html;
  };

  // Caso del contrato compartido (02_planificacion/contracts/mock_data.json): alternativas y umbral de margen.
  function caseNums() {
    const K = D.demo_contract && D.demo_contract.case_inputs;
    if (!K) return null;
    const sale = K.constraints.precio_venta_uf;
    const bp = Math.round(K.constraints.margen_min_ratio * 10000);
    const limit = sale * (10000 - bp) / 10000;
    const candId = (D.demo_contract.supplier_draft || {}).version_id;
    const cand = K.alternatives.find((a) => a.version_id === candId) || K.alternatives[0];
    const okMargin = (cost) => (sale - cost) * 10000 >= sale * bp;
    const margin = (cost) => (sale - cost) / sale * 100;
    return { K, sale, bp, limit, cand, okMargin, margin };
  }
  function acopioOut(v) {
    const N = caseNums();
    const L = N.K.logistics;
    const cost = N.cand.costo_uf + v;
    const days = N.cand.plazo_dias + L.storage_extra_days;
    const m = N.margin(cost);
    const ok = N.okMargin(cost) && days <= N.K.constraints.plazo_extra_max_dias;
    const slack = N.limit - cost;
    const minPct = N.bp / 100;
    const scale = 20;
    return '<div class="kpi ' + (ok ? 'yes' : 'crit') + '">' + fmtN(m, 2) + '<small> % de margen</small></div>' +
      '<div class="mbar" aria-hidden="true"><i style="width:' + Math.max(0, Math.min(100, m / scale * 100)) + '%" class="' + (ok ? 'ok' : 'bad') + '"></i><s style="left:' + (minPct / scale * 100) + '%"></s></div>' +
      '<p class="small" style="margin:8px 0 0"><b>' + fmtN(cost, 0) + ' UF</b> de costo adicional · <b>' + days + ' días</b> (máx. ' + N.K.constraints.plazo_extra_max_dias + ') · holgura <b class="' + (slack >= 0 ? 'yes' : 'crit') + '">' + fmtN(slack, 0) + ' UF</b> frente al ' + fmtN(minPct, 0) + ' % mínimo</p>' +
      '<p class="small ' + (ok ? 'muted' : 'crit') + '" style="margin:4px 0 0">' + (ok ? (slack === 0 ? 'Queda justo en el margen mínimo.' : 'Cumple el margen mínimo; la revisión técnica de B sigue pendiente.') : 'Bajo el margen mínimo: se requiere consulta antes de ofertar.') + '</p>';
  }
  function caseCard() {
    const N = caseNums();
    if (!N) return '';
    const K = N.K;
    const baseArea = K.base.pisos * K.base.superficie_planta_m2;
    const L = K.logistics;
    const rows = K.alternatives.map((a) => {
      const h = a.pisos * K.base.altura_entrepiso_m;
      const area = a.pisos * a.superficie_planta_m2 - baseArea;
      const f = [];
      if (a.pisos > K.zone.pisos_max) f.push('pisos');
      if (h > K.zone.altura_max_m) f.push('altura');
      if (area < K.constraints.area_extra_min_m2) f.push('superficie');
      if (a.plazo_dias > K.constraints.plazo_extra_max_dias) f.push('plazo');
      if (!N.okMargin(a.costo_uf)) f.push('margen');
      const c = (bad) => (bad ? ' class="crit"' : '');
      return '<tr><td data-l="Alternativa"><b>' + esc(a.id) + '</b> · ' + esc(a.label) + '</td><td data-l="Pisos y altura"' + c(f.includes('pisos') || f.includes('altura')) + '>' + a.pisos + ' pisos · ' + fmtN(h, 0) + ' m</td><td data-l="m² adicionales"' + c(f.includes('superficie')) + '>' + fmtN(area, 0) + '</td><td data-l="Costo (UF)"' + c(f.includes('margen')) + '>' + fmtN(a.costo_uf, 0) + '</td><td data-l="Días"' + c(f.includes('plazo')) + '>' + a.plazo_dias + '</td><td data-l="Resultado">' + (f.length ? '<span class="crit">No cumple: ' + esc(f.join(', ')) + '</span>' : '<span class="yes">Cumple</span> <span class="muted">· en revisión</span>') + '</td></tr>';
    }).join('');
    const v = ui.acopio === null ? L.storage_costs_uf[0] : ui.acopio;
    const wait = N.cand.costo_uf + L.wait_extra_uf;
    return '<div class="grid g2 case" style="margin-bottom:16px"><div class="card"><div class="row" style="justify-content:space-between"><h3>Caso Providencia · cuatro formas de sumar ' + fmtN(K.constraints.area_extra_min_m2, 0) + ' m²</h3><span class="chip">' + esc(K.data_origin) + '</span></div>' +
      '<p class="small muted">Límites de la zona ' + esc((D.sources.demo_comuna || {}).zone || 'EA5') + ': ' + K.zone.pisos_max + ' pisos y ' + K.zone.altura_max_m + ' m. Oferta: máximo ' + K.constraints.plazo_extra_max_dias + ' días adicionales y margen mínimo de ' + fmtN(N.bp / 100, 0) + ' % sobre una venta de ' + fmtN(N.sale, 0) + ' UF (costo máximo ' + fmtN(N.limit, 0) + ' UF).</p>' +
      '<div class="scroll"><table class="small stack"><thead><tr><th>Alternativa</th><th>Pisos y altura</th><th>m² adicionales</th><th>Costo (UF)</th><th>Días</th><th>Resultado</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<p class="tiny muted" style="margin-top:8px">Fuente: <code>02_planificacion/contracts/mock_data.json</code>. Valores de referencia para verificar el cálculo de los agentes; la demo muestra solo lo que ellos devuelven.</p></div>' +
      '<div class="card"><h3>Cierre vial: ¿cuánto acopio soporta la oferta?</h3><p class="small muted">Alternativa ' + esc(N.cand.id) + ' con cierre del tramo «' + esc(L.delivery_segment) + '» que cruza las entregas de los días ' + L.delivery_start_day + ' a ' + L.delivery_end_day + '. Anticipar y acopiar suma ' + L.storage_extra_days + ' días; esperar el desvío cuesta ' + fmtN(wait, 0) + ' UF, ' + (N.cand.plazo_dias + L.wait_extra_days) + ' días y ' + fmtN(N.margin(wait), 2) + ' % de margen.</p>' +
      '<label class="field">Costo de acopio (UF): <output id="acopio-v">' + v + '</output><input type="range" id="acopio" min="0" max="600" step="10" value="' + v + '" data-input="acopio"></label>' +
      '<div id="acopio-out" aria-live="polite">' + acopioOut(v) + '</div>' +
      '<p class="tiny muted" style="margin-top:8px">Sin cierre, ' + esc(N.cand.id) + ' deja ' + fmtN(N.margin(N.cand.costo_uf), 2) + ' %. Escenarios del contrato: ' + L.storage_costs_uf.map((x) => x + ' UF → ' + fmtN(N.margin(N.cand.costo_uf + x), 2) + ' %').join(' · ') + '. El margen se compara sin redondear.</p></div></div>';
  }

  // Decisiones
  views.decisiones = function () {
    const all = D.decisions.decisions.map((d) => Object.assign({}, d, { status: store.decStatus[d.id] || d.status })).concat(store.decisions.map((d) => Object.assign({ local: true }, d)));
    let html = head('Registro de decisiones', 'Decisiones de arquitectura, alcance y producto. Las propuestas se aceptan en el kickoff; ' + (shared() ? 'las nuevas quedan guardadas para el equipo en esta página hasta pasarlas a data/decisions.json.' : 'las nuevas quedan en este navegador hasta exportarlas.'));
    html += all.map((d) => '<details' + (d.local ? ' open' : '') + '><summary>' + esc(d.id) + ' · ' + esc(d.title) + ' <span class="small" style="font-weight:400">' + who(d.owner) + ' · <span class="' + (d.status === 'aceptada' ? 'yes' : 'part') + '">' + esc(d.status) + '</span>' + (d.local ? ' · <span class="chip">' + (shared() ? 'nueva' : 'local') + '</span>' : '') + '</span></summary><div class="small">' +
      (d.context ? '<p><b>Contexto:</b> ' + esc(d.context) + '</p>' : '') + '<p><b>Decisión:</b> ' + esc(d.decision) + '</p>' + (d.alternatives && d.alternatives.length ? '<p><b>Alternativas:</b> ' + esc([].concat(d.alternatives).join(' · ')) + '</p>' : '') + (d.justification ? '<p><b>Justificación:</b> ' + esc(d.justification) + '</p>' : '') + (d.consequences ? '<p><b>Consecuencias:</b> ' + esc(d.consequences) + '</p>' : '') +
      '<p class="muted">' + esc(d.date || '') + '</p>' + (!d.local ? '<label class="field" style="max-width:220px">Estado<select data-change="dec-status" data-id="' + esc(d.id) + '">' + ['propuesta', 'aceptada', 'reemplazada', 'descartada'].map((s) => '<option' + (s === d.status ? ' selected' : '') + '>' + s + '</option>').join('') + '</select></label>' : '<button class="btn sm" data-act="del-decision" data-id="' + esc(d.key || d.id) + '">Eliminar</button>') + '</div></details>').join('');
    html += '<div class="card" style="margin-top:16px"><h3>Nueva decisión</h3><form data-form="decision" class="grid g2">' +
      '<label class="field">Título<input name="title" required></label><label class="field">Responsable<select name="owner">' + M.data.members.map((m) => '<option value="' + esc(m.id) + '">' + esc(m.name) + '</option>').join('') + '</select></label>' +
      '<label class="field" style="grid-column:1/-1">Decisión<textarea name="decision" required></textarea></label><label class="field">Alternativas consideradas<textarea name="alternatives"></textarea></label><label class="field">Justificación<textarea name="justification"></textarea></label><label class="field" style="grid-column:1/-1">Consecuencias<textarea name="consequences"></textarea></label>' +
      '<div><button class="btn primary" type="submit">Guardar decisión</button></div></form></div>';
    return html;
  };

  // Ajustes
  views.ajustes = function () {
    const s = M.settings;
    const local = Object.keys(store.tasks).length + store.newTasks.length + store.decisions.length + store.interviews.length;
    let html = head('Ajustes, exportar y colaborar');
    html += '<div class="grid g2"><div class="card"><h3>Horario</h3><p class="small muted">No hay horario oficial de entrega cargado: el plan usa horas relativas. Cuando lo confirmen, ingresa la hora real de inicio y la duración.</p><form data-form="settings" class="grid" style="gap:10px">' +
      '<label class="field">Inicio real<input type="datetime-local" name="start_iso" value="' + esc(s.start_iso || '') + '"></label>' +
      '<label class="field">Duración total (horas de reloj)<input type="number" step="0.5" min="1" name="total_hours" value="' + esc(s.total_hours) + '"></label>' +
      '<label class="field">Capacidad de trabajo por persona (horas)<input type="number" step="0.5" min="1" name="capacity_h" value="' + esc(s.capacity_h) + '"></label>' +
      '<fieldset class="field" style="border:0;padding:0;margin:0">Prioridades en el plan<div class="row">' + S.PRIORITIES.map((p) => '<label class="chip"><input type="checkbox" name="inc" value="' + p + '"' + ((s.include_priorities || []).includes(p) ? ' checked' : '') + '> ' + p + '</label>').join('') + '</div></fieldset>' +
      '<div><button class="btn primary" type="submit">Guardar ajustes</button></div></form></div>';
    const verb = IN_ARTIFACT ? 'Copiar' : 'Descargar';
    html += '<div class="card"><h3>Exportar' + (sync.mode === 'local' ? ' e importar' : '') + '</h3><p class="small">' + (sync.mode === 'local' ? 'Tienes <b>' + local + '</b> cambios locales. ' + (storageOk ? '' : '<span class="crit">El navegador no permite guardar: exporta antes de cerrar.</span>') : 'El equipo registró <b>' + local + '</b> cambios en esta página. Para llevarlos al repositorio, copia <code>tasks.json</code>.') + '</p><div class="row" style="margin:10px 0">' +
      '<button class="btn primary" data-act="export-json">' + verb + ' tasks.json</button><button class="btn" data-act="export-md">' + verb + ' resumen .md</button><button class="btn" data-act="export-backup">' + verb + ' respaldo completo</button>' + (IN_ARTIFACT ? '' : '<button class="btn" data-act="copy-json">Copiar JSON</button>') + '</div>' +
      (sync.mode === 'local' ? '<label class="field">Importar tasks.json o respaldo<input type="file" accept="application/json,.json" data-change="import"></label>' +
      '<div class="row" style="margin-top:12px"><button class="btn" data-act="reset-local">' + (ui.confirmReset ? '¿Seguro? Click de nuevo para borrar' : 'Descartar cambios locales') + '</button></div>' : '<p class="small muted">La base del plan (tareas, dependencias y estimaciones) viene del repositorio. Para cambiarla, edita <code>02_planificacion/tasks.json</code>, haz commit y vuelve a publicar esta página.</p>') +
      '<p class="small muted" style="margin-top:8px">Datos generados ' + esc(window.OPS_BUILT_AT || '') + '. ' + (store.base ? '<b>Usando un tasks.json importado.</b>' : 'Usando 02_planificacion/tasks.json.') + '</p></div></div>';
    if (IN_ARTIFACT) html += '<div class="card" style="margin-top:16px"><h3>Cómo colaborar en esta página</h3><ol class="small" style="padding-left:18px">' +
      '<li><b>Estado en vivo:</b> ' + (shared() ? 'cada cambio de estado, nota, criterio, checklist, decisión, entrevista o ajuste se guarda en la base de datos de esta página y lo ven al instante todas las personas con acceso.' : 'esta vista no tiene acceso a la base de datos compartida; los cambios quedan solo en este navegador.') + '</li>' +
      '<li><b>Acceso:</b> el dueño comparte la página desde su menú en claude.ai. Para guardar cambios, cada integrante necesita acceso de colaborador o editor; con acceso de lectura solo ve.</li>' +
      '<li><b>Repositorio:</b> la base sigue en <code>02_planificacion/tasks.json</code> y <code>02_planificacion/data/*.json</code>. En cada stand-up, una persona copia <code>tasks.json</code> desde aquí, lo pega sobre <code>02_planificacion/tasks.json</code>, corre <code>npm run build</code> y hace commit (<code>chore(plan): …</code>).</li>' +
      '<li><b>Conflictos:</b> gana el último cambio de cada tarea. Si dos personas editan la misma tarea, revisen la nota y el estado en el panel de la tarea.</li></ol></div>';
    else html += '<div class="card" style="margin-top:16px"><h3>Cómo colaborar sin backend</h3><ol class="small" style="padding-left:18px">' +
      '<li><b>Fuente de verdad en git:</b> <code>02_planificacion/tasks.json</code> y <code>02_planificacion/data/*.json</code>. Quien cambia estados aquí descarga <code>tasks.json</code>, lo copia sobre <code>02_planificacion/tasks.json</code>, corre <code>node scripts/build.mjs</code> y hace commit (<code>chore(plan): …</code>).</li>' +
      '<li><b>Ritual cada 4 horas:</b> una persona (rotativa) consolida estados en el stand-up, exporta y hace commit; el resto hace <code>git pull</code> y recarga.</li>' +
      '<li><b>Alternativa con sincronización real:</b> publicar este centro como artifact privado de claude.ai con base de datos compartida, o pasar el backlog a GitHub Issues/Projects con <code>gh</code>. Ambas requieren autorización del equipo antes de publicar.</li></ol></div>';
    html += '<div class="card" style="margin-top:16px"><h3>Validación del backlog</h3>' + (M.check.errors.length ? '<ul class="small crit">' + M.check.errors.map((e) => '<li>' + esc(e) + '</li>').join('') + '</ul>' : '<p class="small yes">Sin errores: ids, responsables, dependencias, prioridades y ciclos OK.</p>') + (M.check.warnings.length ? '<details><summary>' + M.check.warnings.length + ' advertencias</summary><div><ul class="small">' + M.check.warnings.map((e) => '<li>' + esc(e) + '</li>').join('') + '</ul></div></details>' : '') + '</div>';
    return html;
  };

  // ---------- Panel de tarea ----------
  function openTask(id, keep) {
    const t = M.byId.get(id);
    if (!t) return;
    const prev = layer().querySelector('.drawer');
    const scroll = prev ? prev.scrollTop : 0;
    ui.drawer = id;
    const meta = shared() ? sync.meta[id] : null;
    const p = M.plan.byId[id];
    const deps = t.deps || [];
    const dependents = M.dependents.get(id) || [];
    const sel = (field, opts, cur) => '<select data-change="task" data-field="' + field + '" data-id="' + esc(id) + '">' + opts.map((o) => '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(cur) ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select>';
    const list = (arr) => (arr && arr.length ? '<ul>' + arr.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '<span class="muted">—</span>');
    let html = '<div class="scrim" data-act="close"></div><aside class="drawer" role="dialog" aria-modal="true" aria-labelledby="dt">' +
      '<div class="row" style="justify-content:space-between"><span class="tid">' + esc(t.id) + ' · ' + esc(AREA_L[t.area] || t.area) + (t.milestone ? ' · ' + esc(t.milestone) : '') + '</span><button class="btn sm ghost" data-act="close" aria-label="Cerrar">✕</button></div>' +
      '<h2 id="dt">' + esc(t.title) + '</h2><div class="row">' + pri(t.priority) + st(t.status) + (p ? '<span class="chip">H' + fmtN(p.start) + '–' + fmtN(p.end) + '</span>' : '<span class="chip">fuera del plan</span>') + (p && p.critical ? '<span class="chip" style="border-color:var(--accent)"><span class="crit">cadena crítica</span></span>' : '') + (t.isNew ? '<span class="chip">' + (shared() ? 'nueva' : 'nueva (local)') + '</span>' : '') + '</div>' +
      (meta && meta.at ? '<p class="small muted" style="margin:6px 0 0">Último cambio: ' + esc(nameOf(meta.by)) + ' · ' + esc(ago(meta.at)) + '</p>' : '') +
      '<div class="edit"><label class="field">Estado' + sel('status', S.STATUSES.map((s) => [s, STATUS_L[s]]), t.status) + '</label>' +
      '<label class="field">Responsable' + sel('owner', M.data.members.map((m) => [m.id, m.name]), t.owner) + '</label>' +
      '<label class="field">Prioridad' + sel('priority', S.PRIORITIES.map((x) => [x, x + ' · ' + PRI_L[x]]), t.priority) + '</label>' +
      '<label class="field">Estimación (h)<input type="number" min="0.25" step="0.25" value="' + esc(t.estimate_h) + '" data-change="task" data-field="estimate_h" data-id="' + esc(id) + '"></label></div>' +
      (t.collab && t.collab.length ? '<section><h4>Colaboran</h4>' + t.collab.map(who).join(' · ') + '</section>' : '') +
      '<section><h4>Descripción</h4><p>' + esc(t.description) + '</p></section>' +
      (t.objective ? '<section><h4>Objetivo</h4><p>' + esc(t.objective) + '</p></section>' : '') +
      '<section><h4>Entradas</h4>' + list(t.inputs) + '</section>' +
      '<section><h4>Entregable</h4><p>' + esc(t.deliverable) + '</p></section>' +
      '<section class="acc"><h4>Criterios de aceptación</h4>' + (t.acceptance || []).map((a, i) => '<label><input type="checkbox" data-change="acc" data-id="' + esc(id) + '" data-i="' + i + '"' + (t.checks[i] ? ' checked' : '') + '> ' + esc(a) + '</label>').join('') + '</section>' +
      '<section><h4>Depende de</h4>' + (deps.length ? '<ul class="list">' + deps.map((d) => '<li>' + taskLink(d) + (M.byId.get(d) ? st(M.byId.get(d).status) + ' ' + dot(M.byId.get(d).owner) : '') + '</li>').join('') + '</ul>' : '<span class="muted">Sin dependencias</span>') + '</section>' +
      '<section><h4>Desbloquea</h4>' + (dependents.length ? '<div class="chain">' + dependents.map(chipTask).join('') + '</div>' : '<span class="muted">—</span>') + '</section>' +
      '<section><h4>Riesgos</h4>' + list(t.risks) + '</section>' +
      (t.contingency ? '<section><h4>Contingencia</h4><p>' + esc(t.contingency) + '</p></section>' : '') +
      '<section><h4>Archivos y módulos</h4>' + (t.files && t.files.length ? t.files.map((f) => '<code>' + esc(f) + '</code>').join('<br>') : '<span class="muted">—</span>') + '</section>' +
      '<section><h4>Notas' + (shared() ? ' del equipo' : ' (locales)') + '</h4><textarea class="field" style="width:100%;min-height:80px;border:1px solid var(--line2);border-radius:8px;padding:8px;background:var(--panel);font-size:16px" data-change="task" data-field="notes" data-id="' + esc(id) + '">' + esc(t.notes || '') + '</textarea></section>' +
      '</aside>';
    layer().innerHTML = html;
    const dr = layer().querySelector('.drawer');
    if (keep) { if (dr) dr.scrollTop = scroll; return; }
    const first = layer().querySelector('.drawer select');
    if (first) first.focus();
  }
  function layer() {
    return document.getElementById('layer');
  }
  function closeLayer() {
    ui.drawer = null;
    layer().innerHTML = '';
  }

  function newTaskModal() {
    const ms = M.data.milestones;
    layer().innerHTML = '<div class="scrim" data-act="close"></div><div class="modal" role="dialog" aria-modal="true" aria-labelledby="nt"><h2 id="nt">Nueva tarea</h2><form data-form="task" class="grid g2" style="margin-top:12px">' +
      '<label class="field" style="grid-column:1/-1">Título<input name="title" required></label>' +
      '<label class="field">Responsable<select name="owner">' + M.data.members.map((m) => '<option value="' + esc(m.id) + '">' + esc(m.name) + '</option>').join('') + '</select></label>' +
      '<label class="field">Prioridad<select name="priority">' + S.PRIORITIES.map((p) => '<option' + (p === 'P1' ? ' selected' : '') + '>' + p + '</option>').join('') + '</select></label>' +
      '<label class="field">Estimación (h)<input name="estimate_h" type="number" min="0.25" step="0.25" value="1" required></label>' +
      '<label class="field">Hito<select name="milestone"><option value="">—</option>' + ms.map((m) => '<option value="' + esc(m.id) + '">' + esc(m.id + ' · ' + m.name) + '</option>').join('') + '</select></label>' +
      '<label class="field" style="grid-column:1/-1">Depende de (ids separados por coma)<input name="deps" placeholder="CORE-03, API-01"></label>' +
      '<label class="field" style="grid-column:1/-1">Descripción<textarea name="description"></textarea></label>' +
      '<label class="field" style="grid-column:1/-1">Entregable<input name="deliverable"></label>' +
      '<label class="field" style="grid-column:1/-1">Criterios de aceptación (uno por línea)<textarea name="acceptance"></textarea></label>' +
      '<div class="row"><button class="btn primary" type="submit">Crear</button><button class="btn" type="button" data-act="close">Cancelar</button></div></form></div>';
    layer().querySelector('input').focus();
  }

  // ---------- Exportación ----------
  function exportTasks() {
    const src = baseTasks();
    const out = JSON.parse(JSON.stringify(src));
    out.settings = Object.assign({}, src.settings, store.settings);
    out.updated_at = new Date().toISOString();
    out.tasks = M.tasks.map((t) => {
      const c = Object.assign({}, t);
      delete c.checks;
      delete c.isNew;
      if (!c.notes) delete c.notes;
      if (t.checks && t.checks.some(Boolean)) c.acceptance_done = t.checks.map((x, i) => (x ? i : -1)).filter((i) => i >= 0);
      return c;
    });
    return out;
  }
  function exportMd() {
    const lines = ['# Estado del plan — ' + M.data.project.name, '', 'Exportado ' + new Date().toLocaleString('es-CL') + ' desde el centro de operaciones (incluye ' + (shared() ? 'los cambios del equipo' : 'cambios locales') + ').', ''];
    lines.push('Avance (' + M.include.join('+') + '): ' + pct(progress(M.scope)) + '% · plan termina en H' + fmtN(M.plan.makespan) + ' · capacidad ' + M.settings.capacity_h + ' h', '');
    for (const m of M.data.members) {
      const mine = M.tasks.filter((t) => t.owner === m.id);
      lines.push('## ' + m.name + ' — ' + m.role + ' (' + pct(progress(mine.filter((t) => M.include.includes(t.priority)))) + '%)', '');
      for (const t of mine) lines.push('- [' + (t.status === 'done' ? 'x' : ' ') + '] **' + t.id + '** ' + t.title + ' · ' + t.priority + ' · ' + t.estimate_h + ' h · ' + STATUS_L[t.status] + (t.notes ? ' — _' + t.notes.replace(/\n/g, ' ') + '_' : ''));
      lines.push('');
    }
    if (store.decisions.length) {
      lines.push('## Decisiones nuevas', '');
      for (const d of store.decisions) lines.push('- **' + d.id + ' ' + d.title + '** (' + member(d.owner).name + '): ' + d.decision);
      lines.push('');
    }
    if (store.interviews.length) {
      lines.push('## Entrevistas registradas', '');
      for (const it of store.interviews) lines.push('- ' + it.date + ' · ' + it.role + (it.hyps ? ' · ' + it.hyps : '') + ': ' + it.notes.replace(/\n/g, ' '));
      lines.push('');
    }
    return lines.join('\n');
  }
  function download(name, text, type) {
    if (IN_ARTIFACT) return copy(text, name); // el marco del artifact no permite descargas
    try {
      const blob = new Blob([text], { type: type || 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
      toast('Descargado ' + name);
    } catch (e) {
      showText(name, text);
    }
  }
  function showText(name, text) {
    layer().innerHTML = '<div class="scrim" data-act="close"></div><div class="modal" role="dialog" aria-modal="true"><div class="row" style="justify-content:space-between"><h2>' + esc(name) + '</h2><button class="btn sm ghost" data-act="close">✕</button></div><p class="small muted">Copia el contenido y guárdalo como ' + esc(name) + '.</p><div class="row" style="margin-bottom:8px"><button class="btn primary sm" data-act="copy-shown">Copiar</button></div><textarea readonly>' + esc(text) + '</textarea></div>';
    ui.shown = text;
    const ta = layer().querySelector('textarea');
    ta.focus();
    ta.select();
  }
  function copy(text, name) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => toast('Copiado'), () => showText(name || 'texto', text));
    } else showText(name || 'texto', text);
  }
  let toastT = null;
  function toast(msg) {
    let el = document.querySelector('.toast');
    if (!el) {
      el = document.createElement('div');
      el.className = 'toast';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = msg;
    clearTimeout(toastT);
    toastT = setTimeout(() => el.remove(), 2400);
  }

  // ---------- Mutaciones ----------
  function setTask(id, field, value) {
    if (!canEdit()) return false;
    if (field === 'estimate_h') {
      value = Number(value);
      if (!(value > 0)) { toast('Estimación inválida'); return false; }
    }
    const o = (store.tasks[id] = store.tasks[id] || {});
    o[field] = value;
    const nt = store.newTasks.find((t) => t.id === id);
    if (nt && field !== 'notes') nt[field] = value;
    persist('task', id, o);
    buildModel();
    return true;
  }

  // ---------- Router ----------
  function parseRoute() {
    const h = (location.hash || '#dashboard').slice(1);
    const m = h.match(/^equipo-(.+)$/);
    if (m) return ['equipo', m[1]];
    return [views[h] ? h : 'dashboard', null];
  }
  function render() {
    const r = parseRoute();
    ui.route = r[0];
    ui.sub = r[1];
    document.getElementById('nav').innerHTML = NAV.map((n) => n.grp !== undefined ? (n.grp ? '<div class="grp">' + esc(n.grp) + '</div>' : '<div class="grp"></div>') :
      '<a href="#' + n.id + '"' + (ui.route === n.id ? ' aria-current="page"' : '') + '><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="' + n.icon + '"/></svg>' + esc(n.name) + '</a>').join('') +
      '<div class="grp">Integrantes</div>' + M.data.members.map((m) => '<a href="#equipo-' + esc(m.id) + '"' + (ui.route === 'equipo' && ui.sub === m.id ? ' aria-current="page"' : '') + '>' + dot(m.id) + esc(m.name) + '<span class="muted small" style="margin-left:auto">' + pct(progress(M.scope.filter((t) => t.owner === m.id))) + '%</span></a>').join('');
    const c = clock();
    document.getElementById('top-meta').textContent = c && c.started ? 'Quedan ' + fmtH(Math.max(0, c.remaining)) : 'Plan en horas relativas';
    document.getElementById('side-foot').innerHTML = esc(M.data.project.track || '') + '<br>Datos: ' + esc(window.OPS_BUILT_AT || '');
    let html;
    try {
      html = views[ui.route]();
    } catch (e) {
      html = '<div class="card warn"><h2>Error al dibujar la vista</h2><pre class="small">' + esc(e && e.stack || e) + '</pre></div>';
      console.error(e);
    }
    const drafts = captureDrafts();
    view.innerHTML = html;
    restoreDrafts(drafts);
    document.getElementById('side').classList.remove('open');
  }
  // Conserva lo escrito en formularios entre redibujos (cambios de otros, nuevas versiones).
  function captureDrafts() {
    const out = [];
    document.querySelectorAll('form[data-form]').forEach((f) => {
      for (const el of f.elements) {
        if (!el.name || el.type === 'file' || el.type === 'submit' || el.type === 'button') continue;
        const box = el.type === 'checkbox' || el.type === 'radio';
        const dirty = box ? el.checked !== el.defaultChecked : el.tagName === 'SELECT' ? ![...el.options].some((o) => o.selected === o.defaultSelected && o.selected) : el.value !== el.defaultValue;
        if (dirty) out.push({ f: f.dataset.form, n: el.name, v: el.value, c: box ? el.checked : null });
      }
    });
    return out;
  }
  function restoreDrafts(list) {
    for (const d of list || []) {
      if (!d || !/^[a-z]+$/.test(d.f || '')) continue;
      const f = document.querySelector('form[data-form="' + d.f + '"]');
      if (!f) continue;
      for (const el of f.elements) {
        if (el.name !== d.n) continue;
        if (d.c === null || d.c === undefined) el.value = d.v;
        else if (el.value === d.v) el.checked = d.c;
      }
    }
  }
  function rerender() {
    buildModel();
    render();
  }

  // ---------- Eventos ----------
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) {
      if (!e.target.closest('.search')) document.getElementById('qres').innerHTML = '';
      return;
    }
    const act = el.dataset.act;
    const id = el.dataset.id;
    switch (act) {
      case 'open-task': e.preventDefault(); openTask(id); document.getElementById('qres').innerHTML = ''; break;
      case 'close': closeLayer(); render(); break;
      case 'menu': document.getElementById('side').classList.toggle('open'); break;
      case 'theme': {
        const cur = document.documentElement.dataset.theme;
        const next = cur === 'dark' ? 'light' : cur === 'light' ? '' : 'dark';
        if (next) document.documentElement.dataset.theme = next;
        else delete document.documentElement.dataset.theme;
        try { if (next) localStorage.setItem(THEME_KEY, next); else localStorage.removeItem(THEME_KEY); } catch (x) { /* sin almacenamiento */ }
        toast('Tema: ' + (next === 'dark' ? 'oscuro' : next === 'light' ? 'claro' : 'del sistema'));
        break;
      }
      case 'filter-owner': ui.f.owner = ui.f.owner === id ? '' : id; render(); break;
      case 'clear-filters': ui.f = { owner: '', priority: '', milestone: '', area: '', critical: false, scope: 'plan' }; ui.q = ''; document.getElementById('q').value = ''; render(); break;
      case 'tab': ui.tab[el.dataset.group] = el.dataset.tab; render(); break;
      case 'arch-node': ui.arch.sel = id || null; render(); break;
      case 'arch-owner': ui.arch.owner = id; render(); break;
      case 'new-task': newTaskModal(); break;
      case 'export-json': download('tasks.json', JSON.stringify(exportTasks(), null, 2) + '\n'); break;
      case 'export-md': download('estado-plan.md', exportMd(), 'text/markdown'); break;
      case 'export-backup': download('respaldo-centro-operaciones.json', JSON.stringify(Object.assign({ kind: 'ops-local-backup', exported_at: new Date().toISOString() }, store), null, 2)); break;
      case 'copy-json': copy(JSON.stringify(exportTasks(), null, 2), 'tasks.json'); break;
      case 'copy': copy(el.dataset.text); break;
      case 'copy-shown': copy(ui.shown, 'texto'); break;
      case 'reset-local':
        if (sync.mode !== 'local') break;
        if (!ui.confirmReset) { ui.confirmReset = true; render(); setTimeout(() => { ui.confirmReset = false; }, 5000); break; }
        ui.confirmReset = false;
        store = emptyStore();
        save();
        rerender();
        toast('Cambios locales descartados');
        break;
      case 'del-interview': {
        if (!canEdit()) break;
        const it = store.interviews[Number(el.dataset.i)];
        if (!it) break;
        store.interviews.splice(Number(el.dataset.i), 1);
        persist('interview', it.key || rid(), null);
        render();
        break;
      }
      case 'del-decision': {
        if (!canEdit()) break;
        const d = store.decisions.find((x) => (x.key || x.id) === id);
        if (!d) break;
        store.decisions = store.decisions.filter((x) => x !== d);
        persist('decision', d.key || d.id, null);
        render();
        break;
      }
      default: break;
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && layer().innerHTML) { closeLayer(); render(); }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('g[data-act]')) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
    if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); document.getElementById('q').focus(); }
  });

  document.addEventListener('change', (e) => {
    const el = e.target;
    const k = el.dataset && el.dataset.change;
    if (!k) return;
    if (k === 'task') {
      const ok = setTask(el.dataset.id, el.dataset.field, el.value);
      if (el.dataset.field !== 'notes' || !ok) openTask(el.dataset.id, true);
      if (ok) toast(savedMsg());
    } else if (k === 'acc') {
      if (!canEdit()) { el.checked = !el.checked; return; }
      const o = (store.tasks[el.dataset.id] = store.tasks[el.dataset.id] || {});
      o.checks = (o.checks || []).slice();
      o.checks[Number(el.dataset.i)] = el.checked;
      for (let i = 0; i < o.checks.length; i++) o.checks[i] = !!o.checks[i];
      persist('task', el.dataset.id, o);
      buildModel();
    } else if (k === 'filter') {
      ui.f[el.dataset.key] = el.value;
      render();
    } else if (k === 'filter-critical') {
      ui.f.critical = el.checked;
      render();
    } else if (k === 'gantt-deps') {
      ui.gantt.deps = el.checked;
      render();
    } else if (k === 'gantt-scope') {
      ui.gantt.scope = el.value;
      render();
    } else if (k === 'hyp') {
      if (!canEdit()) return render();
      store.hyp[el.dataset.id] = el.value;
      persist('hyp', el.dataset.id, { value: el.value });
    } else if (k === 'dec-status') {
      if (!canEdit()) return render();
      store.decStatus[el.dataset.id] = el.value;
      persist('decStatus', el.dataset.id, { value: el.value });
      render();
    } else if (k === 'check') {
      if (!canEdit()) { el.checked = !el.checked; return; }
      const l = (store.checks[el.dataset.list] = store.checks[el.dataset.list] || {});
      l[el.dataset.i] = el.checked;
      persist('check', el.dataset.list + '~' + el.dataset.i, { list: el.dataset.list, i: el.dataset.i, value: el.checked });
      render();
    } else if (k === 'import') {
      if (sync.mode !== 'local') { el.value = ''; return toast('En la página compartida la base viene del repositorio.'); }
      const f = el.files && el.files[0];
      if (!f) return;
      const rd = new FileReader();
      rd.onload = () => {
        try {
          const j = JSON.parse(rd.result);
          if (j.kind === 'ops-local-backup') {
            store = Object.assign(emptyStore(), j);
            delete store.kind;
            delete store.exported_at;
          } else if (Array.isArray(j.tasks) && Array.isArray(j.members)) {
            const v = S.validate(j);
            if (v.errors.length) return toast('El archivo tiene errores: ' + v.errors[0]);
            store.base = j;
            store.tasks = {};
            store.newTasks = [];
            store.settings = {};
          } else return toast('Formato no reconocido');
          save();
          rerender();
          toast('Importado');
        } catch (x) {
          toast('No se pudo leer el JSON');
        }
      };
      rd.readAsText(f);
    }
  });

  document.addEventListener('submit', (e) => {
    const form = e.target;
    const kind = form.dataset.form;
    if (!kind) return;
    e.preventDefault();
    const fd = new FormData(form);
    if (!canEdit()) return;
    if (kind === 'task') {
      const n = store.newTasks.length + 1;
      let nid = shared() ? 'NEW-' + Math.random().toString(36).slice(2, 6).toUpperCase() : 'NEW-' + String(n).padStart(2, '0');
      while (M.byId.has(nid)) nid = 'NEW-' + String(Math.floor(Math.random() * 900) + 100);
      const deps = String(fd.get('deps') || '').split(',').map((x) => x.trim().toUpperCase()).filter(Boolean);
      const bad = deps.filter((d) => !M.byId.has(d));
      if (bad.length) return toast('No existen: ' + bad.join(', '));
      store.newTasks.push({
        id: nid, title: String(fd.get('title')), owner: String(fd.get('owner')), collab: [], area: 'core', component: null,
        priority: String(fd.get('priority')), estimate_h: Number(fd.get('estimate_h')) || 1, deps, milestone: String(fd.get('milestone') || '') || null,
        status: 'backlog', description: String(fd.get('description') || ''), objective: '', inputs: [], deliverable: String(fd.get('deliverable') || ''),
        acceptance: String(fd.get('acceptance') || '').split('\n').map((x) => x.trim()).filter(Boolean), risks: [], files: [], contingency: null, isNew: true,
      });
      persist('newTask', nid, store.newTasks[store.newTasks.length - 1]);
      form.reset();
      closeLayer();
      rerender();
      const v = S.validate(M.data);
      if (v.errors.length) toast('Atención: ' + v.errors[0]);
      else toast('Tarea ' + nid + ' creada');
    } else if (kind === 'decision') {
      const n = D.decisions.decisions.length + store.decisions.length + 1;
      const key = rid();
      store.decisions.push({
        key, id: 'D-' + String(n).padStart(3, '0'), title: String(fd.get('title')), owner: String(fd.get('owner')), date: new Date().toISOString().slice(0, 10), status: 'propuesta',
        decision: String(fd.get('decision')), alternatives: String(fd.get('alternatives') || '').split('\n').filter(Boolean), justification: String(fd.get('justification') || ''), consequences: String(fd.get('consequences') || ''),
      });
      persist('decision', key, store.decisions[store.decisions.length - 1]);
      form.reset();
      render();
      toast('Decisión guardada');
    } else if (kind === 'interview') {
      const key = rid();
      store.interviews.push({ key, date: String(fd.get('date')), role: String(fd.get('role')), hyps: String(fd.get('hyps') || ''), notes: String(fd.get('notes')) });
      persist('interview', key, store.interviews[store.interviews.length - 1]);
      form.reset();
      render();
      toast('Entrevista guardada');
    } else if (kind === 'settings') {
      store.settings = {
        start_iso: String(fd.get('start_iso') || '') || null,
        total_hours: Number(fd.get('total_hours')) || M.settings.total_hours,
        capacity_h: Number(fd.get('capacity_h')) || M.settings.capacity_h,
        include_priorities: fd.getAll('inc').length ? fd.getAll('inc') : ['P0'],
      };
      persist('settings', 'main', store.settings);
      rerender();
      toast('Ajustes guardados');
    }
  });

  // Arrastrar y soltar en el kanban
  let dragId = null;
  document.addEventListener('dragstart', (e) => {
    const c = e.target.closest && e.target.closest('[data-drag]');
    if (!c) return;
    dragId = c.dataset.drag;
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', dragId); } catch (x) { /* Safari */ }
  });
  document.addEventListener('dragover', (e) => {
    const col = e.target.closest && e.target.closest('[data-drop]');
    if (!col || !dragId) return;
    e.preventDefault();
    document.querySelectorAll('.col.over').forEach((x) => x !== col && x.classList.remove('over'));
    col.classList.add('over');
  });
  document.addEventListener('drop', (e) => {
    const col = e.target.closest && e.target.closest('[data-drop]');
    if (!col || !dragId) return;
    e.preventDefault();
    const t = M.byId.get(dragId);
    const to = col.dataset.drop;
    if (t && t.status !== to && setTask(dragId, 'status', to)) {
      const waits = depsPending(M.byId.get(dragId));
      toast(dragId + ' → ' + STATUS_L[to] + (to === 'in_progress' && waits.length ? ' (ojo: espera ' + waits.join(', ') + ')' : ''));
    }
    dragId = null;
    render();
  });
  document.addEventListener('dragend', () => { dragId = null; document.querySelectorAll('.col.over').forEach((x) => x.classList.remove('over')); });

  // Búsqueda global
  const q = document.getElementById('q');
  q.addEventListener('input', () => {
    ui.q = q.value.trim();
    const box = document.getElementById('qres');
    if (ui.route === 'kanban') { render(); q.focus(); box.innerHTML = ''; return; }
    if (!ui.q) { box.innerHTML = ''; return; }
    const hits = M.tasks.filter((t) => matchQ(t, ui.q)).slice(0, 10);
    box.innerHTML = '<div class="card" style="position:absolute;left:0;right:0;top:46px;z-index:30;padding:6px;max-height:60vh;overflow:auto">' + (hits.length ? hits.map((t) => '<div style="padding:6px 4px">' + taskLink(t.id) + ' ' + st(t.status) + '</div>').join('') + '<div style="padding:6px 4px"><a href="#kanban">Ver todas en el kanban →</a></div>' : '<div class="empty">Sin resultados</div>') + '</div>';
  });

  window.addEventListener('hashchange', () => { closeLayer(); render(); view.focus({ preventScroll: true }); window.scrollTo(0, 0); });
  setInterval(() => { if (!layer().innerHTML && ui.route === 'dashboard' && !document.activeElement.closest('form')) render(); }, 60000);

  // Slider del caso: actualiza solo su resultado.
  document.addEventListener('input', (e) => {
    const el = e.target;
    if (!el.dataset || el.dataset.input !== 'acopio') return;
    ui.acopio = Number(el.value);
    const out = document.getElementById('acopio-out');
    const v = document.getElementById('acopio-v');
    if (out) out.innerHTML = acopioOut(ui.acopio);
    if (v) v.textContent = String(ui.acopio);
  });

  // Exportar como Markdown desde claude.ai: entrega todas las tareas, no solo las visibles.
  window.addEventListener('claude:export', (e) => {
    if (!M || !e.detail || typeof e.detail.setRows !== 'function') return;
    if (ui.route !== 'kanban' && ui.route !== 'equipo' && ui.route !== 'gantt') return;
    const ts = ui.route === 'equipo' && ui.sub ? M.tasks.filter((t) => t.owner === ui.sub) : M.tasks;
    e.detail.setRows('#view', ts.map((t) => {
      const p = M.plan.byId[t.id];
      return { Id: t.id, Tarea: t.title, Responsable: member(t.owner).name, Estado: STATUS_L[t.status] || t.status, Prioridad: t.priority, Horas: String(t.estimate_h), Hito: t.milestone || '', Plan: p ? 'H' + fmtN(p.start) + '–' + fmtN(p.end) : 'fuera del plan', 'Depende de': (t.deps || []).join(', '), Criterios: (t.acceptance || []).map((a, i) => (t.checks[i] ? '[x] ' : '[ ] ') + a).join(' · '), Notas: t.notes || '' };
    }));
  });

  // Arranque. En claude.ai conserva filtros, pestañas, panel abierto y borradores entre versiones.
  const hot = window.claude && window.claude.hot;
  if (hot && typeof hot.snapshot === 'function') {
    hot.snapshot(() => ({ f: ui.f, tab: ui.tab, gantt: ui.gantt, arch: ui.arch, acopio: ui.acopio, drawer: ui.drawer, newTask: !!layer().querySelector('form[data-form="task"]'), drafts: captureDrafts() }));
  }
  function boot(d) {
    d = d || {};
    for (const k of ['f', 'tab', 'gantt', 'arch']) if (d[k] && typeof d[k] === 'object') Object.assign(ui[k], d[k]);
    if (typeof d.acopio === 'number') ui.acopio = d.acopio;
    buildModel();
    banner();
    render();
    if (d.newTask) newTaskModal();
    restoreDrafts(d.drafts);
    if (d.drawer && M.byId.get(d.drawer)) openTask(d.drawer, true);
    window.__opsReady = true;
    initSync();
  }
  if (hot && typeof hot.ready === 'function') hot.ready(boot);
  else boot(hot && hot.data);
})();
