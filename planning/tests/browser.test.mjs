// Prueba de humo del centro de operaciones en Chrome headless. Se omite si no hay Chrome/Chromium.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CANDIDATES = [process.env.CHROME_BIN, '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean);
const chrome = CANDIDATES.find((p) => existsSync(p));
const ROUTES = ['guia', 'dashboard', 'kanban', 'gantt', 'equipo-lucho', 'equipo-javi', 'arquitectura', 'stack', 'investigacion', 'pitch', 'demo', 'decisiones', 'ajustes'];

for (const r of ROUTES) {
  test(`vista #${r} se dibuja sin errores`, { skip: !chrome && 'Chrome no encontrado (define CHROME_BIN)' }, () => {
    const url = pathToFileURL(join(ROOT, 'ops-center', 'index.html')).href + '#' + r;
    const dom = execFileSync(chrome, ['--headless=new', '--disable-gpu', '--no-sandbox', '--virtual-time-budget=3000', '--dump-dom', url], { encoding: 'utf8', timeout: 60000, stdio: ['ignore', 'pipe', 'ignore'] });
    assert.ok(!/Error al dibujar|Faltan datos/.test(dom), 'la vista mostró un error');
    assert.match(dom, /<h1>[^<]+<\/h1>/, 'la vista no tiene título');
  });
}
