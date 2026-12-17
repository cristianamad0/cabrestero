// SPDX-FileCopyrightText: 2026 Cristian Amado
//
// SPDX-License-Identifier: MIT

// Pruebas del registro local del Guardián. Cada promesa de PERMISOS.md y
// PRIVACIDAD.md sobre el registro tiene aquí una prueba:
//   - apagado por defecto: sin la opción no se crea ningún archivo;
//   - la respuesta del Guardián es la misma con y sin registro;
//   - nunca guarda una ruta, un comando, un texto ni una clave;
//   - solo agrega líneas, en un solo archivo, con permisos 0600;
//   - no sigue enlaces simbólicos y deja de anotar al llegar a 1 MiB;
//   - si no puede escribir, sigue sin error.
//
//   node --test test/registro.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluar, evaluarMensaje, NOMBRES_DE_REGLAS } from '../scripts/guardian-reglas.mjs';
import { NOMBRES_DE_FORMATOS } from '../scripts/claves.mjs';
import {
  anotacionDe,
  ARCHIVO,
  CAMPOS,
  esLineaValida,
  EVENTOS,
  HERRAMIENTAS,
  informeDeRegistro,
  lineaDeRegistro,
  MAXIMO_BYTES,
  resumir,
} from '../scripts/registro-reglas.mjs';
import { anotar, leerRegistro, principal } from '../scripts/registro.mjs';

const GUARDIAN = fileURLToPath(new URL('../scripts/guardian.mjs', import.meta.url));
const REGISTRO = fileURLToPath(new URL('../scripts/registro.mjs', import.meta.url));
const FECHA = new Date('2026-12-17T22:00:00.000Z');

// Claves falsas armadas en tiempo de ejecución (ver test/guardian.test.mjs).
function relleno(n, alfabeto = 'aB3dE5fG7hJ9kL2mN4pQ6rS8tU1vW') {
  let x = 11;
  let r = '';
  for (let i = 0; i < n; i++) {
    x = (x * 31 + 17) % 9973;
    r += alfabeto[x % alfabeto.length];
  }
  return r;
}
const CLAVE_GITHUB = ['gh', 'p_', relleno(36)].join('');
const CLAVE_STRIPE = ['sk', '_live_', relleno(24)].join('');

function carpetaTemporal() {
  return mkdtempSync(join(tmpdir(), 'cabrestero-registro-'));
}

const pre = (tool_name, tool_input, id = 'toolu_01Prueba') => ({
  session_id: 'prueba',
  cwd: '/home/ana/proyecto-secreto',
  hook_event_name: 'PreToolUse',
  tool_name,
  tool_input,
  tool_use_id: id,
});
const post = (llamada, evento = 'PostToolUse') => ({ ...llamada, hook_event_name: evento });

const correr = (entrada, env = {}) =>
  spawnSync(process.execPath, [GUARDIAN], {
    input: JSON.stringify(entrada),
    encoding: 'utf8',
    env: {
      ...process.env,
      CABRESTERO_GUARDIAN: '',
      CLAUDE_PLUGIN_OPTION_MODO_ESTRICTO: '',
      CLAUDE_PLUGIN_OPTION_REVISAR_CLAVES: '',
      CLAUDE_PLUGIN_OPTION_REVISAR_MENSAJES: '',
      CLAUDE_PLUGIN_OPTION_MENSAJES_EN_INGLES: '',
      CLAUDE_PLUGIN_OPTION_REGISTRO_LOCAL: '',
      CLAUDE_PLUGIN_DATA: '',
      ...env,
    },
  });

const lineas = (carpeta) =>
  readFileSync(join(carpeta, ARCHIVO), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l));

