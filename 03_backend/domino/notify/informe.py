"""Informe consolidado del proyecto: un solo resultado para la app, el correo y el PDF adjunto.

La app arma el informe cuando termina la evaluación del expediente y ya concilió los casos (abiertos, cerrados y
manuales). Aquí no se vuelve a ejecutar ningún agente ni se llama a un modelo de lenguaje: se valida la estructura,
se deriva el estado general con las mismas reglas que usa la app (`04_frontend/src/informe.js`) y se redactan el
asunto, el cuerpo y el PDF a partir de esos mismos datos. Un informe sin evaluación completa nunca concluye que el
proyecto esté bien.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from hashlib import sha256
from html import escape
from io import BytesIO
import json
import re
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

from .feedback import footer, wrap

INCOMPLETA = "Evaluación incompleta"
CRITICO = "Riesgo crítico detectado"
NORMATIVO = "Incumplimiento normativo"
CORRECCIONES = "Requiere correcciones"
INSUFICIENTE = "Información insuficiente"
HUMANA = "Pendiente de revisión humana"
VALIDO = "Válido para los controles verificados"
ESTADOS = (INCOMPLETA, CRITICO, NORMATIVO, CORRECCIONES, INSUFICIENTE, HUMANA, VALIDO)
EVENTOS = {"creacion": "Informe de creación", "drive": "Cambio en Google Drive", "correccion": "Corrección aprobada",
           "documentos": "Documentos actualizados", "reevaluacion": "Reevaluación del expediente"}

Short = Annotated[str, Field(max_length=200)]
Text = Annotated[str, Field(max_length=1200)]
Steps = Annotated[list[Text], Field(max_length=12)]


class Model(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="ignore")


class Evento(Model):
    tipo: Literal["creacion", "drive", "correccion", "documentos", "reevaluacion"]
    at: int = Field(ge=0)
    clave: Short | None = None
    archivos: Annotated[list[Short], Field(max_length=30)] = []


class Proyecto(Model):
    id: Short = Field(min_length=1)
    nombre: Annotated[str, Field(min_length=1, max_length=120)]
    comuna: Short | None = None
    version: int | None = Field(default=None, ge=0)


class Madurez(Model):
    porcentaje: int = Field(ge=0, le=100)
    controles_cumplidos: int = Field(ge=0)
    controles: int = Field(ge=0)


class Agente(Model):
    agente: Short
    ejecutado: bool
    motivo: Text = ""


class Evaluacion(Model):
    completa: bool
    error: Text | None = None
    at: int | None = Field(default=None, ge=0)
    huella: Annotated[str, Field(max_length=4000)] = ""
    estado_expediente: Short | None = None
    madurez: Madurez | None = None
    documentos: int = Field(default=0, ge=0, le=200)
    sin_lectura: Annotated[list[Short], Field(max_length=30)] = []
    agentes: Annotated[list[Agente], Field(max_length=12)] = []
    activados: Annotated[list[Short], Field(max_length=12)] | None = None  # agentes que activó el cambio
    verificacion_completa: bool = False


class Hallazgo(Model):
    clave: Short
    caso: int | None = Field(default=None, ge=1)
    tipo: Literal["normativa", "documental", "informacion"]
    agente: Short
    prioridad: Short
    titulo: Short
    documento: Short | None = None
    ubicacion: Short | None = None
    valor: Short | None = None
    esperado: Short | None = None
    fuente: Short | None = None
    explicacion: Text
    correccion: Steps = []


class Caso(Model):
    numero: int = Field(ge=1)
    titulo: Short
    tipo: Short | None = None
    agente: Short | None = None
    prioridad: Short | None = None
    automatico: bool = False
    estado: Short | None = None
    detalle: Text = ""
    resolucion: Text | None = None
    recomendaciones: Steps = []


class Casos(Model):
    abiertos: Annotated[list[Caso], Field(max_length=100)] = []
    cerrados: Annotated[list[Caso], Field(max_length=100)] = []


class Valor(Model):
    nombre: Short
    antes: Short | None = None
    despues: Short | None = None


class Archivo(Model):
    archivo: Short
    estado: Literal["nuevo", "modificado", "retirado"]
    revision_anterior: Short | None = None
    revision: Short | None = None
    valores: Annotated[list[Valor], Field(max_length=20)] = []


class Cambios(Model):
    archivos: Annotated[list[Archivo], Field(max_length=30)] = []
    resueltos: Annotated[list[int], Field(max_length=100)] = []
    nuevos: Annotated[list[int], Field(max_length=100)] = []
    reabiertos: Annotated[list[int], Field(max_length=100)] = []


class Auditado(Model):
    nombre: Short
    estado: Short
    url: Annotated[str, Field(max_length=400)] | None = None


class Informe(Model):
    evento: Evento
    proyecto: Proyecto
    evaluacion: Evaluacion
    hallazgos: Annotated[list[Hallazgo], Field(max_length=60)] = []
    casos: Casos = Casos()
    cambios: Cambios | None = None
    auditoria: Annotated[list[Auditado], Field(max_length=30)] = []
    estado: Short | None = None  # el que muestra la app; aquí se vuelve a derivar con las mismas reglas


def _critical(case: Caso) -> bool:
    return bool(case.prioridad) and case.prioridad.lower().startswith(("crít", "crit"))


def estado_general(report: Informe) -> str:
    """Mismas reglas que `estadoGeneral` en la app. La primera que se cumple decide."""
    if not report.evaluacion.completa:
        return INCOMPLETA
    kinds = {item.tipo for item in report.hallazgos}
    opened = report.casos.abiertos
    if any(_critical(case) for case in opened):
        return CRITICO
    if "normativa" in kinds:
        return NORMATIVO
    if "documental" in kinds or any(case.estado == "blocked" for case in opened):
        return CORRECCIONES
    if "informacion" in kinds or report.evaluacion.sin_lectura or any(case.estado == "missing" for case in opened):
        return INSUFICIENTE
    if opened:
        return HUMANA
    return VALIDO


def key(report: Informe) -> str:
    """Identidad del correo: proyecto, versión, evaluación (huella de los documentos) y tipo de evento."""
    parts = [report.proyecto.id, report.proyecto.version, report.evaluacion.huella, report.evento.tipo,
             report.evento.clave, report.evaluacion.completa]
    return sha256(json.dumps(parts, ensure_ascii=False).encode()).hexdigest()[:32]


def allowed_links(report: Informe, origin: str) -> list[str | None]:
    """Solo se enlazan casos privados de auditoría de esta misma app; cualquier otra URL se descarta."""
    pattern = re.compile(re.escape(origin.rstrip("/")) + r"/#/auditorias/[0-9a-f-]{36}/\d{1,2}/[A-Za-z0-9_-]{43}")
    return [item.url if item.url and pattern.fullmatch(item.url) else None for item in report.auditoria]


# ---------- Redacción ----------

def when(ms: int | None) -> str:
    if ms is None:
        return "sin fecha"
    moment = datetime.fromtimestamp(ms / 1000, timezone.utc)
    try:
        from zoneinfo import ZoneInfo
        local = moment.astimezone(ZoneInfo("America/Santiago"))
    except Exception:  # noqa: BLE001 - sin base de zonas horarias: hora de Chile continental en verano
        local = moment.astimezone(timezone(timedelta(hours=-3)))
    return local.strftime("%d-%m-%Y %H:%M") + " (hora de Chile)"


def listing(items: list[str]) -> str:
    items = [item for item in items if item]
    return items[0] if len(items) == 1 else ", ".join(items[:-1]) + " y " + items[-1] if items else "ninguno"


def number(value: int) -> str:
    return f"Caso {value:03d}"


def counted(count: int, one: str, many: str) -> str:
    return f"{count} {one if count == 1 else many}"


def sections(report: Informe):
    groups = (("normativa", "Incumplimientos normativos"), ("documental", "Discrepancias documentales"),
              ("informacion", "Información pendiente de verificar"))
    for kind, title in groups:
        yield title, [item for item in report.hallazgos if item.tipo == kind]


def finding_line(item: Hallazgo) -> str:
    head = (number(item.caso) + " · " if item.caso else "") + item.titulo
    values = " · ".join(part for part in (
        f"valor encontrado {item.valor}" if item.valor else None,
        f"esperado {item.esperado}" if item.esperado else None) if part)
    where = " · ".join(part for part in (item.documento, item.ubicacion) if part)
    return f"{head}. {item.explicacion}" + (f" ({values})" if values else "") + (f" [{where}]" if where else "")


def recommendations(report: Informe) -> list[str]:
    seen, out = set(), []
    for item in [*report.hallazgos]:
        for step in item.correccion[:2]:
            if step not in seen:
                seen.add(step)
                out.append(step)
    for case in report.casos.abiertos:
        for step in case.recomendaciones[:2]:
            if step not in seen:
                seen.add(step)
                out.append(step)
    return out[:10]


def headline(report: Informe, status: str) -> str:
    name = f"«{report.proyecto.nombre}»" + (f" ({report.proyecto.comuna})" if report.proyecto.comuna else "")
    if status == INCOMPLETA:
        trigger = {"creacion": "al crear el proyecto", "drive": "después de un cambio en Google Drive",
                   "correccion": "después de aplicar una corrección aprobada"}.get(report.evento.tipo, "")
        return (f"No terminó la evaluación del expediente de {name}{' ' + trigger if trigger else ''}. Este informe no "
                "confirma el estado del proyecto: solo muestra los casos que ya estaban registrados.")
    if report.evento.tipo == "creacion":
        lead = f"Terminó la evaluación de {name} al crear el proyecto."
    elif report.evento.tipo == "drive":
        lead = f"GroundZero detectó un cambio en Google Drive en {name} y terminó de reevaluar el expediente."
    elif report.evento.tipo == "correccion":
        lead = f"Se aplicó la corrección aprobada en {name} y se verificó el expediente con el documento corregido."
    else:
        lead = f"Terminó la reevaluación del expediente de {name}."
    return lead


def summary_rows(report: Informe, status: str) -> list[tuple[str, str]]:
    ev = report.evaluacion
    agents = [a.agente for a in ev.agentes if a.ejecutado]
    rows = [("Estado general", status),
            ("Versión evaluada", f"V{report.proyecto.version}" if report.proyecto.version is not None else "Sin versión"),
            ("Fecha de evaluación", when(ev.at or report.evento.at))]
    if ev.madurez:
        rows.append(("Nivel de madurez", f"{ev.madurez.porcentaje} % ({ev.madurez.controles_cumplidos} de "
                                         f"{ev.madurez.controles} controles cumplidos)"))
    # Sin evaluación completa no hay cifras de esta versión: se dice «sin evaluar», nunca 0.
    count = (lambda n: str(n)) if ev.completa else (lambda n: "sin evaluar")  # noqa: E731
    rows += [("Documentos revisados", str(ev.documentos) if ev.completa else "sin evaluar"),
             ("Agentes ejecutados", listing(agents) if ev.completa else "evaluación interrumpida"),
             ("Incumplimientos normativos", count(sum(h.tipo == "normativa" for h in report.hallazgos))),
             ("Discrepancias documentales", count(sum(h.tipo == "documental" for h in report.hallazgos))),
             ("Información pendiente de verificar", count(sum(h.tipo == "informacion" for h in report.hallazgos)
                                                          + len(ev.sin_lectura))),
             ("Casos abiertos", str(len(report.casos.abiertos))),
             ("Casos cerrados", str(len(report.casos.cerrados)))]
    return rows


def change_lines(report: Informe) -> list[str]:
    """Qué cambió, qué se resolvió y qué sigue pendiente. «Sin problemas nuevos» no es lo mismo que «sin pendientes»."""
    changes = report.cambios or Cambios()
    lines = []
    for item in changes.archivos:
        same = item.revision_anterior == item.revision
        revision = ((f"misma revisión {item.revision}" if item.revision else "sin revisión") if same else
                    f"{item.revision_anterior or 'sin revisión'} → {item.revision or 'sin revisión'}"
                    ) if item.estado == "modificado" else item.revision or ""
        values = "; ".join(f"{v.nombre}: {v.antes or '—'} → {v.despues or '—'}" for v in item.valores)
        lines.append(f"{item.archivo} ({item.estado}{', ' + revision if revision else ''}). "
                     + (f"Valores que cambiaron: {values}." if values else "No cambió ningún dato que usen los agentes."))
    if not changes.archivos and report.evento.archivos:
        lines.append("Archivos del cambio: " + listing(report.evento.archivos) + ".")
    return lines


def activated(report: Informe) -> str:
    ev = report.evaluacion
    if not ev.completa:
        return "Los agentes no terminaron de evaluar el cambio."
    agents = ev.activados if ev.activados is not None else [a.agente for a in ev.agentes if a.ejecutado]
    text = ("Agentes que se activaron con el cambio: " + listing(agents) + "." if agents else
            "No se activó ningún agente: ningún dato vigente cambió.")
    if ev.verificacion_completa:
        text += " Después se verificó el expediente completo con todos los agentes."
    return text


def status_lines(report: Informe, status: str) -> list[str]:
    changes = report.cambios or Cambios()
    opened = [c.numero for c in report.casos.abiertos]
    lines = []
    if status == INCOMPLETA:
        lines.append("No se pudo determinar qué casos se resolvieron ni si aparecieron problemas nuevos.")
        if opened:
            lines.append("Siguen registrados como abiertos: " + listing([number(n) for n in opened]) + ".")
        lines.append("No se puede afirmar que no existan problemas pendientes: la evaluación no terminó.")
        return lines
    if report.evento.tipo != "creacion":
        lines.append("Casos resueltos con este cambio: " + listing([number(n) for n in changes.resueltos]) + "."
                     if changes.resueltos else "Ningún caso se resolvió con este cambio.")
        new = [*changes.nuevos, *changes.reabiertos]
        lines.append("Casos nuevos o reabiertos: " + listing([number(n) for n in new]) + "."
                     if new else "No se detectaron problemas nuevos con este cambio.")
        still = [n for n in opened if n not in new]
        if still:
            lines.append("Siguen abiertos de antes: " + listing([number(n) for n in still]) + ".")
    if opened:
        lines.append(("Queda " if len(opened) == 1 else "Quedan ") + counted(len(opened), "caso abierto", "casos abiertos")
                     + " en el proyecto.")
    elif status == VALIDO:
        lines.append("No existen problemas pendientes en los controles verificados.")
    return lines


def body_text(report: Informe, status: str, link: str | None) -> str:
    lines = ["Hola:", "", wrap(headline(report, status), ""), ""]
    lines += [f"{label}: {value}" for label, value in summary_rows(report, status)]
    lines.append("")
    if report.evaluacion.error:
        lines += ["Por qué está incompleta", wrap(report.evaluacion.error), ""]
    if report.evento.tipo != "creacion":
        changed = change_lines(report)
        if changed:
            lines += ["Qué cambió", *(wrap(line, "  - ", "    ") for line in changed), wrap(activated(report), "  "), ""]
    lines += ["Resultado", *(wrap(line, "  - ", "    ") for line in status_lines(report, status)), ""]
    for title, items in sections(report):
        if items:
            lines += [title, *(wrap(finding_line(item), "  - ", "    ") for item in items), ""]
    if report.evaluacion.sin_lectura:
        lines += [wrap("Sin lectura automática: " + listing(report.evaluacion.sin_lectura) + ".", "  - ", "    "), ""]
    manual = [c for c in report.casos.abiertos if not c.automatico]
    if manual:
        lines += ["Otros casos abiertos", *(wrap(f"{number(c.numero)} · {c.titulo}", "  - ", "    ") for c in manual), ""]
    steps = recommendations(report)
    if steps:
        lines += ["Qué debe hacer el coordinador", *(wrap(step, "  - ", "    ") for step in steps), ""]
    elif status == VALIDO:
        lines += ["Qué debe hacer el coordinador", wrap("Nada pendiente en los controles verificados. Mantén el "
                                                        "expediente actualizado en Google Drive.", "  - ", "    "), ""]
    if link:
        lines += [f"Abrir el proyecto: {link}", ""]
    lines.append(wrap("Adjuntamos el informe PDF con el detalle de cada hallazgo: caso, agente, documento, ubicación, "
                      "valor encontrado, valor esperado, fuente y corrección sugerida.", ""))
    lines += ["", footer("la evaluación del expediente y los casos del proyecto")]
    return "\n".join(lines) + "\n"


def subject_text(report: Informe, status: str) -> str:
    return f"GroundZero · {report.proyecto.nombre} · {EVENTOS[report.evento.tipo]} · {status}"


def pdf(report: Informe, status: str, link: str | None, audit_links: list[str | None]) -> tuple[str, bytes]:
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.lib.units import mm
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    styles = getSampleStyleSheet()
    styles["Title"].textColor = colors.HexColor("#162748")
    styles["Heading2"].textColor = colors.HexColor("#2548a0")
    body, small = styles["BodyText"], styles["BodyText"].clone("small", fontSize=8.5, leading=10.5)
    p = lambda text, style=body: Paragraph(escape(str(text)), style)  # noqa: E731

    def grid(rows, widths=(52 * mm, 118 * mm)):
        table = Table([[p(label, small), p(value, small)] for label, value in rows], colWidths=widths)
        table.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#c9d3e6")),
                                   ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#eef2fa")),
                                   ("VALIGN", (0, 0), (-1, -1), "TOP")]))
        return table

    story = [Paragraph(escape(f"Informe consolidado · {report.proyecto.nombre}"), styles["Title"]),
             p(headline(report, status)), Spacer(1, 6), grid(summary_rows(report, status)), Spacer(1, 6)]
    if report.evaluacion.error:
        story += [Paragraph("Evaluación incompleta", styles["Heading2"]), p(report.evaluacion.error)]
    if report.evento.tipo != "creacion":
        story.append(Paragraph("Cambios y estado de los casos", styles["Heading2"]))
        story += [p("• " + line) for line in [*change_lines(report), activated(report), *status_lines(report, status)]]
    else:
        story += [p("• " + line) for line in status_lines(report, status)]
    for title, items in sections(report):
        if not report.evaluacion.completa:
            story += [Paragraph(f"{title} (sin evaluar)", styles["Heading2"]), p("Esta versión no se pudo evaluar.")]
            continue
        story.append(Paragraph(f"{title} ({len(items)})", styles["Heading2"]))
        if not items:
            story.append(p("Ninguno en esta evaluación."))
        for item in items:
            story += [grid([("Caso", number(item.caso) if item.caso else "Sin caso asociado"),
                            ("Hallazgo", item.titulo), ("Agente responsable", item.agente),
                            ("Prioridad", item.prioridad), ("Documento afectado", item.documento or "—"),
                            ("Página o ubicación", item.ubicacion or "—"), ("Valor encontrado", item.valor or "—"),
                            ("Valor esperado", item.esperado or "—"), ("Fuente", item.fuente or "—"),
                            ("Explicación del problema", item.explicacion),
                            ("Corrección sugerida", " ".join(item.correccion) or "—")]), Spacer(1, 5)]
    if report.evaluacion.sin_lectura:
        story += [p("Sin lectura automática: " + listing(report.evaluacion.sin_lectura) + ".")]
    for title, cases in (("Casos abiertos", report.casos.abiertos), ("Casos cerrados", report.casos.cerrados)):
        story.append(Paragraph(f"{title} ({len(cases)})", styles["Heading2"]))
        if not cases:
            story.append(p("Ninguno."))
        for case in cases:
            detail = case.resolucion if case.resolucion else case.detalle
            meta = " · ".join(x for x in (case.tipo, case.agente and "Agente de " + case.agente, case.prioridad and
                                          "Prioridad " + case.prioridad) if x)
            story.append(p(f"{number(case.numero)} · {case.titulo}" + (f" ({meta})" if meta else "") +
                           (f". {detail}" if detail else ""), small))
    steps = recommendations(report)
    story.append(Paragraph("Recomendaciones", styles["Heading2"]))
    story += [p("• " + step, small) for step in steps] or [p("Sin acciones pendientes en los controles verificados.")]
    agents = report.evaluacion.agentes
    if agents:
        story.append(Paragraph("Agentes", styles["Heading2"]))
        story += [p(f"{a.agente}: {'ejecutado' if a.ejecutado else 'sin cambios'}. {a.motivo}", small) for a in agents]
    audited = [(item, url) for item, url in zip(report.auditoria, audit_links)]
    if audited:
        story.append(Paragraph("Auditoría de archivos (complementaria)", styles["Heading2"]))
        for item, url in audited:
            story.append(p(f"{item.nombre}: {item.estado}", small))
            if url:
                story.append(Paragraph(f'<link href="{escape(url, quote=True)}" color="#2548A0">Abrir caso de '
                                       f'auditoría de {escape(item.nombre)}</link>', small))
    if link:
        story += [Spacer(1, 6), Paragraph(f'<link href="{escape(link, quote=True)}" color="#2548A0">Abrir el proyecto en '
                                          'GroundZero</link>', body)]
    story += [Spacer(1, 8), p("Controles automáticos sobre los documentos cargados. No equivale a una aprobación "
                              "municipal ni reemplaza la revisión de las especialidades.", small)]
    content = BytesIO()
    SimpleDocTemplate(content, pagesize=A4, title=f"Informe consolidado · {report.proyecto.nombre}",
                      author="GroundZero", leftMargin=20 * mm, rightMargin=20 * mm).build(story)
    return "informe-consolidado.pdf", content.getvalue()


def render(report: Informe, origin: str) -> dict:
    """Asunto, cuerpo y PDF a partir del mismo informe. El estado general se deriva aquí, no se copia."""
    status = estado_general(report)
    link = origin.rstrip("/") + "/#/proyectos" if origin else None
    audit_links = allowed_links(report, origin) if origin else [None] * len(report.auditoria)
    return {"estado": status, "asunto": subject_text(report, status), "cuerpo": body_text(report, status, link),
            "adjunto": pdf(report, status, link, audit_links), "clave": key(report)}
