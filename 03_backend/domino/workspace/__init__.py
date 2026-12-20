"""Espacio de trabajo vivo: la plataforma como zona de trabajo del agente.

La cartera, los casos y la bandeja de avisos salen de `05_datos/demo/workspace.json`
(datos simulados). Nada llega estructurado: el agente revisa cada caso con
`revisar_caso` y convierte cada aviso de la bandeja en una alerta con
`clasificar_aviso`. Los avisos llegan de a uno cada `WORKSPACE_FEED_SECONDS`
segundos (0 = solo a pedido), y cada corrida del agente se publica como actividad.
La interfaz lo sigue por SSE en `/api/workspace/stream`.
"""

import asyncio
from collections import deque
from datetime import date, datetime, timezone
from hashlib import sha256
import json
import logging
import os
from pathlib import Path
import time

from ..agent import loop as agent_loop
from ..agent import service
from ..agent.tools import (AlternativeArgs, MatchArgs, NoArgs, evaluate_alternative,
                           find_precedents, project_overview, real_data)
from ..kb.queries import comparables
from data.datos_reales import parametro, regla_base
from ..runtime.replay import enabled as replay_enabled

ROOT = Path(__file__).resolve().parents[3]
DATASET = ROOT / "05_datos/demo/workspace.json"
log = logging.getLogger("groundzero.workspace")

STATUS = {"viable": "ok", "no_viable": "blocked", "faltan_datos": "missing"}
TASK_LABELS = {
    "revisar_caso": "revisó un caso",
    "clasificar_aviso": "leyó un aviso de la bandeja",
    "resumir_evaluacion": "resumió una evaluación",
    "interpretar_solicitud": "interpretó una solicitud del mandante",
    "interpretar_aviso": "leyó un aviso de cierre vial",
    "nota_correo": "redactó un correo al equipo",
    "proponer_solucion": "propuso una solución",
    "responder_cierre_vial": "respondió a un cierre vial",
}
# Agentes de dominio que hay detrás de cada herramienta.
SUBAGENTS = {
    "comparar_cifras": ["Costos y plazos"],
    "evaluar_alternativa": ["Normativa", "Costos y plazos", "Ingeniería"],
    "comparar_alternativas": ["Normativa", "Costos y plazos", "Ingeniería"],
    "buscar_antecedentes": ["Match"],
    "verificar_configuracion": ["Normativa"],
    "consultar_caso": ["Expediente"],
    "borrador_consulta_proveedor": ["Proveedores"],
    "consultar_norma_zona": ["Normativa"],
    "buscar_ordenanza": ["Normativa"],
    "analizar_mercado": ["Mercado"],
    "comparables_entorno": ["Mercado"],
    "parametros_demo": ["Mercado"],
}
# Las tareas de la demo guiada trabajan sobre Providencia.
PROVIDENCIA_TASKS = {"resumir_evaluacion", "interpretar_solicitud", "interpretar_aviso", "nota_correo",
                     "proponer_solucion", "responder_cierre_vial"}


def feed_seconds() -> float:
    try:
        return max(0.0, float(os.getenv("WORKSPACE_FEED_SECONDS", "45")))
    except ValueError:
        return 45.0


def stamp() -> int:
    return int(time.time() * 1000)


def iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def number(value: float, decimals: int = 0) -> str:
    text = f"{value:,.{decimals}f}"
    return text.replace(",", "§").replace(".", ",").replace("§", ".")


