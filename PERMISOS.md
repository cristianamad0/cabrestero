# Permisos de Cabrestero

Este archivo dice, pieza por pieza, qué hace Cabrestero en tu equipo. Si una versión cambia algo de lo que aparece aquí, el [CHANGELOG](CHANGELOG.md) lo anota en la sección **Permisos** de esa versión.

## Versión 0.6.0

| Pieza | Cuándo corre | Qué lee | Qué escribe | Qué ejecuta | Red |
| --- | --- | --- | --- | --- | --- |
| Auditor: `skills/auditar/SKILL.md`, `scripts/auditor.mjs` y `scripts/auditor-reglas.mjs` | Solo cuando lo pides con `/cabrestero:auditar` y apruebas el comando que Claude va a correr | Los archivos de la carpeta que le pasas y nada fuera de ella. No sigue enlaces simbólicos ni lee `node_modules`, entornos de Python ni `.git` | Nada en disco. El informe sale por la salida estándar | `node scripts/auditor.mjs`, que corre Claude con tu permiso. Nunca ejecuta el plugin que revisa ni lanza otros procesos | Ninguna |
| Guardián: `hooks/hooks.json`, `scripts/guardian.mjs`, `scripts/guardian-reglas.mjs` y `scripts/claves.mjs` | Antes de cada `Read`, `Write`, `Edit`, `MultiEdit`, `NotebookEdit`, `Grep`, `Bash` y `PowerShell`, y cada vez que envías un mensaje. También después de esas herramientas (`PostToolUse` y `PostToolUseFailure`), en segundo plano: ahí no responde nada y solo hace algo si activaste el registro local | El JSON que Claude Code le pasa por la entrada estándar y seis variables de entorno: `CABRESTERO_GUARDIAN`, `CLAUDE_PLUGIN_OPTION_MODO_ESTRICTO`, `CLAUDE_PLUGIN_OPTION_REVISAR_CLAVES`, `CLAUDE_PLUGIN_OPTION_REVISAR_MENSAJES`, `CLAUDE_PLUGIN_OPTION_MENSAJES_EN_INGLES` y `CLAUDE_PLUGIN_OPTION_REGISTRO_LOCAL`. Con el registro local activo, también `CLAUDE_PLUGIN_DATA`. No abre ningún archivo | Nada en disco, salvo el registro local si lo activas (fila siguiente). Su respuesta va a Claude Code por la salida estándar | `node scripts/guardian.mjs`, con un límite de 10 segundos. No lanza otros procesos | Ninguna |
| Registro local (opcional, apagado por defecto): `scripts/registro.mjs`, `scripts/registro-reglas.mjs` y `skills/registro/SKILL.md` | Cuando el Guardián pregunta, bloquea o detiene un mensaje, y cuando corre una acción por la que preguntó. El resumen, solo cuando lo pides con `/cabrestero:registro` y apruebas el comando | Para el resumen, su propio archivo, en solo lectura y sin seguir enlaces | Agrega una línea al final de un solo archivo: `guardian-registro.jsonl` en la carpeta de datos del plugin (`~/.claude/plugins/data/cabrestero-cabrestero/`), con permisos 0600. Crea esa carpeta si no existe. Nunca borra, renombra ni reemplaza archivos, y deja de anotar cuando el archivo llega a 1 MiB | Nada aparte del Guardián. El resumen es `node scripts/registro.mjs`, que corre Claude con tu permiso | Ninguna |

### Qué recibe el Guardián

Claude Code le pasa a todo hook datos de la sesión, entre ellos `session_id`, `transcript_path`, `cwd`, `permission_mode`, `tool_name`, `tool_input` y `tool_use_id`. El Guardián solo usa `tool_name` y, dentro de `tool_input`, la ruta (`file_path`, `notebook_path` o `path`), el filtro `glob` de `Grep`, el `command` de `Bash` y `PowerShell`, y el texto que Claude va a escribir (`content` de `Write`, `old_string` y `new_string` de `Edit` y `MultiEdit`, `new_source` de `NotebookEdit`). Cuando envías un mensaje, usa el texto del mensaje (`prompt`). Nunca abre `transcript_path` ni ningún otro archivo.

El texto que Claude va a escribir y el de tus mensajes solo se revisan en memoria, mientras corre el hook: el Guardián no lo guarda, no lo envía y, si encuentra una clave, su mensaje muestra solo el comienzo y el largo. Revisa como máximo los primeros 5 millones de caracteres.

De las variables de entorno solo lee seis:

