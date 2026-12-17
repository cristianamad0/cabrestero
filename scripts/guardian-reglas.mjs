// SPDX-FileCopyrightText: 2026 Cristian Amado
//
// SPDX-License-Identifier: MIT

// Cabrestero · Guardián — reglas
//
// Decide si una llamada de herramienta toca un archivo que suele tener
// secretos (.env, llaves privadas, carpetas de credenciales), si un comando
// puede mostrar variables de entorno con secretos, o si Claude va a escribir
// una clave real dentro de un archivo (ver claves.mjs).
//
// Este módulo es una función pura: solo importa claves.mjs, del propio
// plugin; no abre archivos, no usa la red y no lanza procesos. Solo mira el
// texto de la ruta, del comando o de lo que Claude va a escribir, tal como
// Claude Code se lo pasa.

import { buscarClave, ocultarClaves } from './claves.mjs';

// Plantillas que se suben al repositorio y no tienen secretos.
const PLANTILLAS = new Set(['example', 'sample', 'template', 'dist', 'defaults']);

// Fin de un "token" dentro de una ruta o un comando.
const FIN = String.raw`(?=$|[\/\s'"\x60)(|&;<>,*?\]])`;

const REGLAS = [
  {
    nombre: 'un archivo de variables de entorno',
    // .env, .env.local, .env.production... pero no process.env ni foo.env
    // dentro de un comando (para eso está la regla de rutas).
    regex: /(?<![\w$])\.env(?:\.[\w-]+)*(?![\w])/g,
    excepcion: (texto) => {
      const sufijo = texto.slice('.env.'.length);
      return texto.startsWith('.env.') && PLANTILLAS.has(sufijo);
    },
  },
  {
    nombre: 'una llave privada SSH',
    regex: /(?<![\w])id_(?:rsa|dsa|ecdsa|ed25519)(?:_sk)?(?![\w.])/g,
  },
  {
    nombre: 'una carpeta de llaves o credenciales',
    regex: new RegExp(String.raw`(?<![\w.])\.(?:ssh|gnupg|aws|azure|kube)` + FIN, 'g'),
  },
  {
    nombre: 'credenciales de la nube o de GitHub CLI',
    regex: new RegExp(String.raw`\.config\/(?:gcloud|gh)` + FIN, 'g'),
  },
  {
    nombre: 'credenciales de Docker',
    regex: /\.docker\/config\.json/g,
  },
  {
    nombre: 'un archivo de credenciales',
    regex: /(?<![\w.])(?:\.envrc|\.git-credentials|\.netrc|_netrc|\.pgpass|\.npmrc|\.pypirc|credentials\.json)(?![\w.-])/g,
  },
  {
    nombre: 'una llave o un certificado',
    regex: /(?<![\w.-])[\w.-]*[\w-]\.(?:pem|key|p12|pfx|jks|keystore|ppk)(?![\w.-])/g,
  },
];

/** Nombres de todo lo que reconocen las reglas de este archivo. */
export const NOMBRES_DE_REGLAS = [
  ...REGLAS.map((r) => r.nombre),
  'un volcado de variables de entorno',
  'una variable de entorno con un secreto',
];

// Nombres de variables de entorno que suelen guardar secretos. Se revisa cada
// parte del nombre separada por "_": API_KEY y GITHUB_TOKEN sí, pero
// GIT_AUTHOR_NAME, KEYCLOAK_URL o PWD no.
const PARTES_SECRETAS = new Set(['auth', 'credential', 'credentials', 'pass', 'passphrase', 'private']);
function esVariableSecreta(nombre) {
  return nombre
    .split('_')
    .some((parte) => PARTES_SECRETAS.has(parte) || /(?:key|token|secret|secrets|password|passwd)$/.test(parte));
}

// Comandos que vuelcan variables de entorno. Muchas herramientas cargan el
// .env en el entorno, así que mostrar todas las variables puede mostrar los
// secretos sin nombrar el archivo.
const VOLCADOS = [
  // printenv o env sin argumentos (env VAR=1 comando no vuelca nada).
  /(?<![\w.-])(?:printenv|env)(?=\s*(?:$|[|;&>)]))/,
  /(?<![\w.-])export\s+-p(?![\w])/,
  /(?<![\w.-])docker(?:\s+|-)compose\b[^|;&]*\bconfig\b/,
  // PowerShell: Get-ChildItem env:, dir env:, ls env:, gci env:
  /(?<![\w.-])(?:get-childitem|gci|dir|ls)\s+env:(?![\w])/,
  /\[(?:system\.)?environment\]::getenvironmentvariables\(/,
];

