// SPDX-FileCopyrightText: 2026 Cristian Amado
//
// SPDX-License-Identifier: MIT

// Cabrestero · Auditor — revisa un plugin antes de instalarlo
//
// Lo corre la skill /cabrestero:auditar cuando tú lo pides:
//
//   node scripts/auditor.mjs [--ingles true] [--json] <carpeta>
//
// La carpeta puede ser un plugin, un marketplace con plugins o un plugin ya
// instalado (~/.claude/plugins/cache/...). Imprime un informe en Markdown con
// lo que trae el plugin y lo que puede hacer; las reglas están en
// auditor-reglas.mjs.
//
// Es el único archivo de Cabrestero que abre archivos, y solo para leer:
// - De node:fs solo usa funciones que leen: readdirSync, lstatSync,
//   readlinkSync, y openSync, fstatSync, readFileSync y closeSync para abrir
//   cada archivo en modo de solo lectura. De node:path, funciones para armar
//   rutas. No escribe, no borra y no cambia nada en disco.
// - Cada archivo se abre una sola vez, sin seguir enlaces, y se revisa y se
//   lee por ese mismo descriptor: si alguien lo cambia mientras tanto por un
//   enlace a otro archivo, no se lee el otro archivo.
// - Solo lee dentro de la carpeta que le pasas. No sigue enlaces simbólicos:
//   si uno apunta fuera de la carpeta, lo reporta sin abrirlo.
// - No lee node_modules, entornos virtuales de Python ni .git: solo los cuenta.
// - Lee como máximo 10 000 archivos, 8 MB por archivo y 64 MB en total.
//   Recorre la carpeta por niveles, así que el manifiesto y la configuración
//   de los componentes siempre se leen antes de llegar al límite.
// - Nunca ejecuta el plugin revisado, no lanza procesos y no usa la red.
//   .github/scripts/verificar-sin-red.mjs lo revisa en cada cambio.

import { closeSync, constants, fstatSync, lstatSync, openSync, readdirSync, readFileSync, readlinkSync } from 'node:fs';
import { basename, join, resolve, sep } from 'node:path';
import { auditar, clasificarBytes, informe } from './auditor-reglas.mjs';

const MAX_ARCHIVOS = 10000;
const MAX_POR_ARCHIVO = 8 * 1024 * 1024;
const MAX_TOTAL = 64 * 1024 * 1024;
const MAX_PROFUNDIDAD = 20;
const TERCEROS = new Set(['node_modules', '.venv', 'venv', 'site-packages', 'bower_components']);
const IGNORADOS = new Set(['.git', '__pycache__', '.DS_Store']);

// Solo lectura, sin seguir enlaces y sin quedarse esperando en una tubería.
// En Windows no existen O_NOFOLLOW ni O_NONBLOCK: valen 0.
const SOLO_LECTURA = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0);

const dentro = (raiz, ruta) => ruta === raiz || ruta.startsWith(raiz.endsWith(sep) ? raiz : raiz + sep);

/**
 * Lee la carpeta sin seguir enlaces y devuelve lo que necesita auditar():
 * { raiz, archivos: [...], omitidos: [...] }. Los límites se pueden bajar
 * (las pruebas lo hacen); nunca subir por encima de los de este archivo.
 */
