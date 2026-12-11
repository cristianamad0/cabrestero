// SPDX-FileCopyrightText: 2026 Cristian Amado
//
// SPDX-License-Identifier: MIT

// Cabrestero · Guardián — claves en lo que Claude escribe
//
// Busca, en el texto que Claude va a escribir en un archivo, claves reales
// con formatos conocidos: tokens de GitHub, llaves privadas, claves de
// producción de Stripe, Wompi o Mercado Pago, etc.
//
// Para no molestar con falsos positivos:
// - Solo reconoce formatos con un prefijo propio. No adivina por "entropía"
//   ni por nombres de variables.
// - No marca claves de prueba (sk_test_, prv_test_...) ni claves públicas
//   (pub_prod_ de Wompi, claves AIza de Google, que suelen ir en el frontend).
// - Ignora valores de ejemplo (EXAMPLE, xxxxxx, 00000000...).
//
// Nunca devuelve la clave completa: solo su prefijo y su largo, para que el
// mensaje del Guardián no la vuelva a mostrar.
//
// Este módulo es una función pura: no importa ningún módulo, no abre
// archivos, no usa la red y no lanza procesos.

// Cuánto texto revisa como máximo (5 millones de caracteres).
const MAXIMO = 5_000_000;

const hasta = (n) => (m) => m.slice(0, n);

const FORMATOS = [
  {
    // Solo si después del encabezado viene el contenido de la llave, también
    // escrito con "\n" dentro de un JSON. El encabezado solo (por ejemplo en
    // código que lee archivos PEM) no es un secreto.
    // Cada cabecera (Proc-Type: ..., DEK-Info: ...) termina en un salto de
    // línea obligatorio: así el valor y el separador no se pueden repartir los
    // mismos espacios y la expresión no retrocede de forma exponencial
    // (CodeQL js/redos).
    nombre: 'una llave privada',
    regex:
      /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----(?:\s|\\[rn])*(?:[A-Za-z-]+: [^\r\n\\]*(?:[\r\n]|\\[rn])(?:\s|\\[rn])*)*[A-Za-z0-9+/]{40,}/g,
    mostrar: (m) => m.slice(0, m.indexOf('-----', 5) + 5),
    encabezado: true,
  },
  { nombre: 'una clave de acceso de AWS', regex: /\b(?:AKIA|ASIA)[A-Z2-7]{16}\b/g, mostrar: hasta(4) },
  { nombre: 'un token de GitHub', regex: /\bgh[pousr]_[A-Za-z0-9]{36,255}\b/g, mostrar: hasta(4) },
  { nombre: 'un token de GitHub', regex: /\bgithub_pat_[A-Za-z0-9_]{50,255}\b/g, mostrar: hasta(11) },
  { nombre: 'un token de GitLab', regex: /\bglpat-[A-Za-z0-9_-]{20,}/g, mostrar: hasta(6) },
  { nombre: 'un token de Slack', regex: /\bxox[abposr]-[A-Za-z0-9-]{10,}/g, mostrar: hasta(5) },
  {
    nombre: 'un webhook de Slack',
    regex: /\bhooks\.slack\.com\/services\/T[A-Z0-9]+\/B[A-Z0-9]+\/[A-Za-z0-9]{20,}/g,
    mostrar: hasta('hooks.slack.com/services/'.length),
  },
  { nombre: 'una clave secreta de Stripe de producción', regex: /\b(?:sk|rk)_live_[A-Za-z0-9]{20,}/g, mostrar: hasta(8) },
  { nombre: 'una clave de OpenAI', regex: /\bsk-(?:proj|svcacct|admin)-[A-Za-z0-9_-]{20,}/g, mostrar: (m) => m.slice(0, m.indexOf('-', 3) + 1) },
  { nombre: 'una clave de OpenAI', regex: /\bsk-[A-Za-z0-9]{20}T3BlbkFJ[A-Za-z0-9]{20}\b/g, mostrar: hasta(3) },
  { nombre: 'una clave de Anthropic', regex: /\bsk-ant-[a-z]+\d{2}-[A-Za-z0-9_-]{20,}/g, mostrar: hasta(7) },
  { nombre: 'un token de npm', regex: /\bnpm_[A-Za-z0-9]{36}\b/g, mostrar: hasta(4) },
  { nombre: 'un token de PyPI', regex: /\bpypi-AgEIcHlwaS5vcmc[A-Za-z0-9_-]{50,}/g, mostrar: hasta(5) },
  { nombre: 'un token de Hugging Face', regex: /\bhf_[A-Za-z0-9]{34,}\b/g, mostrar: hasta(3) },
  { nombre: 'una clave de SendGrid', regex: /\bSG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}(?![A-Za-z0-9_-])/g, mostrar: hasta(3) },
  {
    nombre: 'un token de bot de Telegram',
    regex: /\b\d{8,10}:AA[A-Za-z0-9_-]{33}(?![A-Za-z0-9_-])/g,
    mostrar: (m) => m.slice(0, m.indexOf(':') + 3),
  },
  { nombre: 'una llave privada de Wompi de producción', regex: /\bprv_prod_[A-Za-z0-9]{16,}/g, mostrar: hasta(9) },
  {
    nombre: 'un secreto de Wompi de producción',
    regex: /\bprod_(?:events|integrity)_[A-Za-z0-9]{16,}/g,
    mostrar: (m) => m.slice(0, m.indexOf('_', 5) + 1),
  },
  {
    nombre: 'un access token de Mercado Pago',
    regex: /\bAPP_USR-\d{6,20}-\d{6}-[0-9a-fA-F]{20,64}-\d{4,15}\b/g,
    mostrar: hasta(8),
  },
];

