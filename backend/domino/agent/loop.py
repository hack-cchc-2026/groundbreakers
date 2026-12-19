"""Bucle del agente: el modelo pide herramientas, el código las ejecuta y valida la respuesta.

Orden por intento: el modelo preferido del nivel; si falla o no está configurado, el
siguiente. Con `DEMO_REPLAY=1` se reproducen respuestas grabadas; si falta alguna, se
entrega el resultado determinista de la tarea y la traza lo marca como respaldo.
"""

from contextvars import ContextVar
from dataclasses import dataclass, field
import json
import logging
import time
from typing import Callable
from uuid import uuid4

from ..runtime import replay
from ..runtime.providers import Completion, ModelConfig, ProviderError, complete, text_of
from ..runtime.router import COMPLEX, candidates
from .tasks import FINAL, NUDGE, TASKS, Context, Task
from .tools import TOOLS, dumps

Caller = Callable[[ModelConfig, list[dict], list[dict]], Completion]
MAX_REPAIRS = 2

# Quién mira al agente trabajar (la plataforma en vivo). Cada observador recibe el inicio y el
# fin de cada corrida; CONTEXT dice para qué obra o caso corre (se copia a los hilos de trabajo).
OBSERVERS: list[Callable[[dict], None]] = []
CONTEXT: ContextVar[dict] = ContextVar("agent_context", default={})
RUN_ID: ContextVar[str] = ContextVar("agent_run_id", default="")
log = logging.getLogger("groundzero.agent")


def announce(event: dict) -> None:
    for observer in list(OBSERVERS):
        try:
            observer(event)
        except Exception:  # mirar no debe romper al agente
            log.exception("Falló un observador del agente")


def progress(kind: str, **detail) -> None:
    """Un paso de la corrida en curso (modelo, herramienta, verificación), para mostrar al agente trabajando."""
    run_id = RUN_ID.get()
    if run_id and OBSERVERS:
        announce({"phase": "step", "id": run_id, "kind": kind, **detail})


class AgentFailure(Exception):
    def __init__(self, message: str, steps: list[dict]):
        super().__init__(message)
        self.steps = steps


@dataclass
class Run:
    task: str
    tier: str
    status: str  # ok | fallback
    output: dict
    provider: str | None = None
    model: str | None = None
    source: str = "live"  # live | replay | deterministic
    steps: list[dict] = field(default_factory=list)
    tokens_in: int = 0
    tokens_out: int = 0
    latency_ms: int = 0
    errors: list[str] = field(default_factory=list)

    def trace(self) -> dict:
        return {
            "task": self.task, "tier": self.tier, "status": self.status, "source": self.source,
            "provider": self.provider, "model": self.model, "tokens_in": self.tokens_in,
            "tokens_out": self.tokens_out, "latency_ms": self.latency_ms, "steps": self.steps,
            "errors": self.errors,
        }


def run(task_name: str, inputs: dict, *, caller: Caller | None = None) -> Run:
    task = TASKS[task_name]
    run_id, context = str(uuid4()), dict(CONTEXT.get())
    announce({"phase": "start", "id": run_id, "task": task.name, "tier": task.tier, "context": context})
    token = RUN_ID.set(run_id)
    try:
        result = execute(task, inputs, caller)
    finally:
        RUN_ID.reset(token)
    announce({"phase": "end", "id": run_id, "context": context, **result.trace(),
              "tools": [step["name"] for step in result.steps if step["type"] == "tool"]})
    return result


def execute(task: Task, inputs: dict, caller: Caller | None) -> Run:
    errors: list[str] = []
    started = time.monotonic()
    for config in models_for(task):
        if caller is None and not replay.enabled() and not config.configured():
            errors.append(f"{config.label}: sin clave configurada.")
            continue
        try:
            result = attempt(task, inputs, config, caller)
        except (ProviderError, replay.ReplayMiss, AgentFailure) as error:
            errors.append(f"{config.label}: {error}")
            continue
        result.errors = errors
        result.latency_ms = round((time.monotonic() - started) * 1000)
        return result
    return Run(
        task=task.name, tier=task.tier, status="fallback", source="deterministic",
        output=task.fallback(inputs), errors=errors,
        latency_ms=round((time.monotonic() - started) * 1000),
    )