// Llamadas que hacen preguntar al Guardián, con rutas, comandos y claves que
// nunca deben aparecer en el registro.
const LLAMADAS_SENSIBLES = [
  pre('Read', { file_path: '/home/ana/proyecto-secreto/.env' }, 'toolu_A1'),
  pre('Grep', { pattern: 'password', path: '/home/ana/.aws/credentials' }, 'toolu_A2'),
  pre('Bash', { command: `cat ~/.ssh/id_rsa && echo ${CLAVE_GITHUB}` }, 'toolu_A3'),
  pre('Bash', { command: 'printenv | grep CLIENTE_ACME_TOKEN' }, 'toolu_A4'),
  pre('Write', { file_path: '/home/ana/proyecto-secreto/config.js', content: `const k = "${CLAVE_STRIPE}";` }, 'toolu_A5'),
  pre('Edit', { file_path: '/srv/acme/app.py', old_string: 'x', new_string: `TOKEN = "${CLAVE_GITHUB}"` }, 'toolu_A6'),
  pre('PowerShell', { command: 'Get-Content C:\\Users\\ana\\.docker\\config.json' }, 'toolu_A7'),
];
const PROHIBIDOS = [CLAVE_GITHUB, CLAVE_STRIPE, 'proyecto-secreto', 'ana', 'acme', 'ACME', 'id_rsa', 'printenv', '.env', 'credentials', 'config', 'password'];

test('lineaDeRegistro: solo campos y valores de las listas cerradas', () => {
  const linea = lineaDeRegistro({ evento: 'pregunta', herramienta: 'Read', tipo: NOMBRES_DE_REGLAS[0], id: 'toolu_01X' }, FECHA);
  assert.equal(linea, `{"v":1,"fecha":"2026-12-17T22:00:00.000Z","evento":"pregunta","herramienta":"Read","tipo":"${NOMBRES_DE_REGLAS[0]}","id":"toolu_01X"}\n`);
  // Un tipo fuera de la lista se guarda como "otro"; un id con otra forma no se guarda.
  const otra = JSON.parse(lineaDeRegistro({ evento: 'bloqueo', herramienta: 'Grep', tipo: `/home/ana/${CLAVE_GITHUB}`, id: 'a b/c' }, FECHA));
  assert.deepEqual(otra, { v: 1, fecha: '2026-12-17T22:00:00.000Z', evento: 'bloqueo', herramienta: 'Grep', tipo: 'otro' });
  // Evento, herramienta o fecha que no corresponden: no hay línea.
  assert.equal(lineaDeRegistro({ evento: 'leyó', herramienta: 'Read', tipo: 'x' }, FECHA), null);
  assert.equal(lineaDeRegistro({ evento: 'pregunta', herramienta: 'WebFetch', tipo: 'x' }, FECHA), null);
  assert.equal(lineaDeRegistro({ evento: 'pregunta', herramienta: 'Read', tipo: 'x' }, new Date('no')), null);
  assert.equal(lineaDeRegistro(null, FECHA), null);
  assert.equal(lineaDeRegistro({ evento: 'pregunta', herramienta: 'Read' }, '2026-12-17'), null);
  assert.equal(lineaDeRegistro({ evento: 'pregunta', herramienta: 'Read', id: 'x'.repeat(101) }, FECHA).includes('"id"'), false);
});

test('anotacionDe: qué evento corresponde a cada hook y decisión', () => {
  const llamada = pre('Read', { file_path: '/p/.env' });
  const r = evaluar(llamada);
  assert.deepEqual(anotacionDe(llamada, r), { evento: 'pregunta', herramienta: 'Read', tipo: r.tipo, id: 'toolu_01Prueba' });
  assert.equal(anotacionDe(post(llamada), r).evento, 'se-ejecuto');
  assert.equal(anotacionDe(post(llamada, 'PostToolUseFailure'), r).evento, 'fallo');
  const estricto = evaluar(llamada, { estricto: true });
  assert.equal(anotacionDe(llamada, estricto).evento, 'bloqueo');
  // Después de un bloqueo la herramienta no corre: no hay "se-ejecuto" para un deny.
  assert.equal(anotacionDe(post(llamada), estricto), null);
  const mensaje = { hook_event_name: 'UserPromptSubmit', prompt: `mi clave es ${CLAVE_GITHUB}` };
  const rm = evaluarMensaje(mensaje);
  assert.deepEqual(anotacionDe(mensaje, rm), { evento: 'mensaje-detenido', herramienta: 'mensaje', tipo: rm.tipo, id: undefined });
  assert.equal(anotacionDe(llamada, null), null);
  assert.equal(anotacionDe(null, r), null);
  assert.equal(anotacionDe({ hook_event_name: 'Stop' }, r), null);
});

