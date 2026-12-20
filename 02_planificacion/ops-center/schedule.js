/*
 * Motor de planificación compartido por el centro de operaciones (navegador)
 * y por los scripts de build/tests (Node). Sin dependencias.
 *
 * - validate(data): errores y advertencias del backlog canónico.
 * - schedule(data, opts): plan sin esperas innecesarias (non-delay) respetando
 *   dependencias y que cada integrante hace una tarea a la vez.
 *   Devuelve inicio/fin por tarea, carga por integrante y la cadena crítica.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OpsSchedule = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const PRIORITIES = ['P0', 'P1', 'P2', 'P3'];
  const STATUSES = ['backlog', 'ready', 'in_progress', 'review', 'blocked', 'done'];
  const EPS = 1e-6;
  const rank = (p) => {
    const i = PRIORITIES.indexOf(p);
    return i < 0 ? 9 : i;
  };

  function index(tasks) {
    const byId = new Map();
    for (const t of tasks) byId.set(t.id, t);
    return byId;
  }

  function findCycle(tasks) {
    const byId = index(tasks);
    const state = new Map();
    const stack = [];
    let cycle = null;
    function visit(id) {
      if (cycle) return;
      state.set(id, 1);
      stack.push(id);
      const t = byId.get(id);
      for (const d of (t && t.deps) || []) {
        if (!byId.has(d)) continue;
        if (state.get(d) === 1) {
          cycle = stack.slice(stack.indexOf(d)).concat(d);
          return;
        }
        if (!state.get(d)) visit(d);
        if (cycle) return;
      }
      stack.pop();
      state.set(id, 2);
    }
    for (const t of tasks) if (!state.get(t.id)) visit(t.id);
    return cycle;
  }

  function validate(data) {
    const errors = [];
    const warnings = [];
    const tasks = data.tasks || [];
    const members = new Set((data.members || []).map((m) => m.id));
    const milestones = new Set((data.milestones || []).map((m) => m.id));
    const byId = new Map();
    for (const t of tasks) {
      if (!t.id) errors.push('Tarea sin id: ' + JSON.stringify(t.title));
      else if (byId.has(t.id)) errors.push('Id duplicado: ' + t.id);
      byId.set(t.id, t);
    }
    for (const t of tasks) {
      const where = t.id + ': ';
      if (!t.title) errors.push(where + 'sin título');
      if (!members.has(t.owner)) errors.push(where + 'responsable desconocido "' + t.owner + '"');
      for (const c of t.collab || []) if (!members.has(c)) errors.push(where + 'colaborador desconocido "' + c + '"');
      if (!PRIORITIES.includes(t.priority)) errors.push(where + 'prioridad inválida ' + t.priority);
      if (!STATUSES.includes(t.status)) errors.push(where + 'estado inválido ' + t.status);
      if (!(typeof t.estimate_h === 'number' && t.estimate_h > 0)) errors.push(where + 'estimación inválida');
      if (t.milestone && !milestones.has(t.milestone)) errors.push(where + 'hito desconocido ' + t.milestone);
      if (!t.deliverable) warnings.push(where + 'sin entregable');
      if (!t.acceptance || !t.acceptance.length) warnings.push(where + 'sin criterios de aceptación');
      for (const d of t.deps || []) {
        if (d === t.id) errors.push(where + 'depende de sí misma');
        const dep = byId.get(d);
        if (!dep) {
          errors.push(where + 'dependencia inexistente ' + d);
          continue;
        }
        if (rank(dep.priority) > rank(t.priority)) {
          errors.push(where + 'prioridad invertida: ' + t.priority + ' depende de ' + d + ' (' + dep.priority + ')');
        }
      }
    }
    const cycle = findCycle(tasks);
    if (cycle) errors.push('Ciclo de dependencias: ' + cycle.join(' → '));
    return { errors, warnings };
  }

  function tails(tasks) {
    // Longitud del camino más largo desde la tarea hasta el final (incluye su duración).
    const byId = index(tasks);
    const children = new Map(tasks.map((t) => [t.id, []]));
    for (const t of tasks) for (const d of t.deps || []) if (children.has(d)) children.get(d).push(t.id);
    const memo = new Map();
    function tail(id, seen) {
      if (memo.has(id)) return memo.get(id);
      if (seen.has(id)) return 0;
      seen.add(id);
      let best = 0;
      for (const c of children.get(id) || []) best = Math.max(best, tail(c, seen));
      seen.delete(id);
      const v = best + (byId.get(id).estimate_h || 0);
      memo.set(id, v);
      return v;
    }
    for (const t of tasks) tail(t.id, new Set());
    return memo;
  }

  function schedule(data, opts) {
    // Generación serial con relleno de huecos: las tareas se toman en orden de
    // hito → prioridad → inicio más temprano posible → cola más larga, y cada una
    // ocupa el primer hueco libre de su responsable tras sus dependencias.
    opts = opts || {};
    const include = new Set(opts.include || ['P0', 'P1']);
    const all = data.tasks || [];
    const tasks = all.filter((t) => include.has(t.priority));
    const inSet = new Set(tasks.map((t) => t.id));
    const tailOf = tails(tasks);
    const msOrder = new Map((data.milestones || []).map((m, i) => [m.id, i]));
    const msRank = (t) => (msOrder.has(t.milestone) ? msOrder.get(t.milestone) : 99);
    const busy = {};
    const result = {};
    const unscheduled = new Set(tasks.map((t) => t.id));
    const byId = index(tasks);
    const external = [];

    function slot(owner, earliest, dur) {
      const iv = busy[owner] || [];
      let s = earliest;
      for (const [a, b] of iv) {
        if (s + dur <= a + EPS) break;
        if (b > s) s = Math.max(s, b);
      }
      return s;
    }
    function occupy(owner, s, e, id) {
      const iv = (busy[owner] = busy[owner] || []);
      iv.push([s, e, id]);
      iv.sort((x, y) => x[0] - y[0]);
    }

    while (unscheduled.size) {
      let best = null;
      let bestKey = null;
      for (const id of unscheduled) {
        const t = byId.get(id);
        const deps = (t.deps || []).filter((d) => inSet.has(d));
        if (!deps.every((d) => result[d])) continue;
        const depEnd = deps.reduce((m, d) => Math.max(m, result[d].end), 0);
        const s = slot(t.owner, depEnd, t.estimate_h);
        const key = [msRank(t), rank(t.priority), s, -(tailOf.get(id) || 0), id];
        if (!bestKey || less(key, bestKey)) {
          best = t;
          bestKey = key;
        }
      }
      if (!best) break; // ciclo: se detiene para no colgar el navegador
      const start = bestKey[2];
      const end = start + best.estimate_h;
      result[best.id] = { start, end, critical: false };
      occupy(best.owner, start, end, best.id);
      unscheduled.delete(best.id);
      for (const d of best.deps || []) if (!inSet.has(d)) external.push([best.id, d]);
    }

    // Cadena crítica: desde la tarea que termina más tarde, retroceder por el
    // predecesor (dependencia o tarea contigua del mismo responsable) que fija su inicio.
    let last = null;
    for (const id in result) if (!last || result[id].end > result[last].end + EPS) last = id;
    const criticalIds = [];
    let cur = last;
    const guard = new Set();
    while (cur && !guard.has(cur)) {
      guard.add(cur);
      result[cur].critical = true;
      criticalIds.unshift(cur);
      const t = byId.get(cur);
      const s = result[cur].start;
      if (s <= EPS) break;
      let prev = null;
      for (const d of t.deps || []) {
        if (result[d] && Math.abs(result[d].end - s) < EPS) {
          prev = d;
          break;
        }
      }
      if (!prev) {
        const hit = (busy[t.owner] || []).find((x) => Math.abs(x[1] - s) < EPS);
        if (hit) prev = hit[2];
      }
      cur = prev;
    }

    const perMember = {};
    for (const m of data.members || []) {
      const iv = busy[m.id] || [];
      perMember[m.id] = {
        load: sum(iv.map((x) => x[1] - x[0])),
        end: iv.reduce((mx, x) => Math.max(mx, x[1]), 0),
        count: iv.length,
        sequence: iv.map((x) => x[2]),
      };
    }

    const milestoneEnd = {};
    for (const t of tasks) {
      if (!t.milestone || !result[t.id]) continue;
      milestoneEnd[t.milestone] = Math.max(milestoneEnd[t.milestone] || 0, result[t.id].end);
    }

    const makespan = Object.values(result).reduce((m, r) => Math.max(m, r.end), 0);
    return {
      byId: result,
      makespan,
      perMember,
      criticalIds,
      milestoneEnd,
      unscheduled: Array.from(unscheduled),
      externalDeps: external,
    };
  }

  function cutSuggestions(data, plan, capacity, include) {
    // Para cada integrante que excede la capacidad, propone recortar P2 y luego P1.
    const out = [];
    const inc = new Set(include || ['P0', 'P1']);
    for (const m of data.members || []) {
      const pm = plan.perMember[m.id];
      if (!pm || pm.end <= capacity + EPS) continue;
      let excess = pm.end - capacity;
      const optional = data.tasks
        .filter((t) => t.owner === m.id && inc.has(t.priority) && t.priority !== 'P0' && t.status !== 'done')
        .sort((a, b) => rank(b.priority) - rank(a.priority) || b.estimate_h - a.estimate_h);
      const cut = [];
      for (const t of optional) {
        if (excess <= EPS) break;
        cut.push(t.id);
        excess -= t.estimate_h;
      }
      out.push({ member: m.id, over: pm.end - capacity, cut, stillOver: Math.max(0, excess) });
    }
    return out;
  }

  function sum(a) {
    return a.reduce((s, x) => s + (x || 0), 0);
  }

  function less(a, b) {
    for (let i = 0; i < a.length; i++) {
      if (typeof a[i] === 'number') {
        if (a[i] < b[i] - EPS) return true;
        if (a[i] > b[i] + EPS) return false;
      } else {
        if (a[i] < b[i]) return true;
        if (a[i] > b[i]) return false;
      }
    }
    return false;
  }

  return { PRIORITIES, STATUSES, validate, schedule, cutSuggestions, findCycle, rank };
});
