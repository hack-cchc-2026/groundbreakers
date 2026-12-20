"""Short feedback messages and the attached audit report."""

from html import escape
from io import BytesIO

from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer


def pdf_report(title, summary, sections):
    content = BytesIO()
    styles = getSampleStyleSheet()
    styles["Title"].textColor = colors.HexColor("#162748")
    styles["Heading2"].textColor = colors.HexColor("#2548a0")
    story = [Paragraph(escape(title), styles["Title"]), Spacer(1, 8), Paragraph(escape(summary), styles["BodyText"])]
    for label, details, link in sections:
        story.append(Paragraph(escape(label), styles["Heading2"]))
        for detail in details:
            story.append(Paragraph(escape(str(detail)), styles["BodyText"]))
        if link:
            story.append(Paragraph(f'<link href="{escape(link, quote=True)}" color="#2548A0">Abrir caso en GroundZero</link>',
                                   styles["BodyText"]))
    SimpleDocTemplate(content, title=title, author="GroundZero").build(story)
    return ("reporte-auditoria.pdf", content.getvalue())


def document_mail(project, files, links):
    clean = sum(item["state"] == "clean" for item in files)
    manual = sum(item["state"] == "manual" for item in files)
    issues = len(files) - clean - manual
    summary = (f"Revisamos {len(files)} archivos de {project}. {clean} sin hallazgos en los controles aplicados, "
               f"{issues} con observaciones y {manual} pendientes de revisión manual.")
    sections = []
    for file, link in zip(files, links):
        details = [f"{item['donde']} — {item['texto']} {item['correccion']}".strip() for item in file["findings"]]
        details.extend(f"{change['where']} — Propuesta: {change['before']} → {change['after']}" for change in file["changes"])
        sections.append((file["name"], details or ["Sin hallazgos en los controles aplicados."], link))
    # Solo describe la auditoría de archivos: el estado del proyecto lo da el informe consolidado.
    verdict = "Auditoría de archivos con observaciones" if issues or manual else "Auditoría de archivos sin observaciones"
    body = summary + " No reemplaza el control del expediente.\n\nAdjuntamos el informe PDF."
    if any(links):
        body += " El informe enlaza a los casos que requieren revisión."
    return f"GroundZero · {project} · {verdict}", body, pdf_report(f"Auditoría de {project}", summary, sections)
