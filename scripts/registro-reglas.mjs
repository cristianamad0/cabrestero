// SPDX-FileCopyrightText: 2026 Cristian Amado
//
// SPDX-License-Identifier: MIT

// Cabrestero · Registro local del Guardián — reglas puras
//
// Arma cada línea del registro y el resumen que muestra /cabrestero:registro.
// No abre archivos ni toca el entorno: recibe datos y devuelve texto.
//
// Cada línea es un objeto JSON con solo estos campos, y cada valor sale de
// una lista cerrada o tiene una forma fija:
//   v            1
//   fecha        fecha y hora en UTC (ISO 8601)
//   evento       pregunta, bloqueo, mensaje-detenido, se-ejecuto o fallo
//   herramienta  Read, Write, Edit, MultiEdit, NotebookEdit, Grep, Bash,
//                PowerShell o mensaje
//   tipo         un nombre de NOMBRES_DE_REGLAS o de NOMBRES_DE_FORMATOS,
//                u "otro"
//   id           el identificador de la llamada que da Claude Code
//                (letras, números, _ y -), para unir la pregunta con su
//                ejecución
//
// Nunca entra una ruta, un comando, el texto de un archivo, tu mensaje ni
// una clave: no hay ningún campo donde puedan ir.

import { NOMBRES_DE_REGLAS, NOMBRES_EN } from './guardian-reglas.mjs';
import { NOMBRES_DE_FORMATOS } from './claves.mjs';

export const ARCHIVO = 'guardian-registro.jsonl';
/** Tope del archivo: al llegar a 1 MiB deja de anotar. */
export const MAXIMO_BYTES = 1024 * 1024;

export const EVENTOS = ['pregunta', 'bloqueo', 'mensaje-detenido', 'se-ejecuto', 'fallo'];
export const HERRAMIENTAS = [
  'Read',
  'Write',
  'Edit',
  'MultiEdit',
  'NotebookEdit',
  'Grep',
  'Bash',
  'PowerShell',
  'mensaje',
];
export const CAMPOS = ['v', 'fecha', 'evento', 'herramienta', 'tipo', 'id'];

const TIPOS = new Set([...NOMBRES_DE_REGLAS, ...NOMBRES_DE_FORMATOS]);
const ID = /^[A-Za-z0-9_-]{1,100}$/;
const FECHA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;

/**
 * Qué anotar para un hook y lo que el Guardián decidió (o habría decidido).
 * Devuelve null si no hay nada que anotar.
 */
export function anotacionDe(entrada, resultado) {
  if (!entrada || typeof entrada !== 'object' || !resultado) return null;
  const evento = entrada.hook_event_name;
  let nombre = null;
  if (evento === 'UserPromptSubmit' && resultado.decision === 'block') nombre = 'mensaje-detenido';
  else if (evento === 'PreToolUse' && resultado.decision === 'ask') nombre = 'pregunta';
  else if (evento === 'PreToolUse' && resultado.decision === 'deny') nombre = 'bloqueo';
  else if (evento === 'PostToolUse' && resultado.decision === 'ask') nombre = 'se-ejecuto';
  else if (evento === 'PostToolUseFailure' && resultado.decision === 'ask') nombre = 'fallo';
  if (!nombre) return null;
  return {
    evento: nombre,
    herramienta: nombre === 'mensaje-detenido' ? 'mensaje' : entrada.tool_name,
    tipo: resultado.tipo,
    id: nombre === 'mensaje-detenido' ? undefined : entrada.tool_use_id,
  };
}

/**
 * Una línea del registro (con su salto de línea final), o null si la
 * anotación no es válida. Lo que no está en las listas no se escribe.
 */
export function lineaDeRegistro(anotacion, fecha) {
  if (!anotacion || !(fecha instanceof Date) || Number.isNaN(fecha.getTime())) return null;
  const { evento, herramienta, tipo, id } = anotacion;
  if (!EVENTOS.includes(evento) || !HERRAMIENTAS.includes(herramienta)) return null;
  const registro = {
    v: 1,
    fecha: fecha.toISOString(),
    evento,
    herramienta,
    tipo: TIPOS.has(tipo) ? tipo : 'otro',
  };
  if (typeof id === 'string' && ID.test(id)) registro.id = id;
  return `${JSON.stringify(registro)}\n`;
}

