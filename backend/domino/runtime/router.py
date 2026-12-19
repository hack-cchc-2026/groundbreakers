"""Ruteo por complejidad: Mistral para tareas simples, OpenRouter para las complejas.

Cada tarea del agente declara su nivel. El router entrega los modelos en orden de
preferencia; si el primero no está configurado o falla, el agente pasa al siguiente y
la traza lo registra como respaldo.
"""

import os

from .providers import ModelConfig

SIMPLE = "simple"
COMPLEX = "complex"
TIERS = (SIMPLE, COMPLEX)

DEFAULTS = {
    "MISTRAL_MODEL": "mistral-small-latest",
    "MISTRAL_COMPLEX_MODEL": "mistral-large-latest",
    "OPENROUTER_MODEL": "anthropic/claude-sonnet-5.5",
    "OPENROUTER_FALLBACKS": "openai/gpt-6.2-sol,google/gemini-4-neon",
    "OPENROUTER_SIMPLE_MODEL": "mistralai/mistral-small-2603",
}


def setting(name: str) -> str:
    return os.getenv(name, "").strip() or DEFAULTS[name]


def fallbacks() -> tuple[str, ...]:
    return tuple(item.strip() for item in setting("OPENROUTER_FALLBACKS").split(",") if item.strip())


def candidates(tier: str) -> list[ModelConfig]:
    """Modelos en orden de preferencia para un nivel."""
    if tier == SIMPLE:
        return [
            ModelConfig("mistral", setting("MISTRAL_MODEL"), max_tokens=900, temperature=0.1, timeout=30),
            ModelConfig("openrouter", setting("OPENROUTER_SIMPLE_MODEL"), max_tokens=900, temperature=0.1, timeout=30),
        ]
    if tier == COMPLEX:
        return [
            ModelConfig("openrouter", setting("OPENROUTER_MODEL"), fallbacks=fallbacks(), max_tokens=6000, timeout=120),
            ModelConfig("mistral", setting("MISTRAL_COMPLEX_MODEL"), max_tokens=4000, temperature=0.2, timeout=90),
        ]
    raise ValueError(f"Nivel desconocido: {tier}")


def describe() -> dict:
    return {
        tier: [
            {"provider": item.provider, "model": item.model, "fallbacks": list(item.fallbacks),
             "configured": item.configured()}
            for item in candidates(tier)
        ]
        for tier in TIERS
    }