def providencia_references(case: dict, photo: dict) -> list[dict]:
    """Antecedentes públicos para el escenario sintético, usando la misma foto que el agente."""
    place = case["proyecto"]
    commune, zone = place["comuna"], place["zona"]
    references = []
    rule = regla_base(photo, commune, zone)
    if rule and rule["origen_dato"] == "real":
        url, page = rule["url_fuente"], rule["pagina_pdf"]
        height = rule["altura_max_base_m"]
        limit = f"{rule['pisos_max_base']} pisos y {number(height)} m como máximos de referencia. " if height is not None else ""
        references.append({
            "label": f"Plan Regulador Comunal · {zone}",
            "text": (f"{limit}{rule['cita_exacta']}. La zona del predio y su superficie "
                     "quedan pendientes de confirmar con el Certificado de Informaciones Previas (CIP) y el expediente."),
            "url": f"{url}#page={page}" if url and page else url,
        })
    surroundings = photo.get("comunas", {}).get(commune, {})
    point = surroundings.get("punto_referencia") or {}
    buildings = [item for item in surroundings.get("edificios", []) if item["origen_dato"] == "real"]
    if buildings and point.get("origen_dato") == "real":
        sample = comparables(buildings, 600)
        location = point["descripcion"].partition(" (")[0].rstrip(".")
        references.append({
            "label": "Mercado · entorno del cruce de referencia",
            "text": (f"{location}. La muestra en un radio de {sample['radio_m']} m incluye "
                     f"{sample['total_edificios']} edificios. Hay "
                     f"{sample['residenciales_en_venta_con_precio']} residenciales en venta con suficientes "
                     "precios publicados por unidad para la comparación de Mercado."),
        })
    return references


def domain_figures(case: dict) -> dict:
    """Costo y plazo de Providencia calculados por los agentes de dominio, no escritos a mano."""
    closure = case["cierre_vial_conocido"]
    storage = closure["costos_acopio_uf"][0]
    result = evaluate_alternative(AlternativeArgs(
        alternativa_id="B", estrategia="anticipar_acopio", costo_acopio_uf=storage,
        semanas_cierre=closure["semanas_cierre"],
    ))["costos_y_plazos"]
    price = case["condiciones_comerciales"]["precio_venta_uf"]
    base, request = case["linea_base"], case["solicitud_mandante"]
    return {
        "overview": (f"El edificio tiene {base['pisos']} pisos de {number(base['superficie_planta_m2'])} m² cada uno, con "
                     f"una superficie construida de {number(base['superficie_total_m2'])} m². El mandante pidió sumar al "
                     f"menos {number(request['superficie_minima_adicional_m2'])} m² en un plazo máximo de "
                     f"{request['plazo_max_semanas']} semanas."),
        "cost": (f"El cambio se estima en {number(result['costo_total_uf'])} UF con acopio anticipado de "
                 f"{number(storage)} UF. A un precio de {number(price)} UF, el margen sería de "
                 f"{number(result['margen_venta_pct'], 2)} %."),
        "timing": (f"Se estiman {result['plazo_total_semanas']} semanas con acopio. El límite del mandante es de "
                   f"{result['plazo_max_semanas']} semanas."),
        "computed_by": "Costos y plazos",
    }


def trace_of(run: agent_loop.Run) -> dict:
    tools = [step["name"] for step in run.steps if step["type"] == "tool"]
    return {"task": run.task, "status": run.status, "source": run.source, "provider": run.provider,
            "model": run.model, "latency_ms": run.latency_ms, "tokens_in": run.tokens_in,
            "tokens_out": run.tokens_out, "tools": tools, "errors": run.errors}


def report_of(run: agent_loop.Run) -> dict:
    """La revisión del agente en la forma que usa la interfaz. Sin modelo, la interfaz usa sus reglas locales."""
    output = run.output
    review = {"agent": trace_of(run), "fallback": run.status != "ok"}
    if run.status != "ok":
        return {**review, "report": None, "options": []}
    return {
        **review,
        "report": {"status": STATUS[output["estado"]], "topic": output["tema"], "reason": output["motivo"],
                   "steps": output["pasos"]},
        "options": [{"title": item["titulo"], "detail": item["detalle"], "draft": item["borrador"], "topic": output["tema"]}
                    for item in output["alternativas"]],
        "comparisons": output.get("comparaciones", []),
    }