/** true si el objeto tiene exactamente la forma de una línea del registro. */
export function esLineaValida(registro) {
  if (!registro || typeof registro !== 'object' || Array.isArray(registro)) return false;
  if (Object.keys(registro).some((k) => !CAMPOS.includes(k))) return false;
  if (registro.v !== 1 || typeof registro.fecha !== 'string' || !FECHA.test(registro.fecha)) return false;
  if (!EVENTOS.includes(registro.evento) || !HERRAMIENTAS.includes(registro.herramienta)) return false;
  if (registro.tipo !== 'otro' && !TIPOS.has(registro.tipo)) return false;
  return registro.id === undefined || (typeof registro.id === 'string' && ID.test(registro.id));
}

/**
 * Cuenta lo que hay en el registro. Las líneas que no tienen la forma
 * esperada se cuentan aparte y no se usan.
 */
export function resumir(texto) {
  const resumen = {
    lineas: 0,
    invalidas: 0,
    desde: null,
    hasta: null,
    preguntas: 0,
    ejecutadas: 0,
    fallaron: 0,
    sinEjecucion: 0,
    bloqueos: 0,
    mensajes: 0,
    porTipo: new Map(),
  };
  const preguntas = new Map();
  const ejecutadas = new Set();
  const fallaron = new Set();
  const delTipo = (tipo) => {
    if (!resumen.porTipo.has(tipo)) resumen.porTipo.set(tipo, { preguntas: 0, ejecutadas: 0, bloqueos: 0, mensajes: 0 });
    return resumen.porTipo.get(tipo);
  };

  for (const linea of String(texto ?? '').split('\n')) {
    if (!linea.trim()) continue;
    resumen.lineas++;
    let registro;
    try {
      registro = JSON.parse(linea);
    } catch {
      registro = null;
    }
    if (!esLineaValida(registro)) {
      resumen.invalidas++;
      continue;
    }
    if (!resumen.desde || registro.fecha < resumen.desde) resumen.desde = registro.fecha;
    if (!resumen.hasta || registro.fecha > resumen.hasta) resumen.hasta = registro.fecha;
    if (registro.evento === 'pregunta') {
      resumen.preguntas++;
      delTipo(registro.tipo).preguntas++;
      if (registro.id) preguntas.set(registro.id, registro.tipo);
    } else if (registro.evento === 'bloqueo') {
      resumen.bloqueos++;
      delTipo(registro.tipo).bloqueos++;
    } else if (registro.evento === 'mensaje-detenido') {
      resumen.mensajes++;
      delTipo(registro.tipo).mensajes++;
    } else if (registro.evento === 'se-ejecuto' && registro.id) {
      ejecutadas.add(registro.id);
    } else if (registro.evento === 'fallo' && registro.id) {
      fallaron.add(registro.id);
    }
  }

  for (const [id, tipo] of preguntas) {
    if (ejecutadas.has(id)) {
      resumen.ejecutadas++;
      delTipo(tipo).ejecutadas++;
    } else if (fallaron.has(id)) {
      resumen.fallaron++;
    }
  }
  resumen.sinEjecucion = resumen.preguntas - resumen.ejecutadas - resumen.fallaron;
  return resumen;
}

