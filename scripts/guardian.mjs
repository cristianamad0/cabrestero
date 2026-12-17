// SPDX-FileCopyrightText: 2026 Cristian Amado
//
// SPDX-License-Identifier: MIT

// Cabrestero · Guardián — hook PreToolUse
//
// Claude Code ejecuta este script antes de cada Read, Write, Edit, MultiEdit,
// NotebookEdit, Grep, Bash y PowerShell, y le pasa por stdin un JSON con la
// herramienta y su entrada (ruta, comando o texto que Claude va a escribir).
// También lo ejecuta cuando envías un mensaje, con el texto del mensaje.
//
// - Si tu mensaje trae una clave real, responde "block": el mensaje no llega
//   a Claude y ves el motivo.
//
// - Si la llamada toca un archivo que suele tener secretos, un comando puede
//   mostrar variables de entorno con secretos, o Claude va a escribir una
//   clave real en un archivo, responde por stdout con "ask": Claude Code te
//   muestra el motivo y tú decides si sigue.
// - En modo estricto, Read y Grep sobre esos archivos se bloquean ("deny").
// - Si no hay nada que revisar, termina sin imprimir nada y Claude Code
//   sigue con su flujo normal.
// - Si algo falla, escribe el error en stderr y sale con código 1: Claude Code
//   muestra el aviso "hook failed" y deja pasar la llamada.
//
// Si activas el registro local (opción "registro_local"), también corre
// después de cada una de esas herramientas (PostToolUse y
// PostToolUseFailure, en segundo plano) para anotar si una acción por la que
// preguntó se ejecutó. Ahí no responde nada.
//
// Lee seis variables de entorno: CABRESTERO_GUARDIAN (apagado para
// desactivarlo), CLAUDE_PLUGIN_OPTION_MODO_ESTRICTO,
// CLAUDE_PLUGIN_OPTION_REVISAR_CLAVES, CLAUDE_PLUGIN_OPTION_REVISAR_MENSAJES,
// CLAUDE_PLUGIN_OPTION_MENSAJES_EN_INGLES y CLAUDE_PLUGIN_OPTION_REGISTRO_LOCAL
// (las opciones del plugin). Con el registro activo lee además
// CLAUDE_PLUGIN_DATA, la carpeta de datos del plugin.
//
// No usa la red y no lanza procesos. Con el registro apagado no abre ningún
// archivo: solo lee stdin y escribe stdout o stderr. Con el registro activo,
// scripts/registro.mjs agrega una línea a un solo archivo (ver ese script).

import { evaluar, evaluarMensaje, leerOpciones, salidaHook, salidaMensaje } from './guardian-reglas.mjs';
import { anotacionDe, lineaDeRegistro } from './registro-reglas.mjs';
import { anotar } from './registro.mjs';

async function leerEntrada() {
  const partes = [];
  for await (const parte of process.stdin) partes.push(parte);
  return Buffer.concat(partes).toString('utf8');
}

const DESPUES = new Set(['PostToolUse', 'PostToolUseFailure']);

try {
  const texto = await leerEntrada();
  const opciones = leerOpciones(process.env);
  const entrada = JSON.parse(texto);
  const evento = entrada?.hook_event_name;
  let resultado = null;
  let salida = null;
  if (!opciones.apagado) {
    if (evento === 'UserPromptSubmit') {
      resultado = evaluarMensaje(entrada, opciones);
      if (resultado) salida = salidaMensaje(resultado);
    } else if (DESPUES.has(evento)) {
      // Después de que la herramienta corrió no hay nada que decidir: solo se
      // repite la revisión para saber si era una acción por la que preguntó.
      if (opciones.registro) resultado = evaluar(entrada, opciones);
    } else {
      resultado = evaluar(entrada, opciones);
      if (resultado) salida = salidaHook(resultado);
    }
  }
  if (salida) process.stdout.write(JSON.stringify(salida));
  if (opciones.registro && resultado) {
    anotar(process.env.CLAUDE_PLUGIN_DATA, lineaDeRegistro(anotacionDe(entrada, resultado), new Date()));
  }
  process.exitCode = 0;
} catch (error) {
  process.stderr.write(`Cabrestero · Guardián no pudo revisar esta llamada: ${error.message}\n`);
  process.exitCode = 1;
}
