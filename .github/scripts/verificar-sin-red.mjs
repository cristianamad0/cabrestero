// SPDX-FileCopyrightText: 2026 Cristian Amado
//
// SPDX-License-Identifier: MIT

// Verifica en CI que el código que corre dentro de Claude Code no pueda usar
// la red ni lanzar otros procesos, y que solo el registro local escriba, y
// solo agregando líneas a un archivo.
//
// Reglas para todo archivo .mjs/.js dentro de scripts/:
//   1. Solo puede importar archivos del propio plugin (rutas que empiezan con "./").
//      La única excepción es scripts/auditor.mjs, que lee el plugin que le
//      pides revisar: puede importar de node:fs solo funciones que leen
//      (readdirSync, lstatSync, readlinkSync, openSync, fstatSync,
//      readFileSync, closeSync y las constantes), y node:path. Cada openSync
//      tiene que abrir en solo lectura (O_RDONLY) y sin banderas de escritura.
//      La otra excepción es scripts/registro.mjs, el registro local opcional:
//      puede importar de node:fs solo mkdirSync, openSync, fstatSync,
//      writeSync, readFileSync, closeSync y las constantes (nada que borre,
//      renombre o reemplace archivos), y node:path. Cada openSync abre en
//      solo lectura o para agregar al final (O_APPEND), nunca con O_TRUNC ni
//      O_RDWR.
//   2. No puede usar import() dinámico, require(), eval(), new Function() ni
//      process.binding o process.dlopen.
//   3. No puede usar fetch, WebSocket, XMLHttpRequest ni EventSource, ni
//      mencionar direcciones http(s). En scripts/auditor-reglas.mjs esos
//      nombres son patrones que el Auditor busca en otros plugins, dentro de
//      expresiones regulares y textos: ahí se revisa el código sin ellos.
//   4. Los archivos de reglas (todos menos guardian.mjs, auditor.mjs y
//      registro.mjs) son funciones puras: no pueden tocar process,
//      globalThis, Deno ni Bun.
//
// Reglas para hooks/hooks.json:
//   5. Todos los hooks son de tipo "command" (nada de hooks "http").
//   6. Todos corren "node" con un script de scripts/ del propio plugin.
//   6b. Los hooks que corren después de una herramienta (PostToolUse y
//       PostToolUseFailure) van en segundo plano ("async": true): no pueden
//       demorar ni cambiar lo que hace Claude Code.
//
// Reglas para skills/:
//   7. Ninguna skill corre comandos al cargarse (!`...` o bloques ```!), ni
//      se da permisos sin preguntar (allowed-tools), ni registra hooks.
//
// Para todos los archivos del plugin (scripts/, skills/, hooks/, .claude-plugin/):
//   8. Sin texto invisible: cambios de dirección, caracteres de ancho cero ni
//      etiquetas Unicode, que pueden esconder código o instrucciones.
//
// Uso: node .github/scripts/verificar-sin-red.mjs

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('../../', import.meta.url));
const errores = [];

function archivos(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? archivos(join(dir, e.name)) : [join(dir, e.name)],
  );
}

/**
 * Deja solo el código: quita comentarios, textos entre comillas (también
 * plantillas) y expresiones regulares literales. Las palabras prohibidas se
 * buscan en lo que queda, así un patrón como /fetch\(/ no cuenta como uso.
 */
export function soloCodigo(fuente) {
  let salida = '';
  let previo = '';
  let i = 0;
  const antesDeRegex = '(,=:[!&|?{};+-*%<>~^';
  while (i < fuente.length) {
    const c = fuente[i];
    const d = fuente[i + 1];
    if (c === '/' && d === '/') {
      while (i < fuente.length && fuente[i] !== '\n') i++;
      continue;
    }
    if (c === '/' && d === '*') {
      const fin = fuente.indexOf('*/', i + 2);
      i = fin === -1 ? fuente.length : fin + 2;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      let j = i + 1;
      while (j < fuente.length && fuente[j] !== c) j += fuente[j] === '\\' ? 2 : 1;
      salida += ' "" ';
      previo = '"';
      i = j + 1;
      continue;
    }
    if (c === '/' && (previo === '' || antesDeRegex.includes(previo) || /(?:^|[^\w$])(?:return|typeof|case|in|of)$/.test(salida.trimEnd()))) {
      let j = i + 1;
      let clase = false;
      while (j < fuente.length && fuente[j] !== '\n') {
        const e = fuente[j];
        if (e === '\\') {
          j += 2;
          continue;
        }
        if (e === '[') clase = true;
        else if (e === ']') clase = false;
        else if (e === '/' && !clase) break;
        j++;
      }
      j++;
      while (j < fuente.length && /[a-z]/i.test(fuente[j])) j++;
      salida += ' /x/ ';
      previo = '/';
      i = j;
      continue;
    }
    salida += c;
    if (!/\s/.test(c)) previo = c;
    i++;
  }
  return salida;
}

