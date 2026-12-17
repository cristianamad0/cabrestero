// SPDX-FileCopyrightText: 2026 Cristian Amado
//
// SPDX-License-Identifier: MIT

// Cabrestero · Registro local del Guardián — lectura y escritura
//
// Es el único archivo del plugin que escribe en disco, y solo si activas la
// opción "registro_local". Escribe en un solo archivo,
// guardian-registro.jsonl, dentro de la carpeta de datos que Claude Code le
// da al plugin (CLAUDE_PLUGIN_DATA, ~/.claude/plugins/data/<plugin>/). Esa
// carpeta se borra cuando desinstalas el plugin.
//
// - anotar() solo agrega una línea al final: abre con O_APPEND, sin
//   O_TRUNC, sin seguir enlaces simbólicos y con permisos 0600. Si el
//   archivo pasa de 1 MiB, no escribe más. Si algo falla, no escribe y
//   sigue: la decisión del Guardián es la misma con o sin registro.
// - leerRegistro() abre el archivo en solo lectura para el resumen.
//
// Uso del resumen (lo corre la skill /cabrestero:registro con tu permiso):
//   node scripts/registro.mjs [--ingles true|false] <carpeta de datos>
//
// No usa la red ni lanza procesos.

import { closeSync, constants, fstatSync, mkdirSync, openSync, readFileSync, writeSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { ARCHIVO, MAXIMO_BYTES, informeDeRegistro, resumir } from './registro-reglas.mjs';

const AGREGAR = constants.O_WRONLY | constants.O_APPEND | constants.O_CREAT | (constants.O_NOFOLLOW ?? 0);
const SOLO_LECTURA = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0);

/**
 * Agrega una línea al registro de la carpeta. Devuelve true si la escribió.
 * Nunca lanza un error.
 */
export function anotar(carpeta, linea) {
  if (typeof linea !== 'string' || !linea.endsWith('\n') || typeof carpeta !== 'string' || !isAbsolute(carpeta)) {
    return false;
  }
  let fd;
  try {
    mkdirSync(carpeta, { recursive: true, mode: 0o700 });
    fd = openSync(join(carpeta, ARCHIVO), AGREGAR, 0o600);
    const estado = fstatSync(fd);
    if (!estado.isFile() || estado.size + Buffer.byteLength(linea) > MAXIMO_BYTES) return false;
    writeSync(fd, linea);
    return true;
  } catch {
    return false;
  } finally {
    cerrar(fd);
  }
}

/** Cierra sin lanzar: un error al cerrar no puede cambiar la decisión del Guardián. */
function cerrar(fd) {
  if (fd === undefined) return;
  try {
    closeSync(fd);
  } catch /* node:coverage ignore next 3 */ {
    // Ya no hay nada que hacer con ese descriptor.
  }
}

/**
 * Lee el registro de la carpeta en solo lectura.
 * Devuelve { ruta, texto, lleno }; texto es '' si el archivo no existe.
 */
export function leerRegistro(carpeta) {
  const ruta = join(carpeta, ARCHIVO);
  let fd;
  try {
    fd = openSync(ruta, SOLO_LECTURA);
  } catch (error) {
    if (error.code === 'ENOENT') return { ruta, texto: '', lleno: false };
    throw error;
  }
  try {
    const estado = fstatSync(fd);
    if (!estado.isFile()) throw new Error(`${ruta} no es un archivo normal`);
    if (estado.size > 2 * MAXIMO_BYTES) throw new Error(`${ruta} pesa más de lo que el Guardián escribe`);
    const texto = readFileSync(fd, 'utf8');
    return { ruta, texto, lleno: estado.size + 512 > MAXIMO_BYTES };
  } finally {
    closeSync(fd);
  }
}

/** Arma el resumen para la línea de comandos. */
export function principal(argumentos) {
  let ingles = false;
  const resto = [];
  for (let i = 0; i < argumentos.length; i++) {
    if (argumentos[i] === '--ingles') {
      ingles = /^(true|1|si|sí|yes)$/i.test(String(argumentos[i + 1] ?? '').trim());
      i++;
    } else {
      resto.push(argumentos[i]);
    }
  }
  const carpeta = resto[0];
  if (!carpeta || !isAbsolute(carpeta)) {
    return {
      codigo: 2,
      salida: '',
      error: 'Uso: node scripts/registro.mjs [--ingles true|false] <carpeta de datos del plugin, ruta absoluta>\n',
    };
  }
  const { ruta, texto, lleno } = leerRegistro(carpeta);
  return { codigo: 0, salida: informeDeRegistro(resumir(texto), { ingles, ruta, lleno }), error: '' };
}

// Solo corre cuando lo ejecutas con node; las pruebas y el Guardián importan sus funciones.
// import.meta.filename existe desde Node 20.11; antes se saca de la URL.
const esteArchivo = import.meta.filename ?? decodeURIComponent(new URL(import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, '$1');
if (process.argv[1] && resolve(process.argv[1]) === resolve(esteArchivo)) {
  try {
    const { codigo, salida, error } = principal(process.argv.slice(2));
    if (salida) process.stdout.write(salida);
    if (error) process.stderr.write(error);
    process.exitCode = codigo;
  } catch (error) /* node:coverage ignore next 4 */ {
    process.stderr.write(`Cabrestero · Registro local: no se pudo leer el registro: ${error.message}\n`);
    process.exitCode = 1;
  }
}
