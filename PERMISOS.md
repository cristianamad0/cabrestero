# Permisos de Cabrestero

Este archivo dice, pieza por pieza, qué hace Cabrestero en tu equipo. Si una versión cambia algo de lo que aparece aquí, el [CHANGELOG](CHANGELOG.md) lo anota en la sección **Permisos** de esa versión.

## Versión 0.4.1

| Pieza | Cuándo corre | Qué lee | Qué escribe | Qué ejecuta | Red |
| --- | --- | --- | --- | --- | --- |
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

### Archivos que no corren en tu equipo

Al instalar el plugin se descarga el repositorio completo, así que `test/` y `.github/` también llegan a tu equipo. Claude Code no los ejecuta: solo corren en el CI de GitHub.

### Cómo verificarlo

- Lee `scripts/guardian.mjs`, `scripts/guardian-reglas.mjs` y `scripts/claves.mjs`: no importan ningún módulo de Node, solo se importan entre ellos.
- Corre `node .github/scripts/verificar-sin-red.mjs`: falla si el código del plugin importa algo, usa `fetch` o menciona una dirección web.
- Corre `claude plugin validate .` para ver los componentes que Claude Code va a cargar.