export function leerCarpeta(ruta, limites = {}) {
  const maxArchivos = Math.min(limites.maxArchivos ?? MAX_ARCHIVOS, MAX_ARCHIVOS);
  const maxTotal = Math.min(limites.maxTotal ?? MAX_TOTAL, MAX_TOTAL);
  const raiz = resolve(ruta);
  const archivos = [];
  const omitidos = [];
  let total = 0;
  let cuenta = 0;
  // Por niveles (primero la raíz, luego cada subcarpeta): una cola, no una pila.
  const cola = [{ rel: '', profundidad: 0 }];
  for (let siguiente = 0; siguiente < cola.length; siguiente++) {
    const { rel, profundidad } = cola[siguiente];
    const abs = rel ? join(raiz, ...rel.split('/')) : raiz;
    let hijos;
    // Los errores del sistema de archivos (permisos, carpetas que desaparecen)
    // se reportan como "no se pudo leer"; las pruebas no los pueden provocar
    // en todos los sistemas, por eso no cuentan para la cobertura.
    try {
      hijos = readdirSync(abs, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    } catch (error) /* node:coverage ignore next 4 */ {
      omitidos.push(`${rel || '.'} (${error.code ?? error.message})`);
      continue;
    }
    for (const hijo of hijos) {
      if (IGNORADOS.has(hijo.name)) continue;
      const r = rel ? `${rel}/${hijo.name}` : hijo.name;
      const absHijo = join(abs, hijo.name);
      if (hijo.isSymbolicLink()) {
        let destino;
        try {
          destino = readlinkSync(absHijo);
        } catch /* node:coverage ignore next 3 */ {
          destino = '?';
        }
        archivos.push({ ruta: r, tipo: 'enlace', destino, fuera: !dentro(raiz, resolve(abs, destino)) });
      } else if (hijo.isDirectory()) {
        if (TERCEROS.has(hijo.name)) {
          let cantidad;
          try {
            cantidad = readdirSync(absHijo).filter((n) => !n.startsWith('.')).length;
          } catch /* node:coverage ignore next 3 */ {
            cantidad = 0;
          }
          archivos.push({ ruta: r, tipo: 'terceros', cantidad });
        } else if (profundidad + 1 > MAX_PROFUNDIDAD) {
          omitidos.push(`${r} (más de ${MAX_PROFUNDIDAD} carpetas de profundidad)`);
        } else {
          cola.push({ rel: r, profundidad: profundidad + 1 });
        }
      } else if (hijo.isFile()) {
        if (++cuenta > maxArchivos) {
          if (cuenta === maxArchivos + 1) omitidos.push(`más de ${maxArchivos} archivos: el resto no se revisó`);
          continue;
        }
        // Se abre una vez y todo lo demás va por el descriptor: no hay
        // espacio para cambiar el archivo entre revisarlo y leerlo.
        let fd;
        try {
          fd = openSync(absHijo, SOLO_LECTURA);
        } catch (error) /* node:coverage ignore next 4 */ {
          omitidos.push(`${r} (${error.code ?? error.message})`);
          continue;
        }
        try {
          const info = fstatSync(fd);
          if (!info.isFile()) /* node:coverage ignore next 3 */ {
            archivos.push({ ruta: r, tipo: 'otro' });
            continue;
          }
          if (info.size > MAX_POR_ARCHIVO || total + info.size > maxTotal) {
            archivos.push({ ruta: r, tipo: 'archivo', bytes: info.size, texto: null, omitido: true });
            continue;
          }
          const contenido = readFileSync(fd);
          total += contenido.length;
          const { binario, formato } = clasificarBytes(contenido);
          archivos.push({ ruta: r, tipo: 'archivo', bytes: contenido.length, binario, formato, texto: binario ? null : contenido.toString('utf8') });
        } catch (error) /* node:coverage ignore next 3 */ {
          omitidos.push(`${r} (${error.code ?? error.message})`);
        } finally {
          closeSync(fd);
        }
      } else {
        archivos.push({ ruta: r, tipo: 'otro' });
      }
    }
  }
  return { raiz, archivos, omitidos };
}

const USO = 'Uso: node auditor.mjs [--ingles true] [--json] <carpeta del plugin o del marketplace>';

/**
 * Lee los argumentos, revisa la carpeta y devuelve { codigo, salida, error }.
 * No imprime nada: así se puede probar sin lanzar un proceso.
 */
export function principal(argumentos) {
  let ingles = false;
  let json = false;
  const rutas = [];
  for (let i = 0; i < argumentos.length; i++) {
    const a = argumentos[i];
    if (a === '--ingles' || a === '--english') {
      ingles = String(argumentos[i + 1] ?? '').trim().toLowerCase() === 'true';
      i++;
    } else if (a === '--json') {
      json = true;
    } else if (a === '--') {
      rutas.push(...argumentos.slice(i + 1));
      break;
    } else {
      rutas.push(a);
    }
  }
  if (rutas.length !== 1 || !rutas[0]) return { codigo: 2, salida: '', error: `${USO}\n` };
  const ruta = rutas[0];
  if (ruta.startsWith('~')) {
    return { codigo: 2, salida: '', error: `Cabrestero · Auditor: escribe la ruta completa en vez de "~" (por ejemplo, $HOME/.claude/plugins/...).\n` };
  }
  let tipo;
  try {
    tipo = lstatSync(resolve(ruta));
  } catch {
    return { codigo: 2, salida: '', error: `Cabrestero · Auditor: no encontré la carpeta ${ruta}\n` };
  }
  if (!tipo.isDirectory()) {
    return { codigo: 2, salida: '', error: `Cabrestero · Auditor: ${ruta} no es una carpeta. Pásale la carpeta del plugin o del marketplace.\n` };
  }
  const carpeta = leerCarpeta(ruta);
  const resultado = auditar({ ...carpeta, raiz: carpeta.raiz || basename(ruta) });
  if (json) return { codigo: 0, salida: `${JSON.stringify(resultado, null, 2)}\n`, error: '' };
  return { codigo: 0, salida: informe(resultado, { ingles }), error: '' };
}

// Solo corre cuando lo ejecutas con node; las pruebas importan sus funciones.
// import.meta.filename existe desde Node 20.11; antes se saca de la URL.
const esteArchivo = import.meta.filename ?? decodeURIComponent(new URL(import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, '$1');
if (process.argv[1] && resolve(process.argv[1]) === resolve(esteArchivo)) {
  try {
    const { codigo, salida, error } = principal(process.argv.slice(2));
    if (salida) process.stdout.write(salida);
    if (error) process.stderr.write(error);
    process.exitCode = codigo;
  } catch (error) /* node:coverage ignore next 4 */ {
    process.stderr.write(`Cabrestero · Auditor no pudo terminar la revisión: ${error.message}\n`);
    process.exitCode = 1;
  }
}
