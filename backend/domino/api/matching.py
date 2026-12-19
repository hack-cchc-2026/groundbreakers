"""Match sobre fichas versionadas y antecedentes del caso de Providencia."""

from data.agente_match import similitud_conjuntos, similitud_proporcional


def score_attributes(sheet: dict, historical: dict, comuna: str) -> list[dict]:
    attributes = (
        ("typology", sheet["typology"], historical["tipologia"], 0.30),
        ("location.comuna", sheet["location"]["comuna"], historical.get("comuna", comuna), 0.10),
        ("superficie_total_m2", sheet.get("superficie_total_m2"), historical.get("superficie_m2"), 0.25),
        ("pisos", sheet.get("pisos"), historical.get("pisos"), 0.15),
        ("materialidad", sheet.get("materialidad"), historical.get("materialidad"), 0.10),
        ("estructura", sheet.get("estructura"), historical.get("estructura"), 0.05),
        ("especialidades", sheet.get("especialidades"), historical.get("especialidades"), 0.05),
    )
    breakdown = []
    for field, current, previous, weight in attributes:
        if current is None or previous is None or current == [] or previous == []:
            continue
        if field in {"superficie_total_m2", "pisos"}:
            similarity = similitud_proporcional(current, previous)
        elif field in {"materialidad", "especialidades"}:
            similarity = similitud_conjuntos({item.casefold() for item in current},
                                             {item.casefold() for item in previous})
            current, previous = ", ".join(current), ", ".join(previous)
        else:
            similarity = float(current.casefold() == previous.casefold())
        breakdown.append({"attribute": field, "current": current, "historical": previous,
                          "similarity": round(similarity, 6), "weight": weight})
    return breakdown


def match_sheet(version: dict, fixture: dict, dataset: dict) -> dict:
    sheet = version["sheet"]
    history = dataset["historicos"]
    demo_match = fixture["match_output"]
    records_by_id = {item["id"]: item for item in demo_match["sanitary_records"]}
    matches, excluded, records = [], [], []
    for index, historical in enumerate(history["proyectos"]):
        project_id = historical["id"]
        if historical["tipologia"].casefold() != sheet["typology"].casefold():
            excluded.append({"historical_project_id": project_id,
                             "reason": f"Tipología incompatible ({historical['tipologia']})."})
            continue

        breakdown = score_attributes(sheet, historical, history["comuna"])
        coverage = sum(row["weight"] for row in breakdown)
        score = sum(row["weight"] * row["similarity"] for row in breakdown) / coverage
        record = records_by_id.get(historical.get("ref_ajuste"))
        evidence = {
            "source_type": "historical_project", "ref": "datasets/demo/providencia.json",
            "locator": f"historicos.proyectos[{index}]", "data_origin": history["data_origin"],
        }
        if record is not None:
            records.append(record)

        matches.append({
            "historical_project_id": project_id,
            "name": historical.get("nombre", f"Edificio histórico {project_id}"),
            "score": round(score, 6),
            "breakdown": breakdown,
            "text_score": 0.0,
            "differences": [
                f"{row['attribute']}: {row['current']} frente a {row['historical']}."
                for row in breakdown if row["similarity"] < 1
            ],
            "recurring_risks": [record["hallazgo"]] if record else [],
            "preliminary_estimate": None,
            "confidence": round(coverage, 6),
            "explanation": ("Antecedente de la misma tipología con ajuste sanitario documentado."
                            if record else "Antecedente de la misma tipología con atributos comparables."),
            "evidence": [record["evidence"], evidence] if record else [evidence],
            "data_origin": history["data_origin"],
        })

    matches.sort(key=lambda item: (-item["score"], item["historical_project_id"]))
    findings = []
    history_summary = None
    summary = "Sin antecedentes históricos de la misma tipología."
    if matches:
        count = len(records)
        evidence = [record["evidence"] for record in records]
        history_summary = {
            "eligible_count": len(matches), "sanitary_adjustment_count": count,
            "mean_adjustment_uf": round(sum(record["costo_ajuste_uf"] for record in records) / count, 2) if count else None,
            "evidence": evidence,
        }
        summary = f"{len(matches)} antecedentes comparables de la misma tipología."
        if count:
            template = demo_match["findings"][0]
            detail = template["detail"]
            if count != demo_match["history_summary"]["sanitary_adjustment_count"]:
                detail = (f"Comparables con ajuste: {count}. "
                          "Solicitar el trazado vigente y la cota de conexión.")
            findings.append({**template, "id": f"{version['version_id']}-match-sanitario",
                             "detail": detail, "evidence": evidence, "data_origin": history["data_origin"]})

    return {"summary": summary, "matches": matches, "history_summary": history_summary,
            "sanitary_records": records, "excluded": excluded, "findings": findings}
