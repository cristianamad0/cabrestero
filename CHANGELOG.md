# Cambios

Todos los cambios importantes de Cabrestero quedan en este archivo. El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el proyecto usa [versionado semántico](https://semver.org/lang/es/).

Cada versión tiene una sección **Permisos** que dice qué cambió en lo que el plugin lee, escribe o ejecuta en tu equipo.

## [0.1.0] - Sin publicar

### Agregado

- **Guardián:** hook `PreToolUse` que bloquea `Read` y `Grep` sobre archivos sensibles (`.env`, llaves privadas, certificados y carpetas de credenciales) y pide confirmación para `Write`, `Edit`, `Bash` y `PowerShell`.
- Marketplace propio, `cabrestero`, para instalar el plugin con `/plugin`.

### Permisos

- **Nuevo:** antes de cada `Read`, `Write`, `Edit`, `Grep`, `Bash` y `PowerShell`, Claude Code ejecuta `node scripts/guardian.mjs`. El script lee solo la entrada del hook; no abre archivos, no escribe en disco, no lanza procesos y no usa la red.