/** Pasa a minúsculas y cambia las barras de Windows por "/". */
export function normalizar(texto) {
  return String(texto).replace(/\\/g, '/').toLowerCase();
}

/**
 * Busca en el texto algo que parezca un archivo con secretos.
 * Devuelve { nombre, coincidencia } o null.
 */
export function buscarSensible(texto) {
  const t = normalizar(texto);
  for (const regla of REGLAS) {
    regla.regex.lastIndex = 0;
    for (const m of t.matchAll(regla.regex)) {
      const coincidencia = m[0];
      if (regla.excepcion && regla.excepcion(coincidencia)) continue;
      return { nombre: regla.nombre, coincidencia };
    }
  }
  return null;
}

/**
 * Como buscarSensible, pero para una ruta de archivo: además reconoce
 * nombres que terminan en .env (por ejemplo produccion.env).
 */
export function rutaSensible(ruta) {
  if (typeof ruta !== 'string' || ruta.length === 0) return null;
  const encontrada = buscarSensible(ruta);
  if (encontrada) return encontrada;
  const base = normalizar(ruta).split('/').pop();
  if (/^[^.][^/]*\.env$/.test(base)) return { nombre: 'un archivo de variables de entorno', coincidencia: base };
  return null;
}

/**
 * Busca en un comando algo que pueda mostrar variables de entorno con
 * secretos: printenv, env, docker compose config, $GITHUB_TOKEN...
 */
export function buscarVariables(comando) {
  const t = normalizar(comando);
  for (const regex of VOLCADOS) {
    const m = t.match(regex);
    if (m) return { nombre: 'un volcado de variables de entorno', coincidencia: m[0].trim() };
  }
  for (const m of t.matchAll(/\$(?:env:)?\{?([a-z_][a-z0-9_]*)\}?/g)) {
    if (esVariableSecreta(m[1])) return { nombre: 'una variable de entorno con un secreto', coincidencia: m[0] };
  }
  for (const m of t.matchAll(/(?<![\w.-])printenv\s+([a-z_][a-z0-9_]*)/g)) {
    if (esVariableSecreta(m[1])) return { nombre: 'una variable de entorno con un secreto', coincidencia: m[0] };
  }
  return null;
}

const COMANDOS = new Set(['Bash', 'PowerShell']);
const LECTURAS = new Set(['Read', 'Grep']);
// MultiEdit solo existe en algunas versiones de Claude Code.
const ESCRITURAS = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit']);

// Nombres en inglés de lo que el Guardián reconoce (reglas de este archivo y
// formatos de claves.mjs). Una prueba falla si a alguno le falta traducción.
export const NOMBRES_EN = {
  'un archivo de variables de entorno': 'an environment variables file',
  'una llave privada SSH': 'a private SSH key',
  'una carpeta de llaves o credenciales': 'a keys or credentials folder',
  'credenciales de la nube o de GitHub CLI': 'cloud or GitHub CLI credentials',
  'credenciales de Docker': 'Docker credentials',
  'un archivo de credenciales': 'a credentials file',
  'una llave o un certificado': 'a key or certificate',
  'un volcado de variables de entorno': 'an environment variables dump',
  'una variable de entorno con un secreto': 'an environment variable with a secret',
  'una llave privada': 'a private key',
  'una clave de acceso de AWS': 'an AWS access key',
  'un token de GitHub': 'a GitHub token',
  'un token de GitLab': 'a GitLab token',
  'un token de Slack': 'a Slack token',
  'un webhook de Slack': 'a Slack webhook',
  'una clave secreta de Stripe de producción': 'a live Stripe secret key',
  'una clave de OpenAI': 'an OpenAI key',
  'una clave de Anthropic': 'an Anthropic key',
  'un token de npm': 'an npm token',
  'un token de PyPI': 'a PyPI token',
  'un token de Hugging Face': 'a Hugging Face token',
  'una clave de SendGrid': 'a SendGrid key',
  'un token de bot de Telegram': 'a Telegram bot token',
  'una llave privada de Wompi de producción': 'a Wompi production private key',
  'un secreto de Wompi de producción': 'a Wompi production secret',
  'un access token de Mercado Pago': 'a Mercado Pago access token',
};

