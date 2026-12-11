// SPDX-FileCopyrightText: 2026 Cristian Amado
//
// SPDX-License-Identifier: MIT

// Fuzzing del Guardián: análisis dinámico con entradas aleatorias y
// armadas para romperlo. Sin dependencias: usa node:test y un generador
// pseudoaleatorio con semilla, así que cada fallo se puede repetir.
//
//   npm test                                    # corrida corta (la del CI)
//   CABRESTERO_FUZZ_ITERACIONES=200000 npm test # corrida larga
//   CABRESTERO_FUZZ_SEMILLA=1234 npm test       # repetir una corrida
//
// Propiedades que revisa:
// 1. evaluar y evaluarMensaje nunca lanzan errores, con cualquier entrada.
// 2. Siempre devuelven null o una decisión válida que se puede pasar a JSON.
// 3. Ningún aviso repite completa una clave que vio en la entrada.
// 4. Una clave con formato conocido, rodeada de texto cualquiera, se detecta.
// 5. Ninguna llamada tarda más de lo razonable, ni con textos enormes.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { evaluar, evaluarMensaje, salidaHook, salidaMensaje } from '../scripts/guardian-reglas.mjs';
import { buscarClave, esRelleno } from '../scripts/claves.mjs';

const ITERACIONES = Number(process.env.CABRESTERO_FUZZ_ITERACIONES) || 3000;
const SEMILLA = Number(process.env.CABRESTERO_FUZZ_SEMILLA) || 20261211;
const LIMITE_MS = 250;

