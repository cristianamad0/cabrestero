# Privacidad de Cabrestero

Cabrestero no recopila, no guarda y no envía datos personales ni de uso.

## Qué datos toca

- El Guardián recibe de Claude Code, por la entrada estándar, los datos de cada llamada de herramienta que revisa (el nombre de la herramienta, la ruta del archivo, el comando o el texto que Claude va a escribir) y el texto de cada mensaje que envías. Los revisa en memoria mientras corre el hook, que termina en milisegundos.
- El Guardián no guarda nada en disco, no lleva registros y no abre ningún archivo.
- El Auditor solo corre cuando lo pides, y solo lee los archivos de la carpeta que le pasas. Los revisa en memoria, no los guarda y no los envía a ningún lado; el informe solo aparece en tu conversación. [PERMISOS.md](PERMISOS.md) detalla qué lee cada pieza.
- Si encuentra una clave, su aviso muestra solo el comienzo y el largo, no la clave completa.

## Qué no hace

- No tiene telemetría, analítica ni reporte de errores.
- No hace llamadas de red. El manifiesto lo declara (`"network": { "hosts": [] }`) y el CI falla si el código del plugin intenta usar la red ([verificar-sin-red.mjs](.github/scripts/verificar-sin-red.mjs)).
- No comparte datos con el autor ni con terceros, porque no los recibe.

## Configuración

Las opciones del plugin (`modo_estricto`, `revisar_claves`, `revisar_mensajes` y `mensajes_en_ingles`) las guarda Claude Code en tu `settings.json`. Cabrestero no las copia a ningún otro lado.

## Lo que no depende de Cabrestero

Claude Code, la app de Claude y los modelos de Anthropic tienen su propia [política de privacidad](https://www.anthropic.com/legal/privacy). Lo que permitas que Claude lea entra a la conversación, y ahí aplica esa política, no esta.

## Contacto

Para preguntas, abre un [issue](https://github.com/cristianamad0/cabrestero/issues). Para un problema de seguridad o privacidad, usa el reporte privado que explica [SECURITY.md](SECURITY.md).

## In English

Cabrestero collects, stores and sends no personal or usage data. The Auditor only runs when you ask and only reads the files in the folder you give it, in memory, without saving or sending them. The Guardian hook reads the tool call that Claude Code passes to it on standard input, checks it in memory and exits; it writes nothing to disk, opens no files, has no telemetry and makes no network calls (declared as `"network": { "hosts": [] }` in the manifest and enforced in CI). Claude Code and Anthropic's own privacy policy covers anything you allow into the conversation.
