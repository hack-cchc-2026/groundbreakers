"""Revisión inicial del expediente confirmado. Cada caso requiere evidencia de la obra."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class DocumentSource(BaseModel):
    archivo: str = Field(min_length=1, max_length=255)
    ubicacion: str = Field(min_length=1, max_length=300)


class EvidenceText(BaseModel):
    valor: str = Field(min_length=1, max_length=600)
    fuente: DocumentSource


class EvidenceMeasure(BaseModel):
    valor: float = Field(ge=0, le=1_000_000_000)
    fuente: DocumentSource


class ProjectReview(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    nombre: str = Field(min_length=1, max_length=55)
    ubicacion: str = Field(min_length=1, max_length=58)
    modelo: Literal["obra", "clinica", "casas", "puente", "bodega", "torres"]
    solicitud: str = Field(default="", max_length=400)
    alcance_documentado: EvidenceText | None = None
    aviso: EvidenceText | None = None
    revision_solicitada: EvidenceText | None = None
    tipologia: DocumentSource | None = None
    superficie_base: EvidenceMeasure | None = None
    meta_superficie: EvidenceMeasure | None = None
    plazo_maximo: EvidenceMeasure | None = None


# Criterios de diseño y una segunda estrategia según la tipología validada en la ficha.
REVISION = {
    "obra": ("Cruzar arquitectura y estructura con las redes y las circulaciones afectadas.",
             "Redistribuir primero dentro de la envolvente", "Comprobar qué parte del programa cabe en la superficie existente y qué recintos necesitan obra adicional."),
    "clinica": ("Comprobar flujos de pacientes y personal, climatización y continuidad de los recintos que deban seguir operando.",
                "Coordinar por unidades asistenciales", "Separar los recintos que pueden intervenirse de forma independiente y revisar circulaciones y servicios comunes."),
    "casas": ("Validar el programa de cada vivienda, sus redes domiciliarias y las conexiones a las áreas comunes.",
              "Intervenir por grupos de viviendas", "Revisar si la solución se puede repetir por sector y verificar el acceso y las redes antes de pasar al siguiente grupo."),
    "puente": ("Revisar tablero, apoyos, accesos y compatibilidad de la secuencia con la operación vial.",
               "Estudiar una secuencia por tramos", "Contrastar las ventanas de montaje y la continuidad del tránsito con la intervención de cada tramo."),
    "bodega": ("Cruzar el almacenamiento con los andenes, los giros de camiones y las vías de evacuación.",
               "Sectorizar la operación de la bodega", "Revisar si es posible intervenir por sectores y mantener separados los flujos de carga y de obra."),
    "torres": ("Cruzar plantas de oficinas, núcleos, circulaciones e instalaciones comunes.",
               "Coordinar por plantas y núcleos", "Evaluar intervenciones por niveles y reservar una revisión aparte para los servicios que comparten las plantas."),
}


def initial_review(project: ProjectReview) -> dict:
    form = {"archivo": "Ficha confirmada", "ubicacion": f"{project.nombre} · {project.ubicacion}"}
    scope = project.alcance_documentado
    if project.solicitud:
        scope = EvidenceText(valor=project.solicitud, fuente={**form, "ubicacion": "Solicitud del mandante"})
    technical, strategy, strategy_detail = REVISION[project.modelo]
    source = scope.fuente.model_dump() if scope else project.tipologia.model_dump() if project.tipologia else form
    review = project.revision_solicitada
    constraints = [{"label": label, "value": measure.valor, "unit": unit, "source": measure.fuente.model_dump()}
                   for label, unit, measure in (
                       ("Superficie de la ficha", "m²", project.superficie_base),
                       ("Aumento solicitado", "m²", project.meta_superficie),
                       ("Plazo máximo del cambio", "días", project.plazo_maximo),
                   ) if measure is not None]
    validation = review.valor if review else "Confirmar los antecedentes con las especialidades de la obra."
    strategy_checks = []
    if project.meta_superficie:
        strategy_checks.append("Comprobar si el esquema alcanza el aumento de superficie indicado en la solicitud.")
    if project.plazo_maximo:
        strategy_checks.append("Contrastar la secuencia con el plazo máximo documentado.")
    options = [
        {"title": "Desarrollar el alcance solicitado" if scope else "Coordinar el diseño del expediente",
         "detail": f"{scope.valor.rstrip('.')}. {technical}" if scope else technical,
         "technical": validation,
         "source": source},
        {"title": strategy,
         "detail": f"{strategy_detail} Contrastar con la solicitud: {scope.valor}" if scope else strategy_detail,
         "technical": " ".join([technical, *strategy_checks]), "source": source},
    ]
    cases = []
    if scope:
        cases.append({"description": scope.valor, "evidence": source, "topic": "Alcance",
                      "reason": "La solicitud está identificada en el expediente y requiere revisión técnica.",
                      "steps": [review.valor if review else technical], "options": options})
    if project.aviso:
        notice = project.aviso
        notice_source = notice.fuente.model_dump()
        action = review.valor if review else "Confirmar el aviso con la oficina técnica y registrar qué actividad del programa afecta."
        cases.append({"description": notice.valor, "evidence": notice_source, "topic": "Coordinación",
                      "reason": "El aviso figura en la solicitud de cambio del proyecto y su efecto queda por confirmar.",
                      "steps": [action], "options": [
                          {"title": "Resolver el aviso antes de liberar la partida", "detail": action,
                           "technical": technical, "source": notice_source},
                          {"title": "Mantener la partida en revisión", "detail": "Conservar lo ya coordinado y actualizar la secuencia de la partida afectada al confirmar los antecedentes.",
                           "technical": "Validar cuáles actividades del expediente pueden continuar.", "source": notice_source},
                      ]})
    return {"source": "deterministic", "options": options, "cases": cases, "constraints": constraints}
