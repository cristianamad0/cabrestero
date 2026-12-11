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
// Lee cinco variables de entorno: CABRESTERO_GUARDIAN (apagado para
// desactivarlo), CLAUDE_PLUGIN_OPTION_MODO_ESTRICTO,
// CLAUDE_PLUGIN_OPTION_REVISAR_CLAVES, CLAUDE_PLUGIN_OPTION_REVISAR_MENSAJES
// y CLAUDE_PLUGIN_OPTION_MENSAJES_EN_INGLES (las opciones del plugin).
//
// No importa ningún módulo de Node, no abre archivos, no usa la red y no
// lanza procesos. Solo lee stdin y escribe stdout o stderr.

import { evaluar, evaluarMensaje, leerOpciones, salidaHook, salidaMensaje } from './guardian-reglas.mjs';

async function leerEntrada() {
  const partes = [];
  for await (const parte of process.stdin) partes.push(parte);
  return Buffer.concat(partes).toString('utf8');
}

try {
  const texto = await leerEntrada();
  const opciones = leerOpciones(process.env);
  const entrada = JSON.parse(texto);
  let salida = null;
  if (!opciones.apagado) {
    if (entrada?.hook_event_name === 'UserPromptSubmit') {
      const resultado = evaluarMensaje(entrada, opciones);
      if (resultado) salida = salidaMensaje(resultado);
    } else {
      const resultado = evaluar(entrada, opciones);
      if (resultado) salida = salidaHook(resultado);
    }
  }
  if (salida) process.stdout.write(JSON.stringify(salida));
  process.exitCode = 0;
} catch (error) {
  process.stderr.write(`Cabrestero · Guardián no pudo revisar esta llamada: ${error.message}\n`);
  process.exitCode = 1;
}