- `CABRESTERO_GUARDIAN`: si vale `apagado` (u `off`, `0`, `false`, `no`), el Guardián no interviene.
- `CLAUDE_PLUGIN_OPTION_MODO_ESTRICTO`: Claude Code la llena con la opción **Modo estricto** del plugin.
- `CLAUDE_PLUGIN_OPTION_REVISAR_CLAVES`: Claude Code la llena con la opción **Revisar claves en lo que Claude escribe**. Si vale `false`, el Guardián no revisa el texto que Claude escribe.
- `CLAUDE_PLUGIN_OPTION_REVISAR_MENSAJES`: Claude Code la llena con la opción **Avisar si pegas una clave en el chat**. Si vale `false`, el Guardián no revisa tus mensajes.
- `CLAUDE_PLUGIN_OPTION_MENSAJES_EN_INGLES`: Claude Code la llena con la opción **Mensajes en inglés**. Si vale `true`, los avisos salen en inglés.
- `CLAUDE_PLUGIN_OPTION_REGISTRO_LOCAL`: Claude Code la llena con la opción **Registro local del Guardián**. Si vale `true`, el Guardián anota en el registro local. Solo entonces lee también `CLAUDE_PLUGIN_DATA`, la carpeta de datos que Claude Code le da al plugin.

No lee el valor de ninguna otra variable. Cuando revisa un comando como `echo $API_KEY`, mira el texto del comando, no el valor de la variable.

### Qué responde

- **Nada**, si la llamada no toca nada sensible. Claude Code sigue con su flujo normal.
- **`ask`** con el motivo, cuando la llamada toca un archivo sensible, el comando puede volcar variables de entorno con secretos o Claude va a escribir una clave real en un archivo. Claude Code te muestra el motivo y tú decides si sigue.
- **`block`** con el motivo, cuando un mensaje tuyo trae una clave real. Claude Code no se lo envía a Claude y te muestra el motivo, sin repetir el mensaje.
- **`deny`** con el motivo, solo en modo estricto y solo para `Read` y `Grep` sobre archivos sensibles. Claude Code bloquea la llamada y le muestra el motivo a Claude.
- **Un error en stderr y código de salida 1**, si la entrada no se puede leer. Claude Code deja pasar la llamada y muestra el aviso `hook failed`.

