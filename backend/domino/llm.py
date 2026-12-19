"""Chat completions for demo explanations, with credentials kept server-side."""

import json
import os
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

PROVIDERS = {
    "mistral": ("https://api.mistral.ai/v1/chat/completions", "mistral-small-latest"),
    "openrouter": (
        "https://openrouter.ai/api/v1/chat/completions",
        "mistralai/mistral-small-3.2-24b-instruct",
    ),
}


class ProviderError(Exception):
    pass


def replay_enabled() -> bool:
    return os.getenv("DEMO_REPLAY", "1") != "0"


def explain(findings: list[dict]) -> dict:
    provider = os.getenv("LLM_PROVIDER", "openrouter").strip().lower()
    if provider not in PROVIDERS:
        raise ProviderError("LLM_PROVIDER debe ser mistral u openrouter.")

    endpoint, default_model = PROVIDERS[provider]
    key = os.getenv(f"{provider.upper()}_API_KEY", "").strip()
    if not key:
        raise ProviderError(f"Falta configurar {provider.upper()}_API_KEY.")
    model = os.getenv(f"{provider.upper()}_MODEL", "").strip() or default_model
    payload = {
        "model": model,
        "messages": [
            {
                "role": "system",
                "content": (
                    "Resume en español los hallazgos de una demo de construcción. "
                    "Identifica los supuestos y los antecedentes pendientes. "
                    "Usa solo los datos entregados y no emitas una conclusión de cumplimiento."
                ),
            },
            {"role": "user", "content": json.dumps(findings, ensure_ascii=False)},
        ],
        "max_tokens": 220,
    }
    request = Request(
        endpoint,
        data=json.dumps(payload).encode(),
        headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urlopen(request, timeout=12) as response:
            result = json.load(response)
        content = result["choices"][0]["message"]["content"]
        if isinstance(content, list):
            content = " ".join(item["text"] for item in content if item.get("type") == "text")
        if not isinstance(content, str) or not content.strip():
            raise ValueError("Respuesta sin texto")
        usage = result.get("usage") or {}
        return {
            "summary": content.strip(),
            "model": result.get("model") or model,
            "tokens_in": usage.get("prompt_tokens"),
            "tokens_out": usage.get("completion_tokens"),
        }
    except HTTPError as error:
        raise ProviderError(f"{provider} respondió con HTTP {error.code}.") from None
    except (URLError, OSError, KeyError, IndexError, AttributeError, TypeError, ValueError):
        raise ProviderError(f"No se obtuvo una respuesta válida de {provider}.") from None
