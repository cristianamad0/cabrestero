// SPDX-FileCopyrightText: 2026 Cristian Amado
//
// SPDX-License-Identifier: MIT

// Verifica en CI que el código que corre dentro de Claude Code no pueda usar
// la red ni lanzar otros procesos.
//
// Reglas para todo archivo .mjs/.js dentro de scripts/:
//   1. Solo puede importar archivos del propio plugin (rutas que empiezan con "./").
//      Sin módulos de Node (http, net, fs, child_process...) y sin paquetes.
//   2. No puede usar import() dinámico, require(), eval() ni new Function().
//   3. No puede mencionar fetch, WebSocket, XMLHttpRequest ni direcciones http(s).
//
// Reglas para hooks/hooks.json:
//   4. Todos los hooks son de tipo "command" (nada de hooks "http").
//   5. Todos corren "node" con un script de scripts/ del propio plugin.
//
// Uso: node .github/scripts/verificar-sin-red.mjs

import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('../../', import.meta.url));
const errores = [];

function archivos(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? archivos(join(dir, e.name)) : [join(dir, e.name)],
  );
}

const PROHIBIDO = [
  [/\bimport\s*\(/, 'import() dinámico'],
  [/\brequire\s*\(/, 'require()'],
  [/\beval\s*\(/, 'eval()'],
  [/\bnew\s+Function\b/, 'new Function()'],
  [/\bfetch\b/, 'fetch'],
  [/\bWebSocket\b/, 'WebSocket'],
  [/\bXMLHttpRequest\b/, 'XMLHttpRequest'],
  [/https?:\/\//i, 'una dirección http(s)'],
  [/\bprocess\.binding\b/, 'process.binding'],
];

for (const archivo of archivos(join(raiz, 'scripts'))) {
  if (!/\.(m?js|cjs)$/.test(archivo)) continue;
  const nombre = relative(raiz, archivo);
  const codigo = readFileSync(archivo, 'utf8');

  const importaciones = [
    ...codigo.matchAll(/\b(?:import|export)\b[^'"`;]*?\bfrom\s*['"]([^'"]+)['"]/g),
    ...codigo.matchAll(/\bimport\s*['"]([^'"]+)['"]/g),
  ].map((m) => m[1]);
  for (const modulo of importaciones) {
    if (!modulo.startsWith('./')) errores.push(`${nombre}: importa "${modulo}" (solo se permiten archivos propios con "./")`);
  }

  for (const [regex, que] of PROHIBIDO) {
    if (regex.test(codigo)) errores.push(`${nombre}: usa ${que}`);
  }
}

const config = JSON.parse(readFileSync(join(raiz, 'hooks', 'hooks.json'), 'utf8'));
for (const [evento, grupos] of Object.entries(config.hooks ?? {})) {
  for (const grupo of grupos) {
    for (const hook of grupo.hooks ?? []) {
      const donde = `hooks/hooks.json (${evento})`;
      if (hook.type !== 'command') errores.push(`${donde}: hook de tipo "${hook.type}" (solo se permite "command")`);
      if (hook.command !== 'node') errores.push(`${donde}: corre "${hook.command}" (solo se permite "node")`);
      const script = hook.args?.[0] ?? '';
      if (!/^\$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/[\w-]+\.mjs$/.test(script)) {
        errores.push(`${donde}: el script "${script}" no está en scripts/ del plugin`);
      }
    }
  }
}

if (errores.length > 0) {
  console.error('Se encontró código que podría usar la red o salirse del plugin:\n');
  for (const e of errores) console.error(`  - ${e}`);
  process.exit(1);
}
console.log('OK: los scripts del plugin no usan la red, no lanzan procesos y solo importan archivos propios.');