class Workspace:
    def __init__(self):
        self.loop: asyncio.AbstractEventLoop | None = None
        self.generation = 0
        self.reset()

    # ------------------------------------------------------------------ estado
    def reset(self) -> dict:
        data = json.loads(DATASET.read_text(encoding="utf-8"))
        self.generation += 1
        self.meta = {"data_origin": data["origen_datos"], "note": data["nota"]}
        photo = real_data() or {}
        self.projects = [self.project_view(item, photo) for item in data["proyectos"]]
        self.by_id = {item["id"]: item for item in self.projects}
        self.case_texts = data["casos"]
        self.cases: dict[str, list[dict]] = {}
        for project_id, texts in data["casos"].items():
            self.cases[project_id] = [
                {"id": len(texts) - index, "description": text, "pending": True, "started": stamp(), "closed": False,
                 "history": [], "report": None, "options": [], "source": "api"}
                for index, text in enumerate(texts)
            ]
        self.inbox = data["bandeja"]
        self.released: set[str] = set()
        self.processing: set[str] = set()
        self.notices: list[dict] = []
        self.reviews: dict[str, dict] = {}
        self.documents: dict[str, dict] = {}
        self.review_cache: dict[str, dict] = {}
        self.events: deque[tuple[int, str, dict]] = deque(maxlen=400)
        self.seq = 0
        self.activity: deque[dict] = deque(maxlen=60)
        self.running: dict[str, dict] = {}
        self.started = False
        self.feed_task: asyncio.Task | None = None
        self.next_release_at: float | None = None
        return self.snapshot()

    def project_view(self, item: dict, photo: dict) -> dict:
        view = {
            "id": item["id"], "name": item["nombre"], "location": item["ubicacion"], "model": item["maqueta"],
            "stage": item["etapa"], "agent": item["agente"], "favorite": item.get("favorito", False),
            "overview": item["resumen"], "next": item["siguiente"], "cost": item.get("costo", ""),
            "timing": item.get("plazo", ""), "source": "api", "data_origin": "simulado",
        }
        references = list(item.get("referencias", []))
        if item.get("dominio") == "providencia":
            case = project_overview(NoArgs())
            view.update(domain_figures(case), domain="providencia")
            references.extend(providencia_references(case, photo))
        uf = parametro(photo, "uf_fecha_demo")
        if uf and uf["origen_dato"] == "real" and uf["valor"] is not None and uf["fecha_referencia"]:
            reference_date = date.fromisoformat(uf["fecha_referencia"]).strftime("%d/%m/%Y")
            references.append({"label": "Unidad de Fomento · SII", "url": uf.get("url_fuente"),
                               "text": f"{number(uf['valor'], 2)} CLP por UF al {reference_date}."})
        if references:
            view["references"] = references
        return view

    def snapshot(self) -> dict:
        waiting = [item for item in self.inbox if item["id"] not in self.released and not item.get("opcional")]
        return {
            **self.meta,
            "mode": "replay" if replay_enabled() else "live",
            "projects": self.projects,
            "feed": {"seconds": feed_seconds(), "waiting": len(waiting), "next_at": self.next_release_at},
            "activity": list(self.activity),
            "running": list(self.running.values()),
            "reading": [{"id": item["id"], "origin": item["origen"], "project": item["proyecto"]}
                        for item in self.inbox if item["id"] in self.processing],
            "cases": self.cases,
            "notices": self.notices,
            "documents": list(reversed(self.documents.values())),
            "cursor": self.seq,
        }

    def project(self, project_id: str) -> dict | None:
        return self.by_id.get(project_id)

    # ------------------------------------------------------------------ eventos
    def publish(self, name: str, data: dict) -> None:
        self.seq += 1
        self.events.append((self.seq, name, data))

    def since(self, cursor: int) -> list[tuple[int, str, dict]]:
        return [event for event in self.events if event[0] > cursor]

    def observe(self, event: dict) -> None:
        """Observador del bucle del agente: corre en el hilo de trabajo y publica en el bucle de la API."""
        if self.loop is None or self.loop.is_closed():
            return
        self.loop.call_soon_threadsafe(self.record_activity, event)

    def record_activity(self, event: dict) -> None:
        if event["phase"] == "step":
            running = self.running.get(event["id"])
            if running is None:
                return
            step = {key: event[key] for key in ("kind", "name", "model", "provider", "problems") if key in event}
            step["at"] = stamp()
            if step["kind"] == "tool":
                step["subagents"] = SUBAGENTS.get(step.get("name"), [])
            running.setdefault("steps", []).append(step)
            self.publish("activity", {"id": event["id"], "phase": "step", "step": step})
            return
        context = event.get("context") or {}
        project_id = context.get("project") or ("p01" if event["task"] in PROVIDENCIA_TASKS else None)
        project = self.by_id.get(project_id) if project_id else None
        base = {"id": event["id"], "task": event["task"], "tier": event["tier"],
                "label": context.get("label") or TASK_LABELS.get(event["task"], event["task"]),
                "project": project_id, "project_name": project["name"] if project else None, "at": stamp(),
                **{key: context[key] for key in ("review", "case", "notice") if key in context}}
        if event["phase"] == "start":
            item = {**base, "phase": "start", "steps": []}
            self.running[event["id"]] = item
        else:
            self.running.pop(event["id"], None)
            tools = event.get("tools", [])
            item = {**base, "phase": "end", "status": event["status"], "source": event["source"],
                    "provider": event["provider"], "model": event["model"], "latency_ms": event["latency_ms"],
                    "tools": tools, "subagents": sorted({name for tool in tools for name in SUBAGENTS.get(tool, [])})}
            self.activity.appendleft(item)
        self.publish("activity", item)

    def archive(self, project: dict, kind: str, reference: str, title: str, agent: dict, sections: list) -> None:
        """Registra una salida verificada junto con el caso, la revisión o el aviso que la originó."""
        if not agent or agent["status"] != "ok":
            return
        document_id = f"{project['id']}:{kind}:{reference}"
        if document_id in self.documents:
            return
        document = {"id": document_id, "project": project["id"], "kind": kind, "reference": reference,
                    "title": title, "at": stamp(), "agent": agent, "data_origin": project["data_origin"],
                    "sections": [{"label": label, "text": value} for label, value in sections if value]}
        self.documents[document_id] = document
        self.publish("document", document)

    def archive_review(self, project: dict, kind: str, reference: str, title: str, text: str, review: dict) -> None:
        report = review["report"]
        if not report:
            return
        self.archive(project, kind, reference, title, review["agent"], [
            ("Solicitud", text),
            ("Hallazgo", report["reason"]),
            ("Próximos pasos", "\n".join(report["steps"])),
            *((option["title"], "\n".join([option["detail"], option["draft"]])) for option in review["options"]),
        ])

    # ------------------------------------------------------------------ trabajo del agente
    def ensure_started(self) -> None:
        """Arranca la primera vez que alguien abre la plataforma: revisa los casos y publica los primeros avisos."""
        if self.started:
            return
        self.started = True
        self.loop = asyncio.get_running_loop()
        if self.observe not in agent_loop.OBSERVERS:
            agent_loop.OBSERVERS.append(self.observe)
        self.slots = asyncio.Semaphore(2)
        generation = self.generation
        for project_id, rows in self.cases.items():
            for row in rows:
                self.spawn(self.review_seed(generation, project_id, row))
        for item in self.inbox:
            if item.get("inicial"):
                self.release(item)
        for project in self.projects:
            if project.get("domain") == "providencia":
                self.spawn(self.coordinate_providencia(generation, project))
        if feed_seconds() > 0:
            self.feed_task = self.spawn(self.feed(generation))

    def spawn(self, coroutine) -> asyncio.Task:
        task = asyncio.get_running_loop().create_task(coroutine)
        TASKS.add(task)
        task.add_done_callback(TASKS.discard)
        return task

    async def work(self, label: dict, function, *args):
        """Corre una tarea del agente en un hilo, con la obra y la etiqueta para la actividad."""
        async with self.slots:
            def call():
                agent_loop.CONTEXT.set(label)
                return function(*args)
            return await asyncio.to_thread(call)

    async def coordinate_providencia(self, generation: int, project: dict) -> None:
        """Cruza el expediente, los comparables y la evaluación técnica del escenario de demo."""
        task = "coordinar_providencia"
        run_id = f"{task}-{generation}-{project['id']}"
        steps = []
        base = {"id": run_id, "task": task, "tier": "complex",
                "context": {"project": project["id"], "label": "coordinó el diagnóstico técnico"}}
        self.record_activity({**base, "phase": "start"})
        start = time.monotonic()
        status = "ok"

        async def consult(name, function, args):
            if generation != self.generation:
                raise asyncio.CancelledError
            self.record_activity({**base, "phase": "step", "kind": "tool", "name": name})
            result = await asyncio.to_thread(function, args)
            steps.append(name)
            return result

        try:
            case = await consult("consultar_caso", project_overview, NoArgs())
            match = await consult("buscar_antecedentes", find_precedents, MatchArgs())
            closure = case["cierre_vial_conocido"]
            alternative = "B"
            result = await consult("evaluar_alternativa", evaluate_alternative, AlternativeArgs(
                alternativa_id=alternative, costo_acopio_uf=closure["costos_acopio_uf"][0],
                semanas_cierre=closure["semanas_cierre"],
            ))
            if generation != self.generation:
                return
            version = case["linea_base"]["version"]
            financials = result["costos_y_plazos"]
            self.archive(project, "diagnosis", version, "Diagnóstico técnico coordinado",
                         {"status": "ok", "source": "deterministic", "tools": steps}, [
                ("Expediente", f"{version} · Alternativa {alternative} · Cierre de {closure['tramo']}"),
                ("Match", f"{match['total_comparables']} antecedentes comparables. "
                          + ", ".join(row["obra"] for row in match["comparables"] if row["obra"])),
                ("Normativa", f"{result['normativa']['resumen']} · {case['normativa']['fuente']}"),
                ("Ingeniería", result["ingenieria"]["resumen"]),
                ("Costos y plazos", f"{number(financials['costo_total_uf'])} UF · "
                                    f"{financials['plazo_total_semanas']} semanas · "
                                    f"{number(financials['margen_venta_pct'], 2)} % de margen"),
            ])
        except Exception:
            status = "fallback"
            log.exception("Falló el diagnóstico técnico de %s", project["id"])
        finally:
            if generation == self.generation:
                self.record_activity({**base, "phase": "end", "status": status, "source": "deterministic",
                                      "provider": None, "model": None, "tools": steps,
                                      "latency_ms": round((time.monotonic() - start) * 1000)})

    async def review_text(self, project: dict, text: str, label: str, **refs) -> dict:
        key = sha256(json.dumps([project["id"], text.strip()], ensure_ascii=False).encode()).hexdigest()
        if key not in self.review_cache:
            run = await self.work({"project": project["id"], "label": label, **refs}, service.review_case, project, text)
            review = report_of(run)
            if review["fallback"]:
                return review  # sin modelo no se guarda: el próximo intento puede resolverlo
            self.review_cache[key] = review
        return self.review_cache[key]

    async def review_seed(self, generation: int, project_id: str, row: dict) -> None:
        project = self.by_id[project_id]
        try:
            review = await self.review_text(project, row["description"], f"revisó el caso {row['id']:03d}", case=row["id"])
        except Exception:
            log.exception("Falló la revisión del caso %s de %s", row["id"], project_id)
            review = {"report": None, "options": [], "fallback": True, "agent": None}
        if generation != self.generation:
            return
        row.update(pending=False, report=review["report"], options=review["options"], agent=review["agent"],
                   fallback=review["fallback"], closed=bool(review["report"]) and review["report"]["status"] == "ok")
        self.publish("case", {"project": project_id, "case": row})
        self.archive_review(project, "case", str(row["id"]), f"Revisión del caso {row['id']:03d}",
                            row["description"], review)

    def start_review(self, project: dict, text: str) -> dict:
        review_id = sha256(f"{project['id']}|{text}|{stamp()}".encode()).hexdigest()[:16]
        record = {"id": review_id, "project": project["id"], "description": text, "status": "running", "created": stamp()}
        self.reviews[review_id] = record
        generation = self.generation

        async def execute():
            try:
                result = await self.review_text(project, text, "revisó un caso nuevo", review=review_id)
            except Exception as error:
                log.exception("Falló la revisión pedida")
                result = {"report": None, "options": [], "fallback": True, "agent": {"errors": [str(error)]}}
            if generation != self.generation:
                return
            record.update(status="fallback" if result["fallback"] else "ok", **result)
            self.publish("review", record)
            self.archive_review(project, "review", review_id, "Revisión de una solicitud", text, result)

        self.ensure_started()
        self.spawn(execute())
        return record

    # ------------------------------------------------------------------ bandeja de avisos
    def pending_inbox(self, project_id: str | None = None, optional: bool = False) -> list[dict]:
        return [item for item in self.inbox if item["id"] not in self.released
                and bool(item.get("opcional")) == optional and (project_id is None or item["proyecto"] == project_id)]

    def release(self, item: dict) -> None:
        self.released.add(item["id"])
        self.processing.add(item["id"])
        self.publish("inbox", {"id": item["id"], "project": item["proyecto"], "origin": item["origen"],
                               "status": "leyendo"})
        self.spawn(self.classify(self.generation, item))

    def release_next(self, project_id: str | None = None) -> dict | None:
        waiting = self.pending_inbox(project_id)
        if not waiting:
            return None
        self.release(waiting[0])
        return waiting[0]

    def simulate(self, project_id: str) -> list[dict]:
        items = self.pending_inbox(project_id, optional=True) or self.pending_inbox(project_id)[:1]
        for item in items:
            self.release(item)
        return items

    def submit(self, project: dict, entry: dict) -> dict:
        """Un aviso que alguien pega en la plataforma: entra a la bandeja y el agente lo lee."""
        item = {**entry, "id": f"{project['id']}-pegado-{stamp()}", "proyecto": project["id"]}
        self.inbox.append(item)
        self.release(item)
        return item

    async def classify(self, generation: int, item: dict) -> None:
        project = self.by_id[item["proyecto"]]
        try:
            run = await self.work({"project": project["id"], "label": "leyó un aviso de " + item["origen"],
                                   "notice": item["id"]}, service.classify_notice, project, item)
            reading = run.output
            review = await self.review_text(project, reading["caso"], "propuso respuestas a un aviso", notice=item["id"])
        except Exception:
            log.exception("Falló la lectura del aviso %s", item["id"])
            return
        finally:
            if generation == self.generation:
                self.processing.discard(item["id"])
        if generation != self.generation:
            return
        origin = ({"type": "web", "url": item["url"]} if item.get("url") else
                  {"type": "email", "sender": item.get("remitente"), "subject": item.get("asunto")})
        notice = {
            "id": item["id"], "key": item["id"], "project": project["id"], "time": stamp(), "read": False,
            "source": item["origen"], "origin": origin, "raw": item["texto"],
            "title": reading["titulo"], "finding": reading["hallazgo"], "impact": reading["impacto"],
            "description": reading["caso"], "category": reading["categoria"], "priority": reading["prioridad"],
            "weeks": reading["semanas"], "comparisons": reading.get("comparaciones", []),
            "options": [[option["title"], option["detail"], option["draft"]] for option in review["options"]],
            "review": review["report"], "agent": trace_of(run), "review_agent": review["agent"],
        }
        self.notices.insert(0, notice)
        self.publish("notice", notice)
        self.archive(project, "notice", notice["id"], notice["title"], notice["agent"], [
            ("Fuente", notice["source"]),
            ("Aviso recibido", notice["raw"]),
            ("Hallazgo", notice["finding"]),
            ("Impacto", notice["impact"]),
            ("Prioridad", notice["priority"]),
            *((option[0], "\n".join(option[1:])) for option in notice["options"]),
        ])

    async def feed(self, generation: int) -> None:
        while generation == self.generation:
            seconds = feed_seconds()
            self.next_release_at = stamp() + seconds * 1000
            await asyncio.sleep(seconds)
            if generation != self.generation:
                return
            if self.release_next() is None:
                self.next_release_at = None
                return


TASKS: set[asyncio.Task] = set()
workspace = Workspace()
