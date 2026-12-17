# Arquitectura de Cabrestero

Cabrestero es un plugin de Claude Code. No se compila ni tiene dependencias: Claude Code lee sus archivos de configuración y ejecuta sus scripts con Node.js. Tiene dos módulos: el Guardián, que revisa cada acción delicada antes de que ocurra, y el Auditor, que revisa otro plugin antes de que lo instales. Este documento describe cada pieza y cómo fluye cada revisión. Lo que cada pieza puede leer, escribir y ejecutar está detallado en [PERMISOS.md](PERMISOS.md).

## Piezas

| Archivo | Qué es | Corre en tu equipo |
| --- | --- | --- |
| `.claude-plugin/plugin.json` | Manifiesto: nombre, versión, enlaces, las cinco opciones del plugin (`modo_estricto`, `revisar_claves`, `revisar_mensajes`, `mensajes_en_ingles`, `registro_local`) y `"network": { "hosts": [] }`, que declara que no se conecta a ningún servidor | No: Claude Code lo lee |
| `.claude-plugin/marketplace.json` | Marketplace propio, para instalar con `/plugin marketplace add cristianamad0/cabrestero` | No: Claude Code lo lee |
| `hooks/hooks.json` | Registra el Guardián en cuatro eventos: `PreToolUse` (antes de `Read`, `Write`, `Edit`, `MultiEdit`, `NotebookEdit`, `Grep`, `Bash` y `PowerShell`), `UserPromptSubmit` (cada mensaje que envías), y `PostToolUse` y `PostToolUseFailure` (después de esas herramientas, en segundo plano, solo para el registro local). En todos ejecuta `node scripts/guardian.mjs` con un límite de 10 segundos | No: Claude Code lo lee |
| `scripts/guardian.mjs` | Punto de entrada. Lee el JSON que Claude Code le pasa por la entrada estándar y las opciones desde variables de entorno, llama a las reglas y escribe la decisión por la salida estándar. Si el registro local está activo, le pasa la anotación a `registro.mjs` | Sí |
| `scripts/guardian-reglas.mjs` | Reglas: rutas de archivos con secretos, comandos que vuelcan variables de entorno, claves en lo que Claude escribe y en tus mensajes. También arma los avisos en español e inglés y el JSON de respuesta | Sí, como funciones puras |
| `scripts/claves.mjs` | Formatos de claves con prefijo propio (GitHub, AWS, Stripe, OpenAI, Anthropic, Slack, npm, Wompi, Mercado Pago, llaves privadas y otras), detección de valores de ejemplo y enmascarado. Lo usan los dos módulos | Sí, como funciones puras |
| `skills/auditar/SKILL.md` | Skill `/cabrestero:auditar`: le dice a Claude qué comando correr, que muestre el informe sin cambiarlo y que trate lo que cita del plugin revisado como datos | No: Claude la lee cuando la pides |
| `scripts/registro-reglas.mjs` | Reglas del registro local: arma cada línea solo con valores de listas cerradas (evento, herramienta, tipo de hallazgo) y el resumen en español o inglés | Sí, como funciones puras |
| `scripts/registro.mjs` | Registro local, apagado por defecto. Es el único archivo que escribe: crea su carpeta y agrega líneas a `guardian-registro.jsonl` en la carpeta de datos del plugin, sin seguir enlaces y hasta 1 MiB. También lee ese archivo para el resumen | Sí, si activas el registro |
| `skills/registro/SKILL.md` | Skill `/cabrestero:registro`: le dice a Claude qué comando correr para mostrar el resumen | No: Claude la lee cuando la pides |
| `scripts/auditor.mjs` | Punto de entrada del Auditor. Recorre la carpeta por niveles, sin seguir enlaces, lee el texto de cada archivo dentro de sus límites y reconoce programas compilados por sus primeros bytes. Abre archivos solo para leer | Sí, cuando lo pides |
| `scripts/auditor-reglas.mjs` | Reglas del Auditor: encuentra los componentes de cada plugin (manifiesto, marketplace, skills, comandos, agentes, hooks, mods, servidores MCP y LSP, monitores, `bin/`), aplica las reglas al código y a los comandos, y arma el informe en español o inglés | Sí, como funciones puras |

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
8. Si activaste el registro local, después de responder anota la pregunta, el bloqueo o el mensaje detenido. Cuando la herramienta termina, Claude Code vuelve a ejecutar el Guardián en segundo plano (`PostToolUse` o `PostToolUseFailure`): repite la misma revisión y, si era una acción por la que preguntó, anota `se-ejecuto` o `fallo` con el mismo identificador. Si no puede escribir, sigue sin error.