// Textos de los avisos, en español (por defecto) y en inglés.
//
// Los que ve la persona son cortos a propósito: la ventana de permisos de
// Claude Code muestra unas tres líneas sin desplazarse, y lo importante va
// primero. El de modo estricto lo lee Claude, así que puede ser más largo.
const TEXTOS = {
  es: {
    nombre: (n) => n,
    detalles: (c, herramienta) => {
      const d = [c.muestra];
      if (c.largo) d.push(`${c.largo} caracteres`);
      if (herramienta === 'Write') d.push(`línea ${c.linea}`);
      return `(${d.join(', ')})${c.total > 1 ? ` y ${c.total - 1} más` : ''}`;
    },
    leer: (c, n) =>
      `Cabrestero · Guardián: ${c} parece ${n} y puede tener secretos. Si lo permites, su contenido entra a la conversación. Se apaga en /plugin.`,
    buscar: (c, n) =>
      `Cabrestero · Guardián: ${c} parece ${n} y puede tener secretos. Si lo permites, lo que encuentre entra a la conversación. Se apaga en /plugin.`,
    comando: (c, n) =>
      `Cabrestero · Guardián: este comando toca ${c}, que parece ${n}. Si lo permites, lo que muestre entra a la conversación. Se apaga en /plugin.`,
    escribir: (c, n) =>
      `Cabrestero · Guardián: ${c} parece ${n} y puede tener secretos. Revisa lo que Claude va a escribir. Se apaga en /plugin.`,
    clave: (archivo, n, d, plantilla) =>
      `Cabrestero · Guardián: Claude va a escribir en ${archivo} lo que parece ${n} ${d}. ` +
      (plantilla
        ? 'Las plantillas suelen subirse a git; mejor deja el valor vacío.'
        : 'Puede terminar en git; mejor usa una variable de entorno.') +
      ' Se apaga en /config.',
    mensaje: (n, d) =>
      `Cabrestero · Guardián: tu mensaje no se envió porque parece tener ${n} ${d}. ` +
      'Quita ese dato y vuelve a enviarlo: lo que Claude lee queda en el chat. Se apaga en /config.',
    estricto: (herramienta, c, n) =>
      `Cabrestero · Guardián (plugin, modo estricto) bloqueó ${herramienta} sobre ${c} (parece ${n}) porque puede contener secretos. ` +
      'No intentes leerlo por otro camino por tu cuenta. Si la persona necesita ese dato, puede abrir el archivo ella misma ' +
      'o quitar el modo estricto en la configuración del plugin Cabrestero (/plugin).',
  },
  en: {
    nombre: (n) => NOMBRES_EN[n] ?? n,
    detalles: (c, herramienta) => {
      const d = [c.muestra];
      if (c.largo) d.push(`${c.largo} characters`);
      if (herramienta === 'Write') d.push(`line ${c.linea}`);
      return `(${d.join(', ')})${c.total > 1 ? ` and ${c.total - 1} more` : ''}`;
    },
    leer: (c, n) =>
      `Cabrestero · Guardian: ${c} looks like ${n} and may hold secrets. If you allow it, its contents enter the conversation. Turn it off in /plugin.`,
    buscar: (c, n) =>
      `Cabrestero · Guardian: ${c} looks like ${n} and may hold secrets. If you allow it, whatever it finds enters the conversation. Turn it off in /plugin.`,
    comando: (c, n) =>
      `Cabrestero · Guardian: this command touches ${c}, which looks like ${n}. If you allow it, whatever it shows enters the conversation. Turn it off in /plugin.`,
    escribir: (c, n) =>
      `Cabrestero · Guardian: ${c} looks like ${n} and may hold secrets. Check what Claude is about to write. Turn it off in /plugin.`,
    clave: (archivo, n, d, plantilla) =>
      `Cabrestero · Guardian: Claude is about to write what looks like ${n} to ${archivo} ${d}. ` +
      (plantilla
        ? 'Templates usually get committed to git; leave the value empty.'
        : 'It could end up in git; use an environment variable instead.') +
      ' Turn it off in /config.',
    mensaje: (n, d) =>
      `Cabrestero · Guardian: your message was not sent because it seems to contain ${n} ${d}. ` +
      'Remove it and send again: whatever Claude reads stays in the chat. Turn it off in /config.',
    estricto: (herramienta, c, n) =>
      `Cabrestero · Guardian (plugin, strict mode) blocked ${herramienta} on ${c} (looks like ${n}) because it may contain secrets. ` +
      'Do not try to read it another way on your own. If the person needs that data, they can open the file themselves ' +
      'or turn off strict mode in the Cabrestero plugin settings (/plugin).',
  },
};
const textos = (opciones) => (opciones.ingles ? TEXTOS.en : TEXTOS.es);