La lista completa de archivos, comandos y formatos de claves está en el [README](README.md#el-guardián), en `scripts/guardian-reglas.mjs` y en `scripts/claves.mjs`.

### Opciones del plugin

| Opción | Tipo | Por defecto | Qué cambia |
| --- | --- | --- | --- |
| `modo_estricto` | Sí o no | No | `Read` y `Grep` sobre archivos sensibles se bloquean en vez de preguntar |
| `revisar_claves` | Sí o no | Sí | Si la apagas, el Guardián no revisa el texto que Claude escribe |
| `revisar_mensajes` | Sí o no | Sí | Si la apagas, el Guardián no revisa tus mensajes |
| `mensajes_en_ingles` | Sí o no | No | Los avisos salen en inglés |
| `registro_local` | Sí o no | No | El Guardián anota en tu equipo qué revisó y si la acción se ejecutó. Ver [Qué guarda el registro local](#qué-guarda-el-registro-local) |

Claude Code guarda estas opciones en tu `settings.json`, en `pluginConfigs`. Cabrestero no las guarda en ningún otro lado.

### Lo que no hace

- No envía datos fuera de tu equipo. Solo guarda un registro si activas la opción `registro_local`, y solo en tu equipo.
- No cambia tu configuración de Claude Code.
- No instala dependencias: el plugin no tiene dependencias.

### Qué guarda el registro local

Está apagado por defecto. Si lo activas, cada línea del archivo es un objeto JSON con estos campos y nada más:

| Campo | Qué guarda | Valores posibles |
| --- | --- | --- |
| `v` | Versión del formato | `1` |
| `fecha` | Fecha y hora, en UTC | ISO 8601 |
| `evento` | Qué pasó | `pregunta`, `bloqueo`, `mensaje-detenido`, `se-ejecuto`, `fallo` |
| `herramienta` | Qué herramienta de Claude | `Read`, `Write`, `Edit`, `MultiEdit`, `NotebookEdit`, `Grep`, `Bash`, `PowerShell` o `mensaje` |
| `tipo` | Qué encontró | Un nombre de la lista cerrada de `scripts/guardian-reglas.mjs` o de `scripts/claves.mjs` (por ejemplo "un archivo de variables de entorno" o "un token de GitHub"), u `otro` |
| `id` | El identificador de la llamada que da Claude Code, para unir una pregunta con su ejecución | Letras, números, `_` y `-` |

- No hay ningún campo para una ruta, un comando, el texto de un archivo, tu mensaje ni una clave, así que no pueden quedar guardados. Una prueba arma llamadas con rutas, comandos y claves reales de formato y revisa que ninguna aparezca en el archivo (`test/registro.test.mjs`).
- Claude Code no les avisa a los hooks cuando rechazas un permiso. Por eso el registro no dice "rechazaste": una pregunta sin `se-ejecuto` ni `fallo` puede ser un no, una interrupción o una sesión cerrada.
- La respuesta del Guardián es la misma con el registro activo o apagado, y si el archivo no se puede escribir, el Guardián sigue sin error. Las pruebas lo comparan.
- El hook que anota después de una herramienta corre en segundo plano (`"async": true`), así que no demora la sesión. Con el registro apagado igual arranca, lee su entrada y termina sin hacer nada.
- `/cabrestero:registro` muestra un resumen: cuántas preguntas, cuántas se ejecutaron y cuántas por tipo. Ese resumen entra a tu conversación con Claude, como cualquier salida de un comando. Trae solo cifras, tipos, fechas y la ruta del archivo.
- Para borrarlo, borra el archivo. Claude Code borra toda la carpeta de datos cuando desinstalas el plugin, salvo que uses `--keep-data`.

### Qué lee el Auditor

El Auditor solo abre archivos para leerlos:

- Solo corre cuando tú lo pides. La skill le dice a Claude qué comando correr, y Claude Code te pide permiso antes. La skill no se da permisos sin preguntar (`allowed-tools`) ni corre comandos al cargarse.
- De `node:fs` solo usa funciones que leen: `readdirSync`, `lstatSync` y `readlinkSync` para recorrer la carpeta, y `openSync` (en solo lectura y sin seguir enlaces), `fstatSync`, `readFileSync` y `closeSync` para leer cada archivo. De `node:path`, funciones para armar rutas. No usa nada que escriba, borre o cambie archivos.
- Cada archivo se abre una sola vez y se revisa y se lee por ese mismo descriptor: si alguien lo cambiara mientras tanto por un enlace a otro archivo, el Auditor no leería el otro archivo.
- Solo lee dentro de la carpeta que le pasas. Un enlace simbólico no se sigue: si apunta fuera de la carpeta, el informe lo dice sin abrirlo.
- No lee `node_modules`, `.venv`, `venv`, `site-packages` ni `bower_components`: solo cuenta cuántos paquetes hay. No entra a `.git`.
- Lee como máximo 10 000 archivos, 8 MB por archivo y 64 MB en total. Lo que pase de ahí aparece en el informe como no revisado.
- Lo que lee se revisa en memoria mientras corre y no se guarda. Si encuentra una clave, el informe muestra solo su comienzo y su largo.
- No lee ninguna variable de entorno ni ninguna opción, salvo el idioma del informe, que la skill le pasa como argumento (`--ingles`).

### Archivos que no corren en tu equipo

Al instalar el plugin se descarga el repositorio completo, así que `test/` y `.github/` también llegan a tu equipo. Claude Code no los ejecuta: solo corren en el CI de GitHub.

### Cómo verificarlo

- Lee `scripts/guardian-reglas.mjs`, `scripts/claves.mjs`, `scripts/auditor-reglas.mjs` y `scripts/registro-reglas.mjs`: no importan ningún módulo de Node, solo se importan entre ellos. `scripts/guardian.mjs` solo importa esos archivos y `scripts/registro.mjs`. `scripts/auditor.mjs` solo importa funciones de lectura de `node:fs` y `node:path`, y cada `openSync` abre en solo lectura. `scripts/registro.mjs` solo importa de `node:fs` `mkdirSync`, `openSync`, `fstatSync`, `writeSync`, `readFileSync`, `closeSync` y las constantes, y cada `openSync` abre en solo lectura o para agregar al final. El CI revisa todo eso en cada cambio.
- Corre `node .github/scripts/verificar-sin-red.mjs`: falla si el código del plugin importa algo más, si el registro abre un archivo de otra forma, si un hook de después de una herramienta no va en segundo plano, usa `fetch` o menciona una dirección web, si una skill se da permisos o corre comandos al cargarse, o si un archivo del plugin trae texto invisible.
- Corre el Auditor sobre Cabrestero mismo: `node scripts/auditor.mjs .`.
- Corre `claude plugin validate .` para ver los componentes que Claude Code va a cargar.