test('el tipo de cada hallazgo sale siempre de una lista cerrada', () => {
  const tipos = new Set([...NOMBRES_DE_REGLAS, ...NOMBRES_DE_FORMATOS]);
  for (const llamada of LLAMADAS_SENSIBLES) {
    const r = evaluar(llamada);
    assert.ok(r, `${llamada.tool_name} debería preguntar`);
    assert.ok(tipos.has(r.tipo), `tipo fuera de la lista: ${r.tipo}`);
    assert.ok(tipos.has(evaluar(llamada, { estricto: true }).tipo));
  }
  assert.ok(tipos.has(evaluarMensaje({ prompt: CLAVE_STRIPE }).tipo));
});

test('el Guardián con registro: anota la pregunta y la ejecución, sin rutas, comandos ni claves', () => {
  const carpeta = carpetaTemporal();
  try {
    const env = { CLAUDE_PLUGIN_OPTION_REGISTRO_LOCAL: 'true', CLAUDE_PLUGIN_DATA: carpeta };
    for (const llamada of LLAMADAS_SENSIBLES) {
      const conRegistro = correr(llamada, env);
      const sinRegistro = correr(llamada);
      assert.equal(conRegistro.status, 0, conRegistro.stderr);
      // La respuesta a Claude Code es idéntica con y sin registro.
      assert.equal(conRegistro.stdout, sinRegistro.stdout);
      assert.match(conRegistro.stdout, /"permissionDecision":"ask"/);
    }
    // Las cuatro primeras se ejecutan, la quinta falla y el resto no corre.
    for (const llamada of LLAMADAS_SENSIBLES.slice(0, 4)) assert.equal(correr(post(llamada), env).stdout, '');
    assert.equal(correr(post(LLAMADAS_SENSIBLES[4], 'PostToolUseFailure'), env).stdout, '');
    // Un mensaje con clave y una llamada que no es sensible.
    const mensaje = correr({ hook_event_name: 'UserPromptSubmit', prompt: `usa ${CLAVE_GITHUB} para /home/ana/acme` }, env);
    assert.match(mensaje.stdout, /"decision":"block"/);
    correr(pre('Read', { file_path: '/home/ana/README.md' }, 'toolu_B1'), env);
    correr(post(pre('Read', { file_path: '/home/ana/README.md' }, 'toolu_B1')), env);

    const texto = readFileSync(join(carpeta, ARCHIVO), 'utf8');
    for (const prohibido of PROHIBIDOS) assert.equal(texto.includes(prohibido), false, `el registro trae "${prohibido}"`);
    const registros = lineas(carpeta);
    assert.equal(registros.length, LLAMADAS_SENSIBLES.length + 4 + 1 + 1);
    for (const r of registros) {
      assert.ok(esLineaValida(r), JSON.stringify(r));
      assert.deepEqual(Object.keys(r).filter((k) => !CAMPOS.includes(k)), []);
    }
    const cuenta = (evento) => registros.filter((r) => r.evento === evento).length;
    assert.equal(cuenta('pregunta'), LLAMADAS_SENSIBLES.length);
    assert.equal(cuenta('se-ejecuto'), 4);
    assert.equal(cuenta('fallo'), 1);
    assert.equal(cuenta('mensaje-detenido'), 1);

    const resumen = resumir(texto);
    assert.equal(resumen.preguntas, 7);
    assert.equal(resumen.ejecutadas, 4);
    assert.equal(resumen.fallaron, 1);
    assert.equal(resumen.sinEjecucion, 2);
    assert.equal(resumen.mensajes, 1);
    assert.equal(resumen.invalidas, 0);
  } finally {
    rmSync(carpeta, { recursive: true, force: true });
  }
});

