// Cabrestero · Guardián — hook PreToolUse
//
// Claude Code ejecuta este script antes de cada Read, Write, Edit, Grep,
// Bash y PowerShell, y le pasa por stdin un JSON con la herramienta y su
// entrada (ruta o comando).
//
// - Si la llamada toca un archivo que suele tener secretos, responde por
//   stdout con la decisión en el formato oficial: "deny" (bloquea) o "ask"
//   (te pide confirmación).
// - Si no, termina sin imprimir nada y Claude Code sigue con su flujo normal.
// - Si algo falla, escribe el error en stderr y sale con código 1: Claude Code
//   muestra el aviso "hook failed" y deja pasar la llamada.
//
// No importa ningún módulo, no abre archivos, no usa la red y no lanza
// procesos. Solo lee stdin y escribe stdout o stderr.

import { evaluar, salidaHook } from './guardian-reglas.mjs';

async function leerEntrada() {
  const partes = [];
  for await (const parte of process.stdin) partes.push(parte);
  return Buffer.concat(partes).toString('utf8');
}

try {
  const texto = await leerEntrada();
  const resultado = evaluar(JSON.parse(texto));
  if (resultado) process.stdout.write(JSON.stringify(salidaHook(resultado)));
  process.exitCode = 0;
} catch (error) {
  process.stderr.write(`Cabrestero · Guardián no pudo revisar esta llamada: ${error.message}\n`);
  process.exitCode = 1;
}
