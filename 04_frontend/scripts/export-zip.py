"""Genera la entrega desde la raíz del proyecto tras ejecutar npm run build."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import subprocess, tempfile, sys

root=Path(__file__).resolve().parents[1]
target=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else root.parent/'GroundZero.zip'
target.parent.mkdir(parents=True,exist_ok=True)
files=['.gitignore','.openai/hosting.json','index.html','package.json','package-lock.json','README.md','vite.config.js','vite.config.ts']
paths=[root/f for f in files if (root/f).is_file()]
for directory in ['public','src','scripts','tests','dist','docs']:
    paths.extend(f for f in sorted((root/directory).rglob('*')) if f.is_file() and not f.is_symlink() and not any(part.startswith('.') or part in ['__pycache__','node_modules'] for part in f.relative_to(root).parts))
assert (root/'dist/index.html') in paths
assert (root/'src/study/MonitorPanel.jsx') in paths
with ZipFile(target,'x',ZIP_DEFLATED,compresslevel=8) as z:
    for f in paths:
        z.write(f,'GroundZero/'+f.relative_to(root).as_posix())
    z.writestr('GroundZero/INICIO.txt','''GroundZero · Demo de construcción

Abre una terminal en esta carpeta con Node.js 22 instalado y ejecuta
npm ci
npm run dev

Entra a la dirección que imprime Vite. Dentro de Providencia abre Generación de documentos. Revisa docs/INTEGRACION.md para conectar el backend.
En Monitoreo, elige una semana para ver alertas simultáneas o usa Simular eventos.
Los avisos y casos de ejemplo se guardan en este navegador. El ZIP incluye la interfaz y la versión compilada. Los agentes y fuentes externas son simulados.

Para ejecutar las pruebas usa node --test.
Para generar una nueva entrega ejecuta npm run build y luego python3 scripts/export-zip.py ../GroundZero-nuevo.zip.
''')
with ZipFile(target) as z,tempfile.TemporaryDirectory() as tmp:
    assert z.testzip() is None
    z.extractall(tmp)
    print(len(z.namelist()),'archivos',target.stat().st_size,'bytes')
    subprocess.run(['node','--test'],cwd=Path(tmp)/'GroundZero',check=True)