test('apagado por defecto: sin la opción no se crea ningún archivo', () => {
  const carpeta = carpetaTemporal();
  try {
    for (const llamada of LLAMADAS_SENSIBLES) {
      correr(llamada, { CLAUDE_PLUGIN_DATA: carpeta });
      correr(post(llamada), { CLAUDE_PLUGIN_DATA: carpeta });
      correr(llamada, { CLAUDE_PLUGIN_DATA: carpeta, CLAUDE_PLUGIN_OPTION_REGISTRO_LOCAL: 'false' });
    }
    assert.equal(existsSync(join(carpeta, ARCHIVO)), false);
    // Con el Guardián apagado tampoco anota, aunque la opción esté activa.
    correr(LLAMADAS_SENSIBLES[0], { CLAUDE_PLUGIN_DATA: carpeta, CLAUDE_PLUGIN_OPTION_REGISTRO_LOCAL: 'true', CABRESTERO_GUARDIAN: 'apagado' });
    assert.equal(existsSync(join(carpeta, ARCHIVO)), false);
  } finally {
    rmSync(carpeta, { recursive: true, force: true });
  }
});

test('después de una herramienta, sin registro, el Guardián no responde nada', () => {
  for (const llamada of LLAMADAS_SENSIBLES) {
    const r = correr(post(llamada));
    assert.equal(r.status, 0);
    assert.equal(r.stdout, '');
  }
});

test('si no puede escribir, el Guardián responde igual y sin error', () => {
  const carpeta = carpetaTemporal();
  try {
    // CLAUDE_PLUGIN_DATA vacío, relativo o un archivo en vez de una carpeta.
    writeFileSync(join(carpeta, 'archivo'), 'x');
    for (const datos of ['', 'relativa/carpeta', join(carpeta, 'archivo')]) {
      const r = correr(LLAMADAS_SENSIBLES[0], { CLAUDE_PLUGIN_OPTION_REGISTRO_LOCAL: 'true', CLAUDE_PLUGIN_DATA: datos });
      assert.equal(r.status, 0, r.stderr);
      assert.equal(r.stderr, '');
      assert.match(r.stdout, /"permissionDecision":"ask"/);
    }
    assert.equal(existsSync(join('relativa', 'carpeta')), false);
  } finally {
    rmSync(carpeta, { recursive: true, force: true });
  }
});

