"""Control de cifras: toda cifra que escriba el modelo debe salir de los datos o de una herramienta."""

import re

TOKEN = re.compile(r"\d[\d.,]*\d|\d")
FREE = 10  # conteos chicos ("dos opciones", "4 alternativas") no se exigen


def candidates(token: str) -> set[float]:
    """Lecturas posibles de una cifra escrita en español o en inglés."""
    token = token.strip(".,")
    values = set()
    plain = token.replace(".", "").replace(",", ".")
    if re.fullmatch(r"\d{1,3}(\.\d{3})+(,\d+)?", token):
        values.add(float(plain))  # 17.850 o 17.850,5
    if re.fullmatch(r"\d{1,3}(,\d{3})+(\.\d+)?", token):
        values.add(float(token.replace(",", "")))  # 17,850.5
    if re.fullmatch(r"\d+([.,]\d+)?", token):
        values.add(float(token.replace(",", ".")))  # 15,24 o 15.24
    return values


def numbers_in_text(text: str) -> list[tuple[str, set[float]]]:
    return [(match.group(), candidates(match.group())) for match in TOKEN.finditer(text or "")]


def collect(value, into: set[float]) -> set[float]:
    if isinstance(value, bool):
        return into
    if isinstance(value, (int, float)):
        into.add(float(value))
    elif isinstance(value, str):
        for _, options in numbers_in_text(value):
            into.update(options)
    elif isinstance(value, dict):
        for item in value.values():
            collect(item, into)
    elif isinstance(value, (list, tuple)):
        for item in value:
            collect(item, into)
    return into


def ungrounded(texts: list[str], known: set[float]) -> list[str]:
    missing = []
    for text in texts:
        for token, options in numbers_in_text(text):
            if not options or any(abs(option) <= FREE for option in options):
                continue
            if not any(abs(option - value) < 1e-6 for option in options for value in known):
                missing.append(token)
    return sorted(set(missing))