/** Nombres de todos los formatos, para revisar que tengan traducción. */
export const NOMBRES_DE_FORMATOS = [...new Set(FORMATOS.map((f) => f.nombre))];

// Valores de documentación o de relleno, no claves reales. Las palabras van
// solo en minúsculas o en mayúsculas (EXAMPLE, como la clave de ejemplo de
// AWS): sin distinguir mayúsculas, una clave real al azar podría contener
// "Fake" o "dUmMy" y se pasaría por alto. Lo encontró el fuzzing.
const RELLENO = /example|EXAMPLE|sample|SAMPLE|dummy|DUMMY|fake|FAKE|placeholder|PLACEHOLDER|[xX]{6,}|0{8,}|\*{4,}/;

/** Si un texto con forma de clave es un valor de ejemplo o de relleno. */
export function esRelleno(clave) {
  return RELLENO.test(clave);
}

// Para ocultar claves en lo que se muestra (nombres de archivo, fragmentos
// de comando) se usan los mismos formatos sin exigir un límite de palabra:
// así también se oculta una clave pegada a otras letras ("xprv_prod_…").
// Ocultar de más en un nombre no hace daño; mostrar una clave, sí.
const FORMATOS_OCULTAR = FORMATOS.map((f) => ({
  ...f,
  regex: new RegExp(f.regex.source.replace(/^\\b/, '').replace(/\\b$/, ''), 'g'),
}));

/**
 * Devuelve el texto con cada clave reconocida cambiada por su muestra
 * ("ghp_…"), para poder mostrar nombres de archivo o fragmentos de
 * comando sin repetir una clave que venga dentro de ellos.
 */
export function ocultarClaves(texto) {
  if (typeof texto !== 'string' || texto.length === 0) return texto;
  let t = texto.length > MAXIMO ? texto.slice(0, MAXIMO) : texto;
  for (const formato of FORMATOS_OCULTAR) {
    // Aquí no se perdonan los valores de relleno: una clave real pegada a
    // "EXAMPLE" o a "xxxxxx" en un nombre también se oculta.
    t = t.replace(formato.regex, (clave) => (formato.encabezado ? formato.mostrar(clave) : `${formato.mostrar(clave)}…`));
  }
  return t;
}

/** Número de línea (desde 1) de una posición dentro del texto. */
function linea(texto, posicion) {
  let n = 1;
  for (let i = texto.indexOf('\n'); i !== -1 && i < posicion; i = texto.indexOf('\n', i + 1)) n++;
  return n;
}

/**
 * Busca claves reales en un texto.
 *
 * opciones.ignorar: texto que ya estaba en el archivo (old_string de Edit).
 * Una clave que ya estaba ahí no es nueva y no se vuelve a preguntar por ella.
 *
 * Devuelve null o { nombre, muestra, largo, linea, total }: la primera clave
 * (por posición), cómo mostrarla sin revelarla ("ghp_…"), su largo (null en
 * las llaves privadas, de las que solo se muestra el encabezado) y cuántas
 * encontró en total.
 */
export function buscarClave(texto, opciones = {}) {
  if (typeof texto !== 'string' || texto.length === 0) return null;
  const t = texto.length > MAXIMO ? texto.slice(0, MAXIMO) : texto;
  const ignorar = typeof opciones.ignorar === 'string' ? opciones.ignorar : '';

  const hallazgos = [];
  for (const formato of FORMATOS) {
    formato.regex.lastIndex = 0;
    for (const m of t.matchAll(formato.regex)) {
      const clave = m[0];
      if (RELLENO.test(clave)) continue;
      if (ignorar && ignorar.includes(clave)) continue;
      hallazgos.push({ formato, clave, posicion: m.index });
    }
  }
  if (hallazgos.length === 0) return null;

  hallazgos.sort((a, b) => a.posicion - b.posicion);
  const { formato, clave, posicion } = hallazgos[0];
  return {
    nombre: formato.nombre,
    // De una llave privada solo se muestra el encabezado, que no es secreto.
    muestra: formato.encabezado ? formato.mostrar(clave) : `${formato.mostrar(clave)}…`,
    largo: formato.encabezado ? null : clave.length,
    linea: linea(t, posicion),
    total: hallazgos.length,
  };
}
