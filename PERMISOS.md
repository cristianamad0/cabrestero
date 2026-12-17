# Permisos de Cabrestero

Este archivo dice, pieza por pieza, qué hace Cabrestero en tu equipo. Si una versión cambia algo de lo que aparece aquí, el [CHANGELOG](CHANGELOG.md) lo anota en la sección **Permisos** de esa versión.

## Versión 0.5.0

| Pieza | Cuándo corre | Qué lee | Qué escribe | Qué ejecuta | Red |
| --- | --- | --- | --- | --- | --- |
| Auditor: `skills/auditar/SKILL.md`, `scripts/auditor.mjs` y `scripts/auditor-reglas.mjs` | Solo cuando lo pides con `/cabrestero:auditar` y apruebas el comando que Claude va a correr | Los archivos de la carpeta que le pasas y nada fuera de ella. No sigue enlaces simbólicos ni lee `node_modules`, entornos de Python ni `.git` | Nada en disco. El informe sale por la salida estándar | `node scripts/auditor.mjs`, que corre Claude con tu permiso. Nunca ejecuta el plugin que revisa ni lanza otros procesos | Ninguna |
| Guardián: `hooks/hooks.json`, `scripts/guardian.mjs`, `scripts/guardian-reglas.mjs` y `scripts/claves.mjs` | Antes de cada `Read`, `Write`, `Edit`, `MultiEdit`, `NotebookEdit`, `Grep`, `Bash` y `PowerShell`, y cada vez que envías un mensaje | El JSON que Claude Code le pasa por la entrada estándar y cinco variables de entorno: `CABRESTERO_GUARDIAN`, `CLAUDE_PLUGIN_OPTION_MODO_ESTRICTO`, `CLAUDE_PLUGIN_OPTION_REVISAR_CLAVES`, `CLAUDE_PLUGIN_OPTION_REVISAR_MENSAJES` y `CLAUDE_PLUGIN_OPTION_MENSAJES_EN_INGLES`. No abre ningún archivo | Nada en disco. Su respuesta va a Claude Code por la salida estándar | `node scripts/guardian.mjs`, con un límite de 10 segundos. No lanza otros procesos | Ninguna |

### Qué recibe el Guardián

Claude Code le pasa a todo hook datos de la sesión, entre ellos `session_id`, `transcript_path`, `cwd`, `permission_mode`, `tool_name`, `tool_input` y `tool_use_id`. El Guardián solo usa `tool_name` y, dentro de `tool_input`, la ruta (`file_path`, `notebook_path` o `path`), el filtro `glob` de `Grep`, el `command` de `Bash` y `PowerShell`, y el texto que Claude va a escribir (`content` de `Write`, `old_string` y `new_string` de `Edit` y `MultiEdit`, `new_source` de `NotebookEdit`). Cuando envías un mensaje, usa el texto del mensaje (`prompt`). Nunca abre `transcript_path` ni ningún otro archivo.

El texto que Claude va a escribir y el de tus mensajes solo se revisan en memoria, mientras corre el hook: el Guardián no lo guarda, no lo envía y, si encuentra una clave, su mensaje muestra solo el comienzo y el largo. Revisa como máximo los primeros 5 millones de caracteres.

De las variables de entorno solo lee cinco:

- `CABRESTERO_GUARDIAN`: si vale `apagado` (u `off`, `0`, `false`, `no`), el Guardián no interviene.
- `CLAUDE_PLUGIN_OPTION_MODO_ESTRICTO`: Claude Code la llena con la opción **Modo estricto** del plugin.
- `CLAUDE_PLUGIN_OPTION_REVISAR_CLAVES`: Claude Code la llena con la opción **Revisar claves en lo que Claude escribe**. Si vale `false`, el Guardián no revisa el texto que Claude escribe.
- `CLAUDE_PLUGIN_OPTION_REVISAR_MENSAJES`: Claude Code la llena con la opción **Avisar si pegas una clave en el chat**. Si vale `false`, el Guardián no revisa tus mensajes.
- `CLAUDE_PLUGIN_OPTION_MENSAJES_EN_INGLES`: Claude Code la llena con la opción **Mensajes en inglés**. Si vale `true`, los avisos salen en inglés.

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

Claude Code guarda estas opciones en tu `settings.json`, en `pluginConfigs`. Cabrestero no las guarda en ningún otro lado.

### Lo que no hace

- No envía datos fuera de tu equipo y no guarda registros.
- No cambia tu configuración de Claude Code.
- No instala dependencias: el plugin no tiene dependencias.

### Qué lee el Auditor

El Auditor es la única pieza de Cabrestero que abre archivos, y solo para leerlos:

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

- Lee `scripts/guardian.mjs`, `scripts/guardian-reglas.mjs` y `scripts/claves.mjs`: no importan ningún módulo de Node, solo se importan entre ellos. `scripts/auditor-reglas.mjs` tampoco, y `scripts/auditor.mjs` solo importa funciones de lectura de `node:fs` y `node:path`, y el CI revisa que cada `openSync` abra en solo lectura.
- Corre `node .github/scripts/verificar-sin-red.mjs`: falla si el código del plugin importa algo más, usa `fetch` o menciona una dirección web, si una skill se da permisos o corre comandos al cargarse, o si un archivo del plugin trae texto invisible.
- Corre el Auditor sobre Cabrestero mismo: `node scripts/auditor.mjs .`.
- Corre `claude plugin validate .` para ver los componentes que Claude Code va a cargar.