## Cómo fluye una revisión del Auditor

1. Pides `/cabrestero:auditar <carpeta>`. Claude carga la skill y te pide permiso para correr `node scripts/auditor.mjs --ingles <true|false> "<carpeta>"`.
2. `auditor.mjs` revisa que la ruta sea una carpeta y la recorre por niveles: primero la raíz, después cada subcarpeta, así el manifiesto y la configuración siempre se leen antes de llegar a un límite.
3. `auditar()` busca los plugins: un `.claude-plugin/plugin.json`, las entradas locales de un `.claude-plugin/marketplace.json` o las carpetas de componentes. Los plugins que un marketplace descarga de otro lugar solo se listan.
4. Para cada plugin lee su manifiesto y cada forma de declarar componentes (carpetas por defecto, rutas, objetos en línea y listas), arma el inventario y anota qué script corre cada hook, servidor o monitor.
5. Revisa cada archivo: texto invisible, claves escritas, órdenes dirigidas a Claude y, en el código, las reglas por línea. En JavaScript quita antes las expresiones regulares literales, y las reglas de construcciones como `eval(` no miran dentro de los textos: así un patrón de seguridad no cuenta como uso.
6. `informe()` arma el Markdown: resumen, qué trae, servidores declarados y encontrados, hallazgos por nivel (agrupados si se repiten) y los límites de la revisión. Todo lo que viene del plugin revisado pasa por `limpiar()`.

## Decisiones de diseño

- **Solo leer, y solo cuando lo pides.** El Auditor no es un hook: no corre solo. Lo que hace con el disco se limita a funciones de lectura, abre cada archivo en solo lectura y sin seguir enlaces, y el CI lo revisa.
- **El informe lo arma código, no la IA.** Un texto escondido en el plugin revisado no puede cambiar los hallazgos.
- **Funciones puras.** `guardian-reglas.mjs`, `auditor-reglas.mjs`, `registro-reglas.mjs` y `claves.mjs` solo reciben texto y devuelven un resultado. No importan módulos, no abren archivos, no usan la red y no lanzan procesos. `npm run verificar` lo revisa en cada cambio.
- **Formatos con prefijo, no entropía.** Solo se detectan claves con un formato reconocible, para no avisar por cualquier texto largo.
- **Preguntar antes que bloquear.** Por defecto decide la persona; el bloqueo es opcional.
- **Un registro que no puede guardar secretos.** El formato del registro local no tiene campos para rutas, comandos ni texto: no se filtran, sencillamente no hay dónde ponerlos. Y no dice "rechazaste", porque Claude Code no les avisa a los hooks cuando dices que no.
- **Avisos cortos y enmascarados.** Un aviso cabe en la ventana de permisos y muestra solo el comienzo y el largo de una clave.

## In English

Cabrestero is a Claude Code plugin with no build step and no dependencies. Claude Code reads `.claude-plugin/plugin.json` (manifest, five boolean options, empty network host list), `.claude-plugin/marketplace.json` and `hooks/hooks.json`, which runs `node scripts/guardian.mjs` on `PreToolUse` (Read, Write, Edit, MultiEdit, NotebookEdit, Grep, Bash, PowerShell) and `UserPromptSubmit`, and in the background on `PostToolUse` and `PostToolUseFailure` for the optional local log. `guardian.mjs` reads the hook JSON from stdin and options from environment variables, calls the pure functions in `guardian-reglas.mjs` (sensitive paths, environment dumps, keys in writes and messages, bilingual messages) and `claves.mjs` (prefixed key formats, placeholder detection, masking), and prints `ask`, `deny` or `block`, or nothing. If the local log (off by default) is on, `registro.mjs`, the only file that writes, appends one line per question, block, stopped message, run or failure to `guardian-registro.jsonl` in the plugin data folder, built only from closed lists (no paths, commands, text or keys), up to 1 MiB. The Auditor is not a hook: the `/cabrestero:auditar` skill asks Claude to run `node scripts/auditor.mjs`, which opens files only with read-only `node:fs` functions, opening each file once, read-only and without following links. It walks the folder breadth-first without following links, and the pure functions in `auditor-reglas.mjs` find each plugin's components, apply the rules and build the report, which code (not the AI) writes. On error it exits with code 1 and Claude Code lets the action through. Tests, CI and lint tooling never run when the plugin is used.