const TEXTOS = {
  es: {
    vacio: (ruta) =>
      `Cabrestero · Registro local: todavía no hay nada anotado en ${ruta}.\n\n` +
      'Si quieres que el Guardián anote, activa la opción "Registro local del Guardián" en /config. ' +
      'Solo anota desde ese momento.',
    titulo: 'Cabrestero · Registro local del Guardián',
    periodo: (d, h) => `Del ${d} al ${h} (UTC).`,
    filas: [
      ['Preguntas del Guardián', 'preguntas'],
      ['Se ejecutaron después de preguntar', 'ejecutadas'],
      ['Se intentaron y fallaron', 'fallaron'],
      ['Sin registro de ejecución (las rechazaste, las interrumpiste o se cerró la sesión)', 'sinEjecucion'],
      ['Bloqueos en modo estricto', 'bloqueos'],
      ['Mensajes tuyos detenidos por traer una clave', 'mensajes'],
    ],
    cuenta: 'Cuenta',
    porTipo: 'Por tipo de hallazgo',
    tipo: 'Tipo',
    columnas: ['Preguntas', 'Se ejecutaron', 'Bloqueos', 'Mensajes'],
    nota:
      'Claude Code no les avisa a los hooks cuando rechazas un permiso, así que "sin registro de ejecución" ' +
      'no distingue entre un no, una interrupción o una sesión cerrada.',
    invalidas: (n) => `${n} líneas no tenían la forma esperada y no se contaron.`,
    lleno: 'El registro llegó a 1 MiB y dejó de anotar. Borra el archivo para que vuelva a empezar.',
    archivo: (ruta) => `Archivo: ${ruta}`,
  },
  en: {
    vacio: (ruta) =>
      `Cabrestero · Local log: nothing has been logged in ${ruta} yet.\n\n` +
      'To have the Guardian log, turn on the "Guardian local log" option in /config. ' +
      'It only logs from that moment on.',
    titulo: 'Cabrestero · Guardian local log',
    periodo: (d, h) => `From ${d} to ${h} (UTC).`,
    filas: [
      ['Guardian questions', 'preguntas'],
      ['Ran after the question', 'ejecutadas'],
      ['Were attempted and failed', 'fallaron'],
      ['No record of running (you declined, interrupted, or the session closed)', 'sinEjecucion'],
      ['Blocked in strict mode', 'bloqueos'],
      ['Your messages stopped for carrying a key', 'mensajes'],
    ],
    cuenta: 'Count',
    porTipo: 'By finding type',
    tipo: 'Type',
    columnas: ['Questions', 'Ran', 'Blocked', 'Messages'],
    nota:
      'Claude Code does not tell hooks when you decline a permission, so "no record of running" ' +
      'cannot tell a no from an interruption or a closed session.',
    invalidas: (n) => `${n} lines did not have the expected shape and were not counted.`,
    lleno: 'The log reached 1 MiB and stopped logging. Delete the file to start over.',
    archivo: (ruta) => `File: ${ruta}`,
  },
};

/** El informe en Markdown que ve la persona. */
export function informeDeRegistro(resumen, { ingles = false, ruta = '', lleno = false } = {}) {
  const t = ingles ? TEXTOS.en : TEXTOS.es;
  if (!resumen || resumen.lineas === 0) return t.vacio(ruta);
  const dia = (f) => (f ? f.slice(0, 10) : '?');
  const nombre = (tipo) => (ingles ? (NOMBRES_EN[tipo] ?? tipo) : tipo);
  const partes = [`# ${t.titulo}`, '', t.periodo(dia(resumen.desde), dia(resumen.hasta)), ''];
  partes.push(`| | ${t.cuenta} |`, '| --- | ---: |');
  for (const [texto, campo] of t.filas) partes.push(`| ${texto} | ${resumen[campo]} |`);
  if (resumen.porTipo.size > 0) {
    partes.push('', `## ${t.porTipo}`, '', `| ${t.tipo} | ${t.columnas.join(' | ')} |`, `| --- |${' ---: |'.repeat(4)}`);
    const filas = [...resumen.porTipo].sort((a, b) => b[1].preguntas - a[1].preguntas || a[0].localeCompare(b[0]));
    for (const [tipo, c] of filas) {
      partes.push(`| ${nombre(tipo)} | ${c.preguntas} | ${c.ejecutadas} | ${c.bloqueos} | ${c.mensajes} |`);
    }
  }
  partes.push('', t.nota);
  if (resumen.invalidas > 0) partes.push('', t.invalidas(resumen.invalidas));
  if (lleno) partes.push('', t.lleno);
  if (ruta) partes.push('', t.archivo(ruta));
  return `${partes.join('\n')}\n`;
}
