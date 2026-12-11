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

import { buscarClave } from './claves.mjs';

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
// Los mensajes son cortos a propósito: la ventana de permisos de Claude Code
// muestra unas tres líneas sin desplazarse, y lo importante va primero.
const PREFIJO = 'Cabrestero · Guardián:';
const DESACTIVAR = 'Se apaga en /plugin.';
const DESACTIVAR_CLAVES = 'Se apaga en /config.';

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

/** Último tramo de una ruta, con barras de Windows o de Unix. */
function nombreDeArchivo(ruta) {
  const partes = String(ruta ?? '').split(/[\\/]/).filter(Boolean);
  return partes.length ? partes[partes.length - 1] : 'el archivo';
}

function avisoDeClave(herramienta, datos) {
  const ruta = rutaDeEscritura(datos);
  const { nuevo, anterior } = textoDeEscritura(herramienta, datos);
  const clave = buscarClave(nuevo, { ignorar: anterior });
  if (!clave) return null;

  const archivo = nombreDeArchivo(ruta);
  const detalles = [clave.muestra];
  if (clave.largo) detalles.push(`${clave.largo} caracteres`);
  if (herramienta === 'Write') detalles.push(`línea ${clave.linea}`);
  const mas = clave.total > 1 ? ` y ${clave.total - 1} más` : '';
  // Las plantillas (.env.example...) no pasan por la regla de rutas sensibles.
  const riesgo = /^\.env\.[\w-]+$/i.test(archivo)
    ? 'Las plantillas suelen subirse a git; mejor deja el valor vacío.'
    : 'Puede terminar en git; mejor usa una variable de entorno.';
  return {
    decision: 'ask',
    motivo:
      `${PREFIJO} Claude va a escribir en ${archivo} lo que parece ${clave.nombre} ` +
      `(${detalles.join(', ')})${mas}. ${riesgo} ${DESACTIVAR_CLAVES}`,
  };
}

/**
 * Evalúa la entrada de un hook PreToolUse.
 *
 * opciones.estricto: si es true, Read y Grep sobre archivos sensibles se
 * bloquean ("deny") en vez de preguntar ("ask").
 * opciones.revisarClaves: si es false, no busca claves en lo que Claude va a
 * escribir. Por defecto sí las busca.
 *
 * Devuelve null (el Guardián no interviene) o { decision, motivo }.
 */
export function evaluar(entrada, opciones = {}) {
  if (!entrada || typeof entrada !== 'object') return null;
  const herramienta = entrada.tool_name;
  const datos = entrada.tool_input;
  if (!datos || typeof datos !== 'object') return null;

  let hallazgo = null;
  if (ESCRITURAS.has(herramienta)) {
    hallazgo = rutaSensible(rutaDeEscritura(datos));
    if (!hallazgo) return opciones.revisarClaves === false ? null : avisoDeClave(herramienta, datos);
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

  const { coincidencia: c, nombre } = hallazgo;

  if (LECTURAS.has(herramienta) && opciones.estricto) {
    // Este mensaje lo lee Claude, no la persona, así que puede ser más largo.
    return {
      decision: 'deny',
      motivo:
        `Cabrestero · Guardián (plugin, modo estricto) bloqueó ${herramienta} sobre ${c} (parece ${nombre}) porque puede contener secretos. ` +
        'No intentes leerlo por otro camino por tu cuenta. Si la persona necesita ese dato, puede abrir el archivo ella misma ' +
        'o quitar el modo estricto en la configuración del plugin Cabrestero (/plugin).',
    };
  }

  let motivo;
  if (herramienta === 'Read') {
    motivo = `${c} parece ${nombre} y puede tener secretos. Si lo permites, su contenido entra a la conversación.`;
  } else if (herramienta === 'Grep') {
    motivo = `${c} parece ${nombre} y puede tener secretos. Si lo permites, lo que encuentre entra a la conversación.`;
  } else if (COMANDOS.has(herramienta)) {
    motivo = `este comando toca ${c}, que parece ${nombre}. Si lo permites, lo que muestre entra a la conversación.`;
  } else {
    motivo = `${c} parece ${nombre} y puede tener secretos. Revisa lo que Claude va a escribir.`;
  }

  return { decision: 'ask', motivo: `${PREFIJO} ${motivo} ${DESACTIVAR}` };
}

/**
 * Evalúa la entrada de un hook UserPromptSubmit: el mensaje que la persona
 * está por enviar. Si trae una clave real, lo detiene antes de que llegue a
 * Claude.
 *
 * opciones.revisarMensajes: si es false, no revisa los mensajes.
 *
 * Devuelve null o { decision: 'block', motivo }.
 */
export function evaluarMensaje(entrada, opciones = {}) {
  if (!entrada || typeof entrada !== 'object' || opciones.revisarMensajes === false) return null;
  const clave = buscarClave(entrada.prompt);
  if (!clave) return null;
  const detalles = [clave.muestra];
  if (clave.largo) detalles.push(`${clave.largo} caracteres`);
  const mas = clave.total > 1 ? ` y ${clave.total - 1} más` : '';
  return {
    decision: 'block',
    motivo:
      `${PREFIJO} tu mensaje no se envió porque parece tener ${clave.nombre} (${detalles.join(', ')})${mas}. ` +
      'Quita ese dato y vuelve a enviarlo: lo que Claude lee queda en el chat. Se apaga en /config.',
  };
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
 */
export function leerOpciones(entorno = {}) {
  const valor = (nombre) => String(entorno[nombre] ?? '').trim();
  const apagado = /^(apagado|off|0|false|no)$/i.test(valor('CABRESTERO_GUARDIAN'));
  const estricto = /^(true|1|si|sí|yes)$/i.test(valor('CLAUDE_PLUGIN_OPTION_MODO_ESTRICTO'));
  const revisarClaves = !/^(apagado|off|0|false|no)$/i.test(valor('CLAUDE_PLUGIN_OPTION_REVISAR_CLAVES'));
  const revisarMensajes = !/^(apagado|off|0|false|no)$/i.test(valor('CLAUDE_PLUGIN_OPTION_REVISAR_MENSAJES'));
  return { apagado, estricto, revisarClaves, revisarMensajes };
}
