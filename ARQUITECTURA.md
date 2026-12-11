# Arquitectura de Cabrestero

Cabrestero es un plugin de Claude Code. No se compila ni tiene dependencias: Claude Code lee sus archivos de configuración y ejecuta sus scripts con Node.js. Este documento describe cada pieza y cómo fluye una revisión. Lo que cada pieza puede leer, escribir y ejecutar está detallado en [PERMISOS.md](PERMISOS.md).

## Piezas

| Archivo | Qué es | Corre en tu equipo |
| --- | --- | --- |
| `.claude-plugin/plugin.json` | Manifiesto: nombre, versión, enlaces, las cuatro opciones del plugin (`modo_estricto`, `revisar_claves`, `revisar_mensajes`, `mensajes_en_ingles`) y `"network": { "hosts": [] }`, que declara que no se conecta a ningún servidor | No: Claude Code lo lee |
| `.claude-plugin/marketplace.json` | Marketplace propio, para instalar con `/plugin marketplace add cristianamad0/cabrestero` | No: Claude Code lo lee |
| `hooks/hooks.json` | Registra el Guardián en dos eventos: `PreToolUse` (antes de `Read`, `Write`, `Edit`, `MultiEdit`, `NotebookEdit`, `Grep`, `Bash` y `PowerShell`) y `UserPromptSubmit` (cada mensaje que envías). En ambos ejecuta `node scripts/guardian.mjs` con un límite de 10 segundos | No: Claude Code lo lee |
| `scripts/guardian.mjs` | Punto de entrada. Lee el JSON que Claude Code le pasa por la entrada estándar y las opciones desde variables de entorno, llama a las reglas y escribe la decisión por la salida estándar. Es el único archivo que toca la entrada y la salida | Sí |
| `scripts/guardian-reglas.mjs` | Reglas: rutas de archivos con secretos, comandos que vuelcan variables de entorno, claves en lo que Claude escribe y en tus mensajes. También arma los avisos en español e inglés y el JSON de respuesta | Sí, como funciones puras |
| `scripts/claves.mjs` | Formatos de claves con prefijo propio (GitHub, AWS, Stripe, OpenAI, Anthropic, Slack, npm, Wompi, Mercado Pago, llaves privadas y otras), detección de valores de ejemplo y enmascarado | Sí, como funciones puras |

Todo lo demás es para desarrollar y nunca corre cuando usas el plugin: `test/` (pruebas y fuzzing), `.github/workflows/` (CI, CodeQL y Scorecard), `.github/validar/` (ESLint y Claude Code fijados por hash) y `.github/scripts/verificar-sin-red.mjs`.

## Cómo fluye una revisión

1. Claude Code va a usar una herramienta, o tú envías un mensaje.
2. Claude Code ejecuta `node scripts/guardian.mjs` y le pasa un JSON con el evento, la herramienta y su entrada: la ruta, el comando, el texto que Claude va a escribir o tu mensaje.
3. `guardian.mjs` lee las opciones desde `CABRESTERO_GUARDIAN` y las variables `CLAUDE_PLUGIN_OPTION_*`. Si el Guardián está apagado, termina sin responder.
4. Según el evento, llama a `evaluar` (herramientas) o a `evaluarMensaje` (mensajes) de `guardian-reglas.mjs`:
   - `Read` y `Grep`: revisa la ruta y el patrón contra las reglas de archivos con secretos.
   - `Bash` y `PowerShell`: revisa si el comando nombra uno de esos archivos o puede volcar variables de entorno.
   - `Write`, `Edit`, `MultiEdit` y `NotebookEdit`: revisa la ruta y, si no es sensible, busca con `claves.mjs` una clave real en el texto que se va a escribir.
   - Mensaje: busca con `claves.mjs` una clave real en el texto.
5. Si no hay hallazgos, termina sin imprimir nada y Claude Code sigue normal.
6. Si hay un hallazgo, arma un aviso de máximo 240 caracteres que nunca muestra la clave completa, y responde con una decisión: `ask` (Claude Code te pregunta), `deny` (modo estricto en `Read` y `Grep`) o `block` (tu mensaje no llega a Claude).
7. Si algo falla, escribe el error en la salida de errores y sale con código 1. Claude Code muestra `hook failed` y deja pasar la acción: un error nunca te deja sin poder trabajar.

## Decisiones de diseño

- **Funciones puras.** `guardian-reglas.mjs` y `claves.mjs` solo reciben texto y devuelven un resultado. No importan módulos, no abren archivos, no usan la red y no lanzan procesos. `npm run verificar` lo revisa en cada cambio.
- **Formatos con prefijo, no entropía.** Solo se detectan claves con un formato reconocible, para no avisar por cualquier texto largo.
- **Preguntar antes que bloquear.** Por defecto decide la persona; el bloqueo es opcional.
- **Avisos cortos y enmascarados.** Un aviso cabe en la ventana de permisos y muestra solo el comienzo y el largo de una clave.

## In English

Cabrestero is a Claude Code plugin with no build step and no dependencies. Claude Code reads `.claude-plugin/plugin.json` (manifest, four boolean options, empty network host list), `.claude-plugin/marketplace.json` and `hooks/hooks.json`, which runs `node scripts/guardian.mjs` on `PreToolUse` (Read, Write, Edit, MultiEdit, NotebookEdit, Grep, Bash, PowerShell) and `UserPromptSubmit`. `guardian.mjs` reads the hook JSON from stdin and options from environment variables, calls the pure functions in `guardian-reglas.mjs` (sensitive paths, environment dumps, keys in writes and messages, bilingual messages) and `claves.mjs` (prefixed key formats, placeholder detection, masking), and prints `ask`, `deny` or `block`, or nothing. On error it exits with code 1 and Claude Code lets the action through. Tests, CI and lint tooling never run when the plugin is used.