test('anotar: solo agrega al final, crea la carpeta y el archivo con permisos privados', () => {
  const base = carpetaTemporal();
  const carpeta = join(base, 'datos', 'cabrestero');
  try {
    const linea = lineaDeRegistro({ evento: 'pregunta', herramienta: 'Read', tipo: NOMBRES_DE_REGLAS[0], id: 'toolu_1' }, FECHA);
    assert.equal(anotar(carpeta, linea), true);
    assert.equal(anotar(carpeta, linea), true);
    assert.equal(readFileSync(join(carpeta, ARCHIVO), 'utf8'), linea + linea);
    if (process.platform !== 'win32') {
      assert.equal(statSync(join(carpeta, ARCHIVO)).mode & 0o777, 0o600);
      assert.equal(statSync(carpeta).mode & 0o077, 0);
    }
    // Entradas que no son una línea o una carpeta absoluta: no escribe.
    assert.equal(anotar(carpeta, null), false);
    assert.equal(anotar(carpeta, 'sin salto de línea'), false);
    assert.equal(anotar('relativa', linea), false);
    assert.equal(anotar(undefined, linea), false);
    assert.equal(readFileSync(join(carpeta, ARCHIVO), 'utf8'), linea + linea);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('anotar: deja de escribir al llegar a 1 MiB', () => {
  const carpeta = carpetaTemporal();
  try {
    const linea = lineaDeRegistro({ evento: 'pregunta', herramienta: 'Read', tipo: NOMBRES_DE_REGLAS[0] }, FECHA);
    const casiLleno = 'x'.repeat(MAXIMO_BYTES - linea.length + 1);
    writeFileSync(join(carpeta, ARCHIVO), casiLleno);
    assert.equal(anotar(carpeta, linea), false);
    assert.equal(statSync(join(carpeta, ARCHIVO)).size, casiLleno.length);
    assert.equal(leerRegistro(carpeta).lleno, true);
  } finally {
    rmSync(carpeta, { recursive: true, force: true });
  }
});

test('anotar y leerRegistro no siguen enlaces simbólicos', { skip: process.platform === 'win32' }, () => {
  const carpeta = carpetaTemporal();
  try {
    const objetivo = join(carpeta, 'otro-archivo');
    writeFileSync(objetivo, 'no tocar\n');
    symlinkSync(objetivo, join(carpeta, ARCHIVO));
    const linea = lineaDeRegistro({ evento: 'pregunta', herramienta: 'Read', tipo: NOMBRES_DE_REGLAS[0] }, FECHA);
    assert.equal(anotar(carpeta, linea), false);
    assert.equal(readFileSync(objetivo, 'utf8'), 'no tocar\n');
    assert.throws(() => leerRegistro(carpeta));
  } finally {
    rmSync(carpeta, { recursive: true, force: true });
  }
});

test('leerRegistro: sin archivo devuelve texto vacío; una carpeta en su lugar es un error', () => {
  const carpeta = carpetaTemporal();
  try {
    assert.deepEqual(leerRegistro(carpeta), { ruta: join(carpeta, ARCHIVO), texto: '', lleno: false });
    rmSync(carpeta, { recursive: true, force: true });
    assert.equal(leerRegistro(carpeta).texto, '');
  } finally {
    rmSync(carpeta, { recursive: true, force: true });
  }
  const otra = carpetaTemporal();
  try {
    mkdirSync(join(otra, ARCHIVO));
    assert.throws(() => leerRegistro(otra), /no es un archivo normal|EISDIR/);
    // Un archivo más grande de lo que el Guardián escribe no se lee.
    rmSync(join(otra, ARCHIVO), { recursive: true });
    writeFileSync(join(otra, ARCHIVO), 'x'.repeat(2 * MAXIMO_BYTES + 1));
    assert.throws(() => leerRegistro(otra), /pesa más/);
  } finally {
    rmSync(otra, { recursive: true, force: true });
  }
});

test('resumir: cuenta por tipo, une preguntas con ejecuciones e ignora líneas raras', () => {
  const l = (evento, herramienta, tipo, id, fecha = FECHA) =>
    lineaDeRegistro({ evento, herramienta, tipo, id }, fecha);
  const env = NOMBRES_DE_REGLAS[0];
  const texto = [
    l('pregunta', 'Read', env, 'a', new Date('2026-12-20T10:00:00Z')),
    l('se-ejecuto', 'Read', env, 'a'),
    l('pregunta', 'Read', env, 'b'),
    l('pregunta', 'Bash', NOMBRES_DE_REGLAS[7], 'c', new Date('2026-12-01T08:00:00Z')),
    l('fallo', 'Bash', NOMBRES_DE_REGLAS[7], 'c'),
    l('bloqueo', 'Grep', env, 'd'),
    l('mensaje-detenido', 'mensaje', NOMBRES_DE_FORMATOS[0]),
    l('se-ejecuto', 'Read', env, 'sin-pregunta'),
    '{"v":1,"fecha":"2026-12-17T22:00:00.000Z","evento":"pregunta","herramienta":"Read","tipo":"otro","ruta":"/x"}\n',
    'esto no es JSON\n',
    '[]\n',
    '\n',
  ].join('');
  const r = resumir(texto);
  assert.equal(r.lineas, 11);
  assert.equal(r.invalidas, 3);
  assert.equal(r.preguntas, 3);
  assert.equal(r.ejecutadas, 1);
  assert.equal(r.fallaron, 1);
  assert.equal(r.sinEjecucion, 1);
  assert.equal(r.bloqueos, 1);
  assert.equal(r.mensajes, 1);
  assert.equal(r.desde, '2026-12-01T08:00:00.000Z');
  assert.equal(r.hasta, '2026-12-20T10:00:00.000Z');
  assert.deepEqual(r.porTipo.get(env), { preguntas: 2, ejecutadas: 1, bloqueos: 1, mensajes: 0 });
  assert.deepEqual(resumir('').porTipo.size, 0);
  assert.equal(resumir(undefined).lineas, 0);
  assert.equal(esLineaValida(null), false);
  assert.equal(esLineaValida({ v: 2 }), false);
  assert.equal(esLineaValida({ v: 1, fecha: 'ayer', evento: 'pregunta', herramienta: 'Read', tipo: 'otro' }), false);
  assert.equal(esLineaValida({ v: 1, fecha: '2026-12-17T22:00:00Z', evento: 'pregunta', herramienta: 'Read', tipo: 'inventado' }), false);
  assert.equal(esLineaValida({ v: 1, fecha: '2026-12-17T22:00:00Z', evento: 'pregunta', herramienta: 'Read', tipo: 'otro', id: 3 }), false);
  assert.ok(EVENTOS.length === 5 && HERRAMIENTAS.includes('mensaje'));
});

test('informeDeRegistro: en español e inglés, con nota sobre lo que no se puede saber', () => {
  const vacio = informeDeRegistro(resumir(''), { ruta: '/datos/guardian-registro.jsonl' });
  assert.match(vacio, /todavía no hay nada anotado en \/datos\/guardian-registro\.jsonl/);
  assert.match(informeDeRegistro(null, { ingles: true }), /nothing has been logged/);

  const texto = [
    lineaDeRegistro({ evento: 'pregunta', herramienta: 'Read', tipo: NOMBRES_DE_REGLAS[0], id: 'a' }, FECHA),
    lineaDeRegistro({ evento: 'se-ejecuto', herramienta: 'Read', tipo: NOMBRES_DE_REGLAS[0], id: 'a' }, FECHA),
    lineaDeRegistro({ evento: 'mensaje-detenido', herramienta: 'mensaje', tipo: 'un token de GitHub' }, FECHA),
    'roto\n',
  ].join('');
  const es = informeDeRegistro(resumir(texto), { ruta: '/datos/r.jsonl', lleno: true });
  assert.match(es, /^# Cabrestero · Registro local del Guardián/);
  assert.match(es, /\| Preguntas del Guardián \| 1 \|/);
  assert.match(es, /\| Se ejecutaron después de preguntar \| 1 \|/);
  assert.match(es, /\| un archivo de variables de entorno \| 1 \| 1 \| 0 \| 0 \|/);
  assert.match(es, /no distingue entre un no/);
  assert.match(es, /1 líneas no tenían la forma esperada/);
  assert.match(es, /llegó a 1 MiB/);
  assert.match(es, /Archivo: \/datos\/r\.jsonl/);
  const en = informeDeRegistro(resumir(texto), { ingles: true });
  assert.match(en, /\| an environment variables file \| 1 \| 1 \| 0 \| 0 \|/);
  assert.match(en, /\| a GitHub token \| 0 \| 0 \| 0 \| 1 \|/);
  assert.match(en, /cannot tell a no from/);
});

test('el resumen por línea de comandos', () => {
  const carpeta = carpetaTemporal();
  try {
    anotar(carpeta, lineaDeRegistro({ evento: 'pregunta', herramienta: 'Bash', tipo: NOMBRES_DE_REGLAS[7], id: 'z' }, FECHA));
    const r = spawnSync(process.execPath, [REGISTRO, '--ingles', 'false', carpeta], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /\| Preguntas del Guardián \| 1 \|/);
    const en = spawnSync(process.execPath, [REGISTRO, '--ingles', 'true', carpeta], { encoding: 'utf8' });
    assert.match(en.stdout, /Guardian questions \| 1/);
    assert.equal(principal([]).codigo, 2);
    assert.equal(principal(['relativa']).codigo, 2);
    assert.equal(principal(['--ingles']).codigo, 2);
  } finally {
    rmSync(carpeta, { recursive: true, force: true });
  }
});
