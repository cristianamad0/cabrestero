# Hoja de ruta

Qué planea hacer Cabrestero durante 2027 y qué no va a hacer. Va en orden de prioridad y se actualiza con un PR cuando cambian los planes. Las ideas nuevas se proponen en un [issue de idea](https://github.com/cristianamad0/cabrestero/issues/new/choose).

## Plugin

1. **Guardián: registro local opcional.** Guardar en tu equipo, si lo activas, qué acciones revisó el Guardián y qué decidiste. Nunca sale de tu equipo y nunca guarda una clave.
2. **Auditor de plugins.** Revisar otro plugin antes de instalarlo y entregar un informe de qué hooks trae, qué ejecuta y si usa la red.
3. **Guardián: aviso cuando el sandbox está apagado.** Depende de que Claude Code les pase ese dato a los hooks; leerlo de tu configuración rompería la regla de no abrir archivos.
4. **Módulos opcionales:** flujo de trabajo con PRs, repos profesionales, publicación de paquetes, modo tutor y "Hecho para Colombia".

## Proyecto

1. **Releases firmados**, con una explicación de cómo verificarlos.
2. **Un segundo mantenedor** con permiso de administración, para que el proyecto no dependa de una sola persona (ver [GOVERNANCE.md](GOVERNANCE.md)).
3. **OpenSSF Best Practices Silver y Gold**, y los niveles 2 y 3 de OpenSSF Baseline.
4. **Un ícono propio**, hecho sin IA, y la publicación en el directorio de plugins de Claude.

## Lo que Cabrestero no va a hacer

- Telemetría, analítica o cualquier envío de datos.
- Llamadas de red desde el código que corre en tu equipo.
- Pedir una cuenta o depender de un servicio en la nube.
- Adivinar secretos por "entropía": solo detecta claves con formato conocido, para no avisar por todo.
- Reemplazar el sandbox o las reglas de permisos de Claude Code. Es una capa más de defensa.

## In English

2027 plan, in priority order. Plugin: optional local log for the Guardian, a plugin Auditor, a warning when Claude Code's sandbox is off (once hooks receive that information), and optional modules. Project: signed releases, a second maintainer, OpenSSF Best Practices silver and gold plus Baseline levels 2 and 3, and an original non-AI icon before listing in Claude's plugin directory. Cabrestero will not add telemetry, network calls, cloud accounts, entropy-based guessing, or try to replace Claude Code's sandbox.