def models_for(task: Task) -> list[ModelConfig]:
    """Modelos del nivel de la tarea. Una tarea simple que ningún modelo chico resuelve
    escala al modelo fuerte antes de caer en el resultado determinista."""
    models = candidates(task.tier)
    if task.escalate and task.tier != COMPLEX:
        models.append(candidates(COMPLEX)[0])
    return models


def messages_for(task: Task, inputs: dict) -> list[dict]:
    return [
        {"role": "system", "content": task.system()},
        {"role": "user", "content": task.render(inputs)},
    ]


def attempt(task: Task, inputs: dict, config: ModelConfig, caller: Caller | None) -> Run:
    messages = messages_for(task, inputs)
    specs = task.specs()
    context = Context(inputs)
    run_record = Run(task=task.name, tier=task.tier, status="ok", output={}, provider=config.provider)
    run_record.steps.append({"step": -1, "type": "model", "model": config.label})
    repairs = 0
    for step in range(task.max_steps):
        progress("model", model=config.label, provider=config.provider, step=step)
        completion, source = call(task, config, messages, specs, caller)
        run_record.source = source
        run_record.provider = completion.provider or config.provider
        run_record.model = completion.model
        run_record.tokens_in += completion.tokens_in or 0
        run_record.tokens_out += completion.tokens_out or 0
        message = completion.message
        messages.append(message)
        calls = message.get("tool_calls") or []
        if not calls:
            run_record.steps.append({"step": step, "type": "text", "text": text_of(message)[:300]})
            messages.append({"role": "user", "content": NUDGE})
            continue
        final = None
        for tool_call in calls:
            name = tool_call.get("function", {}).get("name", "")
            raw = tool_call.get("function", {}).get("arguments") or "{}"
            if name == FINAL:
                progress("verify", step=step)
                output, problems = task.accept(raw, context)
                if output is None:
                    progress("repair", step=step, problems=len(problems))
                if output is not None and final is None:
                    final = output
                    content = {"ok": True}
                else:
                    content = {"ok": False, "corregir": problems}
                run_record.steps.append({"step": step, "type": "final", "ok": output is not None, "problems": problems})
            elif name in TOOLS and name in task.tools:
                progress("tool", name=name, step=step)
                content = TOOLS[name].execute(raw)
                context.add(name, raw, content)
                run_record.steps.append({"step": step, "type": "tool", "name": name, "arguments": safe_json(raw),
                                         "error": content.get("error")})
            else:
                content = {"error": f"Herramienta desconocida: {name}. Usa solo las herramientas entregadas."}
                run_record.steps.append({"step": step, "type": "tool", "name": name, "error": content["error"]})
            messages.append({
                "role": "tool", "name": name, "tool_call_id": tool_call.get("id", ""),
                "content": dumps(content),
            })
        if final is not None:
            run_record.output = final
            return run_record
        if any(item["type"] == "final" for item in run_record.steps if item["step"] == step):
            repairs += 1
            if repairs > MAX_REPAIRS:
                raise AgentFailure("la respuesta no pasó las verificaciones tras corregirla.", run_record.steps)
    raise AgentFailure(f"no entregó respuesta en {task.max_steps} pasos.", run_record.steps)


def call(task: Task, config: ModelConfig, messages: list[dict], specs: list[dict],
         caller: Caller | None) -> tuple[Completion, str]:
    if caller is not None:
        return caller(config, messages, specs), "live"
    digest = replay.key(task.name, config.label, messages, specs)
    if replay.enabled():
        return replay.load(task.name, digest), "replay"
    if replay.reusing() and replay.path_for(task.name, digest).exists():
        return replay.load(task.name, digest), "replay"
    completion = complete(config, messages, specs)
    if replay.recording():
        replay.save(task.name, digest, completion)
    return completion, "live"


def safe_json(raw) -> dict:
    try:
        value = json.loads(raw) if isinstance(raw, str) else raw
    except json.JSONDecodeError:
        return {"_raw": str(raw)[:200]}
    return value if isinstance(value, dict) else {"_raw": str(value)[:200]}
