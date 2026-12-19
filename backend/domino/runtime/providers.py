"""Chat completions con herramientas para Mistral y OpenRouter.

Los dos proveedores usan el formato de la API de chat de OpenAI: `tools`, `tool_calls`
en el mensaje del asistente y respuestas `role: tool` con el `tool_call_id`. Las claves
se leen del entorno del backend y nunca salen en trazas ni errores.
"""

from dataclasses import dataclass
import json
import os
import random
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

ENDPOINTS = {
    "mistral": "https://api.mistral.ai/v1/chat/completions",
    "openrouter": "https://openrouter.ai/api/v1/chat/completions",
}
KEY_VARS = {"mistral": "MISTRAL_API_KEY", "openrouter": "OPENROUTER_API_KEY"}
USER_AGENT = "groundzero-agent/0.1"
RETRYABLE = {408, 409, 425, 429, 500, 502, 503, 504}


class ProviderError(Exception):
    def __init__(self, message: str, *, status: int | None = None, retryable: bool = False):
        super().__init__(message)
        self.status = status
        self.retryable = retryable
        self.retry_after: float | None = None


@dataclass(frozen=True)
class ModelConfig:
    """Un modelo concreto y cómo llamarlo."""

    provider: str
    model: str
    fallbacks: tuple[str, ...] = ()
    max_tokens: int = 1200
    temperature: float | None = None
    timeout: float = 30.0

    @property
    def label(self) -> str:
        return f"{self.provider}:{self.model}"

    def configured(self) -> bool:
        return bool(api_key(self.provider))


@dataclass
class Completion:
    message: dict
    model: str
    finish_reason: str | None
    tokens_in: int | None
    tokens_out: int | None
    latency_ms: int
    provider: str | None = None


def api_key(provider: str) -> str:
    return os.getenv(KEY_VARS[provider], "").strip()


def tool_choice(provider: str) -> str:
    """Mistral fuerza herramientas con "any". En OpenRouter se usa "auto": algunos modelos
    (por ejemplo Claude Sonnet 5.5) rechazan forzar herramientas, y el bucle del agente
    pide de nuevo la respuesta estructurada si el modelo contesta en texto."""
    return "any" if provider == "mistral" else "auto"


def build_body(config: ModelConfig, messages: list[dict], tools: list[dict]) -> dict:
    body = {
        "model": config.model,
        "messages": messages,
        "tools": tools,
        "tool_choice": tool_choice(config.provider),
        "max_tokens": config.max_tokens,
    }
    if config.temperature is not None:
        body["temperature"] = config.temperature
    if config.provider == "openrouter":
        # Solo proveedores que acepten herramientas; respaldo automático entre modelos.
        body["provider"] = {"require_parameters": True}
        if config.fallbacks:
            body["models"] = list(config.fallbacks)
    return body


def headers(config: ModelConfig) -> dict:
    key = api_key(config.provider)
    if not key:
        raise ProviderError(f"Falta configurar {KEY_VARS[config.provider]}.")
    result = {
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
        "User-Agent": USER_AGENT,
    }
    if config.provider == "openrouter":
        result["X-Title"] = "GroundZero"
    return result


def complete(config: ModelConfig, messages: list[dict], tools: list[dict], *, retries: int = 2) -> Completion:
    """Una llamada al modelo con reintentos ante límites de tasa y fallas transitorias."""
    body = json.dumps(build_body(config, messages, tools), ensure_ascii=False).encode()
    request_headers = headers(config)
    for attempt in range(retries + 1):
        start = time.monotonic()
        try:
            return parse(config, send(config, body, request_headers), start)
        except ProviderError as error:
            if not error.retryable or attempt == retries:
                raise
            time.sleep(backoff(attempt, error.retry_after))
    raise ProviderError("Sin respuesta del proveedor.")  # pragma: no cover


def send(config: ModelConfig, body: bytes, request_headers: dict) -> dict:
    request = Request(ENDPOINTS[config.provider], data=body, headers=request_headers, method="POST")
    try:
        with urlopen(request, timeout=config.timeout) as response:
            return json.load(response)
    except HTTPError as error:
        detail = provider_message(error)
        failure = ProviderError(
            f"{config.provider} respondió HTTP {error.code}{': ' + detail if detail else ''}.",
            status=error.code, retryable=error.code in RETRYABLE,
        )
        failure.retry_after = retry_after(error)
        raise failure from None
    except (URLError, TimeoutError, OSError) as error:
        raise ProviderError(f"No se pudo conectar con {config.provider}: {error}.", retryable=True) from None
    except ValueError:
        raise ProviderError(f"{config.provider} devolvió una respuesta que no es JSON.", retryable=True) from None


def provider_message(error: HTTPError) -> str:
    try:
        payload = json.loads(error.read() or b"{}")
    except (ValueError, OSError):
        return ""
    detail = payload.get("error", payload.get("message", ""))
    if isinstance(detail, dict):
        detail = detail.get("message", "")
    return str(detail)[:200]


def retry_after(error: HTTPError) -> float | None:
    value = (error.headers or {}).get("Retry-After") if error.headers else None
    try:
        return float(value) if value else None
    except ValueError:
        return None


def backoff(attempt: int, hinted: float | None) -> float:
    if hinted is not None:
        return min(hinted, 8.0)
    return min(0.5 * 2 ** attempt + random.uniform(0, 0.25), 8.0)


def parse(config: ModelConfig, result: dict, start: float) -> Completion:
    if "error" in result:
        detail = result["error"]
        message = detail.get("message", "") if isinstance(detail, dict) else str(detail)
        code = detail.get("code") if isinstance(detail, dict) else None
        raise ProviderError(f"{config.provider} informó un error: {message[:200]}.",
                            status=code if isinstance(code, int) else None,
                            retryable=code in RETRYABLE)
    try:
        choice = result["choices"][0]
        message = choice["message"]
    except (KeyError, IndexError, TypeError):
        raise ProviderError(f"{config.provider} devolvió una respuesta sin mensaje.", retryable=True) from None
    usage = result.get("usage") or {}
    return Completion(
        message=clean_message(message),
        model=result.get("model") or config.model,
        finish_reason=choice.get("finish_reason"),
        tokens_in=usage.get("prompt_tokens"),
        tokens_out=usage.get("completion_tokens"),
        latency_ms=round((time.monotonic() - start) * 1000),
        provider=config.provider,
    )


def clean_message(message: dict) -> dict:
    """Conserva el mensaje del asistente tal como llegó (incluido el razonamiento que algunos
    modelos exigen de vuelta entre llamadas a herramientas), sin campos vacíos."""
    cleaned = {key: value for key, value in message.items() if value not in (None, [], "")}
    cleaned["role"] = "assistant"
    cleaned.setdefault("content", "")
    return cleaned


def text_of(message: dict) -> str:
    content = message.get("content") or ""
    if isinstance(content, list):
        return " ".join(part.get("text", "") for part in content if isinstance(part, dict))
    return str(content)
