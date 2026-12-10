// Cabrestero · Guardián — reglas
//
// Decide si una llamada de herramienta toca un archivo que suele tener
// secretos (.env, llaves privadas, carpetas de credenciales) o si un comando
// puede mostrar variables de entorno con secretos.
//
// Este módulo es una función pura: no importa ningún módulo, no abre
// archivos, no usa la red y no lanza procesos. Solo mira el texto de la
// ruta o del comando que Claude Code le pasa.

// Plantillas que se suben al repositorio y no tienen secretos.
const PLANTILLAS = new Set(['example', 'sample', 'template', 'dist', 'defaults']);

// Fin de un "token" dentro de una ruta o un comando.
const FIN = String.raw`(?=$|[\/\s'"\x60)(|&;<>,*?\]])`;

const REGLAS = [
  {
    nombre: 'un archivo .env',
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
  if (/^[^.][^/]*\.env$/.test(base)) return { nombre: 'un archivo .env', coincidencia: base };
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
const DESACTIVAR = 'Para apagarlo, desactiva el plugin Cabrestero en /plugin.';

/**
 * Evalúa la entrada de un hook PreToolUse.
 *
 * opciones.estricto: si es true, Read y Grep sobre archivos sensibles se
 * bloquean ("deny") en vez de preguntar ("ask").
 *
 * Devuelve null (el Guardián no interviene) o { decision, motivo }.
 */
export function evaluar(entrada, opciones = {}) {
  if (!entrada || typeof entrada !== 'object') return null;
  const herramienta = entrada.tool_name;
  const datos = entrada.tool_input;
  if (!datos || typeof datos !== 'object') return null;

  let hallazgo = null;
  if (herramienta === 'Read' || herramienta === 'Write' || herramienta === 'Edit') {
    hallazgo = rutaSensible(datos.file_path);
  } else if (herramienta === 'Grep') {
    hallazgo = rutaSensible(datos.path) || (datos.glob ? buscarSensible(datos.glob) : null);
  } else if (COMANDOS.has(herramienta) && typeof datos.command === 'string') {
    hallazgo = buscarSensible(datos.command) || buscarVariables(datos.command);
  } else {
    return null;
  }
  if (!hallazgo) return null;

  const que = `${hallazgo.coincidencia} (parece ${hallazgo.nombre})`;

  if (LECTURAS.has(herramienta) && opciones.estricto) {
    return {
      decision: 'deny',
      motivo:
        `Cabrestero · Guardián (plugin, modo estricto) bloqueó ${herramienta} sobre ${que} porque puede contener secretos. ` +
        'No intentes leerlo por otro camino por tu cuenta. Si la persona necesita ese dato, puede abrir el archivo ella misma ' +
        'o quitar el modo estricto en la configuración del plugin Cabrestero (/plugin).',
    };
  }

  let accion;
  if (herramienta === 'Read') accion = `Claude quiere leer ${que}`;
  else if (herramienta === 'Grep') accion = `Claude quiere buscar dentro de ${que}`;
  else if (COMANDOS.has(herramienta)) accion = `Este comando toca ${que}`;
  else accion = `Claude quiere escribir en ${que}`;

  const consecuencia =
    herramienta === 'Write' || herramienta === 'Edit'
      ? 'Puede contener secretos.'
      : 'Puede contener secretos y, si lo permites, el resultado entra a la conversación.';

  return {
    decision: 'ask',
    motivo: `Cabrestero · Guardián (plugin): ${accion}. ${consecuencia} ¿Lo permites? ${DESACTIVAR}`,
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
 */
export function leerOpciones(entorno = {}) {
  const apagado = /^(apagado|off|0|false|no)$/i.test(String(entorno.CABRESTERO_GUARDIAN ?? '').trim());
  const estricto = /^(true|1|si|sí|yes)$/i.test(String(entorno.CLAUDE_PLUGIN_OPTION_MODO_ESTRICTO ?? '').trim());
  return { apagado, estricto };
}
