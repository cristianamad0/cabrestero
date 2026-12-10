# Permisos de Cabrestero

Este archivo dice, pieza por pieza, qué hace Cabrestero en tu equipo. Si una versión cambia algo de lo que aparece aquí, el [CHANGELOG](CHANGELOG.md) lo anota en la sección **Permisos** de esa versión.

## Versión 0.1.0

| Pieza | Cuándo corre | Qué lee | Qué escribe | Qué ejecuta | Red |
| --- | --- | --- | --- | --- | --- |
| Guardián: `hooks/hooks.json`, `scripts/guardian.mjs` y `scripts/guardian-reglas.mjs` | Antes de cada `Read`, `Write`, `Edit`, `Grep`, `Bash` y `PowerShell` | Solo el JSON que Claude Code le pasa por la entrada estándar. No abre ningún archivo | Nada en disco. Su respuesta va a Claude Code por la salida estándar | `node scripts/guardian.mjs`, con un límite de 10 segundos. No lanza otros procesos | Ninguna |

### Qué recibe el Guardián

Claude Code le pasa a todo hook `PreToolUse` datos de la sesión, entre ellos `session_id`, `transcript_path`, `cwd`, `permission_mode`, `tool_name`, `tool_input` y `tool_use_id`. El Guardián solo usa `tool_name` y, dentro de `tool_input`, la ruta (`file_path` o `path`), el filtro `glob` de `Grep` o el `command` de `Bash` y `PowerShell`. Nunca abre `transcript_path` ni ningún otro archivo.

### Qué responde

- **Nada**, si la llamada no toca un archivo sensible. Claude Code sigue con su flujo normal.
- **`deny`** con el motivo, para `Read` y `Grep` sobre archivos sensibles. Claude Code bloquea la llamada y le muestra el motivo a Claude.
- **`ask`** con el motivo, para `Write`, `Edit`, `Bash` y `PowerShell`. Claude Code te muestra el motivo y te pide confirmación.
- **Un error en stderr y código de salida 1**, si la entrada no se puede leer. Claude Code deja pasar la llamada y muestra el aviso `hook failed`.

La lista completa de archivos sensibles está en el [README](README.md#el-guardián) y en `scripts/guardian-reglas.mjs`.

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
