# Cambios

Todos los cambios importantes de Cabrestero quedan en este archivo. El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el proyecto usa [versionado semántico](https://semver.org/lang/es/).

Cada versión tiene una sección **Permisos** que dice qué cambió en lo que el plugin lee, escribe o ejecuta en tu equipo.

## [0.2.0] - 2026-12-10

### Cambiado

- **El Guardián ahora pregunta en vez de bloquear.** Antes de que Claude lea o busque en un archivo sensible te muestra el motivo y tú decides si sigue. En la primera prueba real, el mensaje de bloqueo hacía que Claude se negara incluso cuando la persona se lo pedía.
- Cada mensaje dice que viene del plugin Cabrestero y cómo desactivarlo.

### Agregado

- **Modo estricto** opcional (`modo_estricto`): bloquea `Read` y `Grep` sobre archivos sensibles, como en la versión 0.1.0.
- El Guardián pregunta antes de comandos que pueden volcar variables de entorno con secretos: `printenv` y `env` sin argumentos, `export -p`, `docker compose config`, `Get-ChildItem env:` y variables con `KEY`, `TOKEN`, `SECRET`, `PASSWORD`, `AUTH` o `CREDENTIAL` en el nombre.
- Interruptor por sesión: `CABRESTERO_GUARDIAN=apagado`.
- El README documenta que los secretos que ya están en la conversación quedan fuera del alcance de cualquier hook.
- Pruebas con Node 26 en el CI.

### Permisos

- **Nuevo:** el Guardián lee dos variables de entorno, `CABRESTERO_GUARDIAN` y `CLAUDE_PLUGIN_OPTION_MODO_ESTRICTO`. Sigue sin abrir archivos, sin escribir en disco, sin lanzar procesos y sin usar la red.
- **Nuevo:** opción del plugin `modo_estricto`, que Claude Code guarda en tu `settings.json`.

## [0.1.0] - 2026-12-10

### Agregado

- **Guardián:** hook `PreToolUse` que bloquea `Read` y `Grep` sobre archivos sensibles (`.env`, llaves privadas, certificados y carpetas de credenciales) y pide confirmación para `Write`, `Edit`, `Bash` y `PowerShell`.
- Marketplace propio, `cabrestero`, para instalar el plugin con `/plugin`.

### Permisos

- **Nuevo:** antes de cada `Read`, `Write`, `Edit`, `Grep`, `Bash` y `PowerShell`, Claude Code ejecuta `node scripts/guardian.mjs`. El script lee solo la entrada del hook; no abre archivos, no escribe en disco, no lanza procesos y no usa la red.
