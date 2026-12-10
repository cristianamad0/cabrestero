# Permisos de Cabrestero

Este archivo dice, pieza por pieza, qué hace Cabrestero en tu equipo. Si una versión cambia algo de lo que aparece aquí, el [CHANGELOG](CHANGELOG.md) lo anota en la sección **Permisos** de esa versión.

## Versión 0.2.0

| Pieza | Cuándo corre | Qué lee | Qué escribe | Qué ejecuta | Red |
| --- | --- | --- | --- | --- | --- |
| Guardián: `hooks/hooks.json`, `scripts/guardian.mjs` y `scripts/guardian-reglas.mjs` | Antes de cada `Read`, `Write`, `Edit`, `Grep`, `Bash` y `PowerShell` | El JSON que Claude Code le pasa por la entrada estándar y dos variables de entorno: `CABRESTERO_GUARDIAN` y `CLAUDE_PLUGIN_OPTION_MODO_ESTRICTO`. No abre ningún archivo | Nada en disco. Su respuesta va a Claude Code por la salida estándar | `node scripts/guardian.mjs`, con un límite de 10 segundos. No lanza otros procesos | Ninguna |

### Qué recibe el Guardián

Claude Code le pasa a todo hook `PreToolUse` datos de la sesión, entre ellos `session_id`, `transcript_path`, `cwd`, `permission_mode`, `tool_name`, `tool_input` y `tool_use_id`. El Guardián solo usa `tool_name` y, dentro de `tool_input`, la ruta (`file_path` o `path`), el filtro `glob` de `Grep` o el `command` de `Bash` y `PowerShell`. Nunca abre `transcript_path` ni ningún otro archivo.

De las variables de entorno solo lee dos:

- `CABRESTERO_GUARDIAN`: si vale `apagado` (u `off`, `0`, `false`, `no`), el Guardián no interviene.
- `CLAUDE_PLUGIN_OPTION_MODO_ESTRICTO`: Claude Code la llena con la opción **Modo estricto** del plugin.

No lee el valor de ninguna otra variable. Cuando revisa un comando como `echo $API_KEY`, mira el texto del comando, no el valor de la variable.

### Qué responde

- **Nada**, si la llamada no toca nada sensible. Claude Code sigue con su flujo normal.
- **`ask`** con el motivo, cuando la llamada toca un archivo sensible o el comando puede volcar variables de entorno con secretos. Claude Code te muestra el motivo y tú decides si sigue.
- **`deny`** con el motivo, solo en modo estricto y solo para `Read` y `Grep` sobre archivos sensibles. Claude Code bloquea la llamada y le muestra el motivo a Claude.
- **Un error en stderr y código de salida 1**, si la entrada no se puede leer. Claude Code deja pasar la llamada y muestra el aviso `hook failed`.

La lista completa de archivos y comandos sensibles está en el [README](README.md#el-guardián) y en `scripts/guardian-reglas.mjs`.

### Opción del plugin

| Opción | Tipo | Por defecto | Qué cambia |
| --- | --- | --- | --- |
| `modo_estricto` | Sí o no | No | `Read` y `Grep` sobre archivos sensibles se bloquean en vez de preguntar |

Claude Code guarda esta opción en tu `settings.json`, en `pluginConfigs`. Cabrestero no la guarda en ningún otro lado.

### Lo que no hace

- No envía datos fuera de tu equipo y no guarda registros.
- No cambia tu configuración de Claude Code.
- No instala dependencias: el plugin no tiene dependencias.

### Archivos que no corren en tu equipo

Al instalar el plugin se descarga el repositorio completo, así que `test/` y `.github/` también llegan a tu equipo. Claude Code no los ejecuta: solo corren en el CI de GitHub.

### Cómo verificarlo

- Lee `scripts/guardian.mjs` y `scripts/guardian-reglas.mjs`: no importan ningún módulo de Node.
- Corre `node .github/scripts/verificar-sin-red.mjs`: falla si el código del plugin importa algo, usa `fetch` o menciona una dirección web.
- Corre `claude plugin validate .` para ver los componentes que Claude Code va a cargar.