// Generador pseudoaleatorio con semilla (mulberry32).
function generador(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const azar = generador(SEMILLA);
const entero = (n) => Math.floor(azar() * n);
const elegir = (lista) => lista[entero(lista.length)];

const ALFANUM = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const HEX = '0123456789abcdef';
function cadena(n, alfabeto = ALFANUM) {
  let s = '';
  for (let i = 0; i < n; i++) s += alfabeto[entero(alfabeto.length)];
  return s;
}

// Claves falsas con formato real, armadas por pedazos (ver guardian.test.mjs).
// Cada clave que se genera queda anotada, para revisar después que ningún
// aviso la repita completa.
const GENERADAS = new Set();
const anotar = (fabrica) => () => {
  const clave = fabrica();
  GENERADAS.add(clave);
  return clave;
};
const FABRICAS = [
  () => ['gh', 'p_', cadena(36)].join(''),
  () => ['github', '_pat_', cadena(82)].join(''),
  () => ['AK', 'IA', cadena(16, 'QWERTYUPASDFGHJKLZXCVBNM234567')].join(''),
  () => ['sk', '_live_', cadena(24 + entero(40))].join(''),
  () => ['sk-', 'proj-', cadena(40)].join(''),
  () => ['sk-ant-', 'api03-', cadena(60)].join(''),
  () => ['xox', 'b-', '1234567890', '-', cadena(24)].join(''),
  () => ['np', 'm_', cadena(36)].join(''),
  () => ['prv', '_prod_', cadena(32)].join(''),
  () => ['prod', '_integrity_', cadena(32)].join(''),
  () => ['APP', '_USR-', '1585551492', '-', '030918', '-', cadena(32, HEX), '-', '2880736'].join(''),
  () => ['-----BEGIN RSA ', 'PRIVATE KEY-----\n', cadena(64), '\n-----END RSA ', 'PRIVATE KEY-----'].join(''),
].map(anotar);

// Pedazos que suelen romper expresiones regulares y rutas.
const PEDAZOS = [
  '.env', '.env.local', '.env.example', 'id_rsa', '.ssh/', '.aws/credentials', 'printenv', 'env', 'export -p',
  '$API_KEY', '${SECRET_TOKEN}', 'cat ', ' | ', ' && ', '\\', '/', '\n', '\r\n', '\t', '"', "'", '`',
  '-----BEGIN ', 'PRIVATE KEY-----', '\\n', 'ghp_', 'sk_live_', 'AKIA', 'prv_prod_', 'APP_USR-', 'xox',
  'ñandú', 'ü', '😀', '\u0000', '\u202e', 'C:\\Users\\ana\\', '~/', '..', '*', '**/*.pem', 'EXAMPLE', 'xxxxxx',
];

function textoAleatorio(maximo = 400) {
  let s = '';
  const partes = 1 + entero(12);
  for (let i = 0; i < partes && s.length < maximo; i++) {
    const r = azar();
    if (r < 0.45) s += elegir(PEDAZOS);
    else if (r < 0.9) s += cadena(1 + entero(30), ALFANUM + ' ._-/:=@$\\\n');
    else s += elegir(FABRICAS)();
  }
  return s;
}

function valorAleatorio(profundidad = 0) {
  const r = azar();
  if (r < 0.5) return textoAleatorio();
  if (r < 0.6) return entero(1e6) - 5e5;
  if (r < 0.65) return null;
  if (r < 0.7) return azar() < 0.5;
  if (r < 0.8 && profundidad < 2) return Array.from({ length: entero(4) }, () => valorAleatorio(profundidad + 1));
  if (profundidad < 2) {
    const o = {};
    for (const k of ['file_path', 'path', 'glob', 'command', 'content', 'old_string', 'new_string', 'new_source', 'notebook_path', 'edits']) {
      if (azar() < 0.4) o[k] = valorAleatorio(profundidad + 1);
    }
    return o;
  }
  return undefined;
}

const HERRAMIENTAS = ['Read', 'Write', 'Edit', 'MultiEdit', 'NotebookEdit', 'Grep', 'Bash', 'PowerShell', 'Glob', 'WebFetch', '', 'read'];

function entradaAleatoria() {
  const r = azar();
  if (r < 0.03) return elegir([null, undefined, 42, 'texto', [], {}]);
  if (r < 0.2) return { hook_event_name: 'UserPromptSubmit', prompt: azar() < 0.9 ? textoAleatorio(2000) : valorAleatorio() };
  return { hook_event_name: 'PreToolUse', tool_name: elegir(HERRAMIENTAS), tool_input: valorAleatorio() };
}

function opcionesAleatorias() {
  return { estricto: azar() < 0.3, revisarClaves: azar() < 0.8, revisarMensajes: azar() < 0.8, ingles: azar() < 0.3 };
}

/** Las claves generadas que aparecen completas en un valor de entrada. */
function clavesEn(valor, encontradas = []) {
  if (typeof valor === 'string') {
    for (const clave of GENERADAS) if (valor.includes(clave)) encontradas.push(clave);
  } else if (valor && typeof valor === 'object') {
    for (const v of Object.values(valor)) clavesEn(v, encontradas);
  }
  return encontradas;
}

function revisarResultado(resultado, entrada) {
  if (resultado === null) return;
  assert.ok(['ask', 'deny', 'block'].includes(resultado.decision), `decisión inesperada: ${resultado.decision}`);
  assert.equal(typeof resultado.motivo, 'string');
  assert.ok(resultado.motivo.startsWith('Cabrestero · Guardi'), resultado.motivo);
  const salida = resultado.decision === 'block' ? salidaMensaje(resultado) : salidaHook(resultado);
  assert.doesNotThrow(() => JSON.stringify(salida));
  for (const clave of clavesEn(entrada)) {
    if (clave.length >= 20) assert.ok(!resultado.motivo.includes(clave), `el aviso repite una clave: ${resultado.motivo}`);
  }
}

test(`Fuzz: entradas aleatorias, ${ITERACIONES} iteraciones (semilla ${SEMILLA})`, () => {
  for (let i = 0; i < ITERACIONES; i++) {
    GENERADAS.clear();
    const entrada = entradaAleatoria();
    const opciones = opcionesAleatorias();
    const inicio = performance.now();
    let resultado;
    assert.doesNotThrow(() => {
      resultado = entrada?.hook_event_name === 'UserPromptSubmit' ? evaluarMensaje(entrada, opciones) : evaluar(entrada, opciones);
    }, `iteración ${i}: ${JSON.stringify(entrada)?.slice(0, 300)}`);
    assert.ok(performance.now() - inicio < LIMITE_MS, `iteración ${i} tardó demasiado`);
    revisarResultado(resultado, entrada);
  }
});

test('Fuzz: una clave rodeada de texto cualquiera siempre se detecta', () => {
  const separadores = [' ', '\n', '"', "'", '=', ':', '(', ',', '\t'];
  for (let i = 0; i < Math.max(500, ITERACIONES / 6); i++) {
    GENERADAS.clear();
    const clave = elegir(FABRICAS)();
    if (esRelleno(clave)) continue; // un valor de ejemplo no se marca, a propósito
    const texto = `${textoAleatorio(200)}${elegir(separadores)}${clave}${elegir(separadores)}${textoAleatorio(200)}`;
    const hallazgo = buscarClave(texto);
    assert.ok(hallazgo, `no detectó una clave en: ${JSON.stringify(texto).slice(0, 300)}`);
    assert.ok(!hallazgo.muestra.includes(clave));
  }
});

test('Fuzz: textos enormes y patrones que suelen trabar expresiones regulares', () => {
  const casos = [
    '-----BEGIN RSA PRIVATE KEY-----' + ' '.repeat(200000),
    '-----BEGIN RSA PRIVATE KEY-----\n' + 'Ab-c: x\n'.repeat(50000),
    '-----BEGIN PRIVATE KEY-----' + '\\n'.repeat(100000),
    // CodeQL js/redos: cabeceras que se repartían los espacios con su separador.
    '-----BEGIN PRIVATE KEY------: ' + ' -: '.repeat(50000),
    '-----BEGIN PRIVATE KEY-----\na: ' + ' a: '.repeat(50000),
    'ghp_'.repeat(50000),
    'APP_USR-' + '1'.repeat(100000),
    '.env.'.repeat(40000),
    'a'.repeat(1_000_000),
    textoAleatorio(5000).repeat(200),
  ];
  for (const texto of casos) {
    for (const entrada of [
      { tool_name: 'Write', tool_input: { file_path: '/p/a.js', content: texto } },
      { tool_name: 'Bash', tool_input: { command: texto } },
      { tool_name: 'Read', tool_input: { file_path: texto.slice(0, 5000) } },
      { hook_event_name: 'UserPromptSubmit', prompt: texto },
    ]) {
      const inicio = performance.now();
      const resultado = entrada.hook_event_name ? evaluarMensaje(entrada) : evaluar(entrada);
      const ms = performance.now() - inicio;
      assert.ok(ms < 2000, `tardó ${ms.toFixed(0)} ms con ${texto.length} caracteres`);
      revisarResultado(resultado, entrada);
    }
  }
});
