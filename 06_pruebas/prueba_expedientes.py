"""Pruebas de integración con PDF sintéticos, sin Neon ni proveedores externos."""
import json
import os
from pathlib import Path
import sys

os.environ.update(KB_SOURCE="off", MAIL_AUTO="0", DEMO_REPLAY="1", MAIL_TRANSPORT="outbox")
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "03_backend"))
from fastapi.testclient import TestClient
from domino.api.main import app


def exercise(client, folder):
    p = json.loads(next(folder.glob('*_Datos.json')).read_text())
    old = p['estado'] == 'Histórico'
    files = [('files', (f.name, f.read_bytes(), 'application/pdf')) for f in sorted(folder.glob('*.pdf'))]
    result = client.post('/api/ingest/preview', files=files, data={'data_origin':'historico' if old else 'simulado'})
    result.raise_for_status()
    out = result.json()
    values = {k:v['valor'] for k,v in out['campos'].items()}
    geo = p['propuesta' if old else 'base']
    expected = dict(name=p['nombre'], typology=p['tipologia'].lower(), pisos=geo['pisos'],
                    altura_m=geo['altura_m'], superficie_planta_m2=geo['planta_m2'],
                    superficie_total_m2=geo['superficie_m2'], plazo_dias=p['plazo_dias'],
                    terreno_m2=p['terreno_m2'])
    expected.update({'location.comuna':p['comuna'],'location.zona_prc':p['zona']})
    issues = {key:(values.get(key),val) for key,val in expected.items() if values.get(key)!=val}
    if out['cambio']['costo_cambio_uf']['valor'] != p['costo_total_uf']:
        issues['costo'] = out['cambio']['costo_cambio_uf']['valor']
    if old and out['historico']['ajuste_sanitario_uf'] != p['ajuste_sanitario_uf']:
        issues['ajuste'] = out['historico']['ajuste_sanitario_uf']
    if out['partidas_presupuesto'] != len(p['partidas']):
        issues['partidas'] = (out['partidas_presupuesto'],len(p['partidas']))
    for k,field in [('SAN','sanitario'),('EST','estructura'),('ELE','electrico'),('ARQ','arquitectura')]:
        if (field in values.get('especialidades', [])) != p['documentos'][k]:
            issues[k] = 'presencia incorrecta'
    print(p['id'], len(files), 'PDF', issues or 'OK', values if os.getenv('DETAIL') else '')
    return bool(issues)


if __name__=='__main__':
    base=Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parents[1] / '04_frontend' / 'src' / 'test-fixtures'
    with TestClient(app) as client:
        failures=sum(exercise(client,next(base.glob('*/*/'+code+'_*'))) for code in
                     (sys.argv[2:] or ['PR-A01','NU-A02','LC-A03','PR-H09','PR-H10','PR-H11']))
    sys.exit(int(failures>0))