/** Ruta del archivo que una herramienta de escritura va a cambiar. */
function rutaDeEscritura(datos) {
  return typeof datos.file_path === 'string' ? datos.file_path : datos.notebook_path;
}

/**
 * Texto nuevo que una herramienta de escritura va a dejar en el archivo, y
 * el texto que reemplaza (para no preguntar por claves que ya estaban).
 */
function textoDeEscritura(herramienta, datos) {
  const texto = (v) => (typeof v === 'string' ? v : '');
  if (herramienta === 'Write') return { nuevo: texto(datos.content), anterior: '' };
  if (herramienta === 'Edit') return { nuevo: texto(datos.new_string), anterior: texto(datos.old_string) };
  if (herramienta === 'NotebookEdit') return { nuevo: texto(datos.new_source), anterior: '' };
  const cambios = Array.isArray(datos.edits) ? datos.edits.filter((e) => e && typeof e === 'object') : [];
  return {
    nuevo: cambios.map((e) => texto(e.new_string)).join('\n'),
    anterior: cambios.map((e) => texto(e.old_string)).join('\n'),
  };
}

/**
 * Un nombre de archivo o un fragmento de comando listo para un aviso: sin
 * claves (si trae una, se ve solo su comienzo) y de 40 caracteres como
 * máximo, para que el aviso siga cabiendo en la ventana de permisos.
 */
function paraMostrar(texto, maximo = 40) {
  const t = ocultarClaves(String(texto ?? ''));
  return t.length > maximo ? `${t.slice(0, maximo - 1)}…` : t;
}

/** Último tramo de una ruta, con barras de Windows o de Unix. */
function nombreDeArchivo(ruta) {
  const partes = String(ruta ?? '').split(/[\\/]/).filter(Boolean);
  return partes.length ? partes[partes.length - 1] : 'el archivo';
}

function avisoDeClave(herramienta, datos, opciones) {
  const ruta = rutaDeEscritura(datos);
  const { nuevo, anterior } = textoDeEscritura(herramienta, datos);
  const clave = buscarClave(nuevo, { ignorar: anterior });
  if (!clave) return null;

  const t = textos(opciones);
  const nombre = nombreDeArchivo(ruta);
  // Las plantillas (.env.example...) no pasan por la regla de rutas sensibles.
  const plantilla = /^\.env\.[\w-]+$/i.test(nombre);
  return {
    decision: 'ask',
    motivo: t.clave(paraMostrar(nombre), t.nombre(clave.nombre), t.detalles(clave, herramienta), plantilla),
    tipo: clave.nombre,
  };
}

/**
 * Evalúa la entrada de un hook PreToolUse.
 *
 * opciones.estricto: si es true, Read y Grep sobre archivos sensibles se
 * bloquean ("deny") en vez de preguntar ("ask").
 * opciones.revisarClaves: si es false, no busca claves en lo que Claude va a
 * escribir. Por defecto sí las busca.
 * opciones.ingles: si es true, los avisos salen en inglés.
 *
 * Devuelve null (el Guardián no interviene) o { decision, motivo, tipo }.
 * tipo es el nombre del hallazgo, siempre de NOMBRES_DE_REGLAS o de
 * NOMBRES_DE_FORMATOS: el registro local guarda solo eso, nunca la ruta,
 * el comando ni el texto.
 */
export function evaluar(entrada, opciones = {}) {
  if (!entrada || typeof entrada !== 'object') return null;
  const herramienta = entrada.tool_name;
  const datos = entrada.tool_input;
  if (!datos || typeof datos !== 'object') return null;

  let hallazgo;
  if (ESCRITURAS.has(herramienta)) {
    hallazgo = rutaSensible(rutaDeEscritura(datos));
    if (!hallazgo) return opciones.revisarClaves === false ? null : avisoDeClave(herramienta, datos, opciones);
  } else if (herramienta === 'Read') {
    hallazgo = rutaSensible(datos.file_path);
  } else if (herramienta === 'Grep') {
    hallazgo = rutaSensible(datos.path) || (datos.glob ? buscarSensible(datos.glob) : null);
  } else if (COMANDOS.has(herramienta) && typeof datos.command === 'string') {
    hallazgo = buscarSensible(datos.command) || buscarVariables(datos.command);
  } else {
    return null;
  }
  if (!hallazgo) return null;

  const t = textos(opciones);
  const c = paraMostrar(hallazgo.coincidencia);
  const n = t.nombre(hallazgo.nombre);

  if (LECTURAS.has(herramienta) && opciones.estricto) {
    return { decision: 'deny', motivo: t.estricto(herramienta, c, n), tipo: hallazgo.nombre };
  }

  let motivo;
  if (herramienta === 'Read') motivo = t.leer(c, n);
  else if (herramienta === 'Grep') motivo = t.buscar(c, n);
  else if (COMANDOS.has(herramienta)) motivo = t.comando(c, n);
  else motivo = t.escribir(c, n);
  return { decision: 'ask', motivo, tipo: hallazgo.nombre };
}

