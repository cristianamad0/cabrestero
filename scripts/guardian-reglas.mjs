// Cabrestero · Guardián — reglas
//
// Decide si una llamada de herramienta toca un archivo que suele tener
// secretos (.env, llaves privadas, carpetas de credenciales).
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
      const coincidencia = m[0].replace(/^[^.\w]+/, '');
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

/** Qué hace el Guardián con cada herramienta. */
const ACCION = {
  Read: 'deny',
  Grep: 'deny',
  Write: 'ask',
  Edit: 'ask',
  Bash: 'ask',
  PowerShell: 'ask',
};

/**
 * Evalúa la entrada de un hook PreToolUse.
 * Devuelve null (el Guardián no interviene) o { decision, motivo }.
 */
export function evaluar(entrada) {
  if (!entrada || typeof entrada !== 'object') return null;
  const herramienta = entrada.tool_name;
  const datos = entrada.tool_input;
  const accion = ACCION[herramienta];
  if (!accion || !datos || typeof datos !== 'object') return null;

  let hallazgo = null;
  if (herramienta === 'Read' || herramienta === 'Write' || herramienta === 'Edit') {
    hallazgo = rutaSensible(datos.file_path);
  } else if (herramienta === 'Grep') {
    hallazgo = rutaSensible(datos.path) || (datos.glob ? buscarSensible(datos.glob) : null);
  } else if (typeof datos.command === 'string') {
    hallazgo = buscarSensible(datos.command);
  }
  if (!hallazgo) return null;

  const que = `${hallazgo.coincidencia} (parece ${hallazgo.nombre})`;
  if (accion === 'deny') {
    return {
      decision: 'deny',
      motivo:
        `Cabrestero · Guardián bloqueó ${herramienta} sobre ${que} porque puede contener secretos. ` +
        'No intentes leerlo por otro camino. Si necesitas un dato que no sea secreto, ' +
        'como el nombre de una variable, pídele a la persona que lo escriba en el chat.',
    };
  }
  const tipo = herramienta === 'Bash' || herramienta === 'PowerShell' ? 'Este comando' : 'Esta edición';
  return {
    decision: 'ask',
    motivo: `Cabrestero · Guardián: ${tipo} toca ${que}, que puede contener secretos. ¿Lo permites?`,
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