/**
 * Los argumentos de cada llamada a openSync, respetando los paréntesis de
 * adentro: en openSync(join(a, b), MODO) el modo es MODO, no "b)".
 */
function llamadasAOpen(codigo) {
  const llamadas = [];
  for (const m of codigo.matchAll(/\bopenSync\s*\(/g)) {
    const argumentos = [];
    let actual = '';
    let nivel = 0;
    for (let i = m.index + m[0].length; i < codigo.length; i++) {
      const c = codigo[i];
      if (c === '(' || c === '[' || c === '{') nivel++;
      if ((c === ')' || c === ']' || c === '}') && nivel-- === 0) break;
      if (c === ',' && nivel === 0) {
        argumentos.push(actual.trim());
        actual = '';
      } else {
        actual += c;
      }
    }
    argumentos.push(actual.trim());
    llamadas.push(argumentos);
  }
  return llamadas;
}

const PROHIBIDO = [
  [/\bimport\s*\(/, 'import() dinámico'],
  [/\brequire\s*\(/, 'require()'],
  [/\beval\s*\(/, 'eval()'],
  [/\bnew\s+Function\b/, 'new Function()'],
  [/\bprocess\.(?:binding|dlopen)\b/, 'process.binding o process.dlopen'],
];
const RED = [
  [/\bfetch\b/, 'fetch'],
  [/\bWebSocket\b/, 'WebSocket'],
  [/\bXMLHttpRequest\b/, 'XMLHttpRequest'],
  [/\bEventSource\b/, 'EventSource'],
  [/https?:\/\//i, 'una dirección http(s)'],
];
const GLOBALES = [[/\b(?:process|globalThis|Deno|Bun)\b/, 'process, globalThis, Deno o Bun']];

const LECTURA_FS = new Set(['readFileSync', 'readdirSync', 'lstatSync', 'readlinkSync', 'openSync', 'fstatSync', 'closeSync', 'constants']);
const ESCRITURA = /O_WRONLY|O_RDWR|O_CREAT|O_TRUNC|O_APPEND|O_EXCL|['"](?:[wa]\+?|r\+|[wa]x\+?)['"]/;
const REGISTRO_FS = new Set(['mkdirSync', 'openSync', 'fstatSync', 'writeSync', 'readFileSync', 'closeSync', 'constants']);
const CON_PROCESO = new Set(['scripts/guardian.mjs', 'scripts/auditor.mjs', 'scripts/registro.mjs']);
const CON_FS = new Map([
  ['scripts/auditor.mjs', LECTURA_FS],
  ['scripts/registro.mjs', REGISTRO_FS],
]);

for (const archivo of archivos(join(raiz, 'scripts'))) {
  if (!/\.(m?js|cjs)$/.test(archivo)) continue;
  const nombre = relative(raiz, archivo).replace(/\\/g, '/');
  const fuente = readFileSync(archivo, 'utf8');
  const codigo = soloCodigo(fuente);

  // Solo sentencias import/export al comienzo de una línea: un patrón como
  // /(?:import|from)/ dentro del código no es una importación.
  for (const m of fuente.matchAll(/^[ \t]*(?:import|export)\b([^'"`;]*?)\bfrom\s*['"]([^'"]+)['"]/gm)) {
    const [, que, modulo] = m;
    if (modulo.startsWith('./')) continue;
    if (CON_FS.has(nombre) && modulo === 'node:path') continue;
    if (CON_FS.has(nombre) && modulo === 'node:fs') {
      const permitidas = CON_FS.get(nombre);
      const nombres = /^\s*\{([^}]*)\}\s*$/.exec(que);
      if (!nombres) {
        errores.push(`${nombre}: importa node:fs entero (solo se permiten ${[...permitidas].join(', ')})`);
        continue;
      }
      for (const n of nombres[1].split(',').map((x) => x.trim().split(/\s+as\s+/)[0]).filter(Boolean)) {
        if (!permitidas.has(n)) errores.push(`${nombre}: importa ${n} de node:fs (solo se permiten ${[...permitidas].join(', ')})`);
      }
      continue;
    }
    errores.push(`${nombre}: importa "${modulo}" (solo se permiten archivos propios con "./")`);
  }
  for (const m of fuente.matchAll(/^[ \t]*import\s*['"]([^'"]+)['"]/gm)) {
    if (!m[1].startsWith('./')) errores.push(`${nombre}: importa "${m[1]}" (solo se permiten archivos propios con "./")`);
  }

  // Un openSync del Auditor solo puede abrir para leer.
  if (nombre === 'scripts/auditor.mjs') {
    const banderas = new Map([...fuente.matchAll(/\bconst\s+(\w+)\s*=\s*([^;]+);/g)].map((x) => [x[1], x[2]]));
    for (const argumentos of llamadasAOpen(codigo)) {
      const modo = argumentos[1] ?? '';
      const valor = banderas.get(modo) ?? modo;
      if (!/O_RDONLY/.test(valor) || ESCRITURA.test(valor)) errores.push(`${nombre}: openSync con un modo que no es de solo lectura (${modo || 'sin modo'})`);
    }
  }
  // Un openSync del registro solo puede leer o agregar al final.
  if (nombre === 'scripts/registro.mjs') {
    const banderas = new Map([...fuente.matchAll(/\bconst\s+(\w+)\s*=\s*([^;]+);/g)].map((x) => [x[1], x[2]]));
    for (const argumentos of llamadasAOpen(codigo)) {
      const modo = argumentos[1] ?? '';
      const valor = banderas.get(modo) ?? modo;
      const lee = /O_RDONLY/.test(valor) && !ESCRITURA.test(valor);
      const agrega = /O_WRONLY/.test(valor) && /O_APPEND/.test(valor) && !/O_TRUNC|O_RDWR/.test(valor);
      if (!lee && !agrega) errores.push(`${nombre}: openSync con un modo que no es de lectura ni de agregar al final (${modo || 'sin modo'})`);
    }
  }
  for (const [regex, que] of PROHIBIDO) {
    if (regex.test(codigo)) errores.push(`${nombre}: usa ${que}`);
  }
  // Los archivos que no son el catálogo de patrones del Auditor ni siquiera
  // pueden mencionar estos nombres, ni en un comentario.
  const textoRed = nombre === 'scripts/auditor-reglas.mjs' ? codigo : fuente;
  for (const [regex, que] of RED) {
    if (regex.test(textoRed)) errores.push(`${nombre}: usa ${que}`);
  }
  if (!CON_PROCESO.has(nombre)) {
    for (const [regex, que] of GLOBALES) {
      if (regex.test(codigo)) errores.push(`${nombre}: usa ${que} (es un archivo de reglas: solo recibe texto y devuelve un resultado)`);
    }
  }
}

const config = JSON.parse(readFileSync(join(raiz, 'hooks', 'hooks.json'), 'utf8'));
for (const [evento, grupos] of Object.entries(config.hooks ?? {})) {
  for (const grupo of grupos) {
    for (const hook of grupo.hooks ?? []) {
      const donde = `hooks/hooks.json (${evento})`;
      if (hook.type !== 'command') errores.push(`${donde}: hook de tipo "${hook.type}" (solo se permite "command")`);
      if (hook.command !== 'node') errores.push(`${donde}: corre "${hook.command}" (solo se permite "node")`);
      if ((evento === 'PostToolUse' || evento === 'PostToolUseFailure') && hook.async !== true) {
        errores.push(`${donde}: corre después de la herramienta sin "async": true (podría demorar la sesión)`);
      }
      const script = hook.args?.[0] ?? '';
      if (!/^\$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/[\w-]+\.mjs$/.test(script)) {
        errores.push(`${donde}: el script "${script}" no está en scripts/ del plugin`);
      }
    }
  }
}
if (config.modules !== undefined) errores.push('hooks/hooks.json: declara un mod ("modules"), que correría dentro de Claude Code');

for (const archivo of archivos(join(raiz, 'skills'))) {
  if (!archivo.endsWith('.md')) continue;
  const nombre = relative(raiz, archivo).replace(/\\/g, '/');
  const texto = readFileSync(archivo, 'utf8');
  const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(texto)?.[1] ?? '';
  if (/^allowed-tools\s*:/im.test(frontmatter)) errores.push(`${nombre}: usa allowed-tools (las skills de Cabrestero no se dan permisos sin preguntar)`);
  if (/^hooks\s*:/im.test(frontmatter)) errores.push(`${nombre}: registra hooks propios`);
  if (/(?:^|\s)!`/.test(texto) || /^\s*```!/m.test(texto)) errores.push(`${nombre}: corre un comando al cargarse (!\`...\`)`);
}

const INVISIBLES = /[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]|[\u{E0000}-\u{E007F}]/u;
for (const carpeta of ['scripts', 'skills', 'hooks', '.claude-plugin']) {
  for (const archivo of archivos(join(raiz, carpeta))) {
    const lineas = readFileSync(archivo, 'utf8').split('\n');
    const i = lineas.findIndex((l) => INVISIBLES.test(l));
    if (i !== -1) errores.push(`${relative(raiz, archivo).replace(/\\/g, '/')}:${i + 1}: tiene texto invisible (cambio de dirección, ancho cero o etiqueta Unicode)`);
  }
}

if (errores.length > 0) {
  console.error('Se encontró código que podría usar la red, escribir en disco o salirse del plugin:\n');
  for (const e of errores) console.error(`  - ${e}`);
  process.exit(1);
}
console.log(
  'OK: el plugin no usa la red ni lanza procesos; el Auditor solo lee, y el registro local solo agrega líneas a su archivo.',
);