/**
 * Evalúa la entrada de un hook UserPromptSubmit: el mensaje que la persona
 * está por enviar. Si trae una clave real, lo detiene antes de que llegue a
 * Claude.
 *
 * opciones.revisarMensajes: si es false, no revisa los mensajes.
 * opciones.ingles: si es true, el aviso sale en inglés.
 *
 * Devuelve null o { decision: 'block', motivo, tipo }.
 */
export function evaluarMensaje(entrada, opciones = {}) {
  if (!entrada || typeof entrada !== 'object' || opciones.revisarMensajes === false) return null;
  const clave = buscarClave(entrada.prompt);
  if (!clave) return null;
  const t = textos(opciones);
  return { decision: 'block', motivo: t.mensaje(t.nombre(clave.nombre), t.detalles(clave)), tipo: clave.nombre };
}

/** Arma el JSON que Claude Code espera de un hook UserPromptSubmit. */
export function salidaMensaje(resultado) {
  return {
    decision: resultado.decision,
    reason: resultado.motivo,
    // Sin esto, Claude Code repetiría el mensaje completo, con la clave, debajo del aviso.
    hookSpecificOutput: { hookEventName: 'UserPromptSubmit', suppressOriginalPrompt: true },
  };
}

/** Arma el JSON que Claude Code espera de un hook PreToolUse. */
export function salidaHook(resultado) {
  return {
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: resultado.decision,
      permissionDecisionReason: resultado.motivo,
    },
  };
}

/**
 * Lee la configuración desde las variables de entorno del hook.
 * - CABRESTERO_GUARDIAN=apagado (u off, 0, false): el Guardián no interviene.
 * - CLAUDE_PLUGIN_OPTION_MODO_ESTRICTO=true: modo estricto, la opción
 *   "modo_estricto" que Claude Code guarda al configurar el plugin.
 * - CLAUDE_PLUGIN_OPTION_REVISAR_CLAVES=false: no buscar claves en lo que
 *   Claude escribe (la opción "revisar_claves"). Sin valor, sí las busca.
 * - CLAUDE_PLUGIN_OPTION_REVISAR_MENSAJES=false: no revisar si tus mensajes
 *   traen una clave (la opción "revisar_mensajes"). Sin valor, sí los revisa.
 * - CLAUDE_PLUGIN_OPTION_MENSAJES_EN_INGLES=true: avisos en inglés (la opción
 *   "mensajes_en_ingles").
 * - CLAUDE_PLUGIN_OPTION_REGISTRO_LOCAL=true: anotar en el registro local
 *   (la opción "registro_local"). Sin valor, no se anota nada.
 */
export function leerOpciones(entorno = {}) {
  const valor = (nombre) => String(entorno[nombre] ?? '').trim();
  const apagado = /^(apagado|off|0|false|no)$/i.test(valor('CABRESTERO_GUARDIAN'));
  const estricto = /^(true|1|si|sí|yes)$/i.test(valor('CLAUDE_PLUGIN_OPTION_MODO_ESTRICTO'));
  const revisarClaves = !/^(apagado|off|0|false|no)$/i.test(valor('CLAUDE_PLUGIN_OPTION_REVISAR_CLAVES'));
  const revisarMensajes = !/^(apagado|off|0|false|no)$/i.test(valor('CLAUDE_PLUGIN_OPTION_REVISAR_MENSAJES'));
  const ingles = /^(true|1|si|sí|yes)$/i.test(valor('CLAUDE_PLUGIN_OPTION_MENSAJES_EN_INGLES'));
  const registro = /^(true|1|si|sí|yes)$/i.test(valor('CLAUDE_PLUGIN_OPTION_REGISTRO_LOCAL'));
  return { apagado, estricto, revisarClaves, revisarMensajes, ingles, registro };
}
