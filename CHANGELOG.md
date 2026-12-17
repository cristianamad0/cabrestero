# Cambios

Todos los cambios importantes de Cabrestero quedan en este archivo. El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el proyecto usa [versionado semántico](https://semver.org/lang/es/).

Cada versión tiene una sección **Permisos** que dice qué cambió en lo que el plugin lee, escribe o ejecuta en tu equipo.

## [Sin publicar]

## [0.6.0] - 2026-12-17

### Agregado

- **Registro local del Guardián**, opcional y apagado por defecto (opción `registro_local`). Anota en tu equipo cada pregunta, bloqueo o mensaje detenido, y si la acción se ejecutó o falló después. Cada línea solo tiene la fecha, la herramienta, el tipo de hallazgo y el identificador de la llamada: el formato no tiene campos para rutas, comandos, texto ni claves.
- Skill `/cabrestero:registro`: muestra el resumen del registro en español o inglés. No dice "rechazaste", porque Claude Code no les avisa a los hooks cuando dices que no.
- El Auditor avisa, como dato informativo, cuando un plugin trae código que escribe archivos en disco (regla `escribe`). Sobre el propio Cabrestero lo dice del registro local.
- "Promesas y cómo se comprueban" en los dos README: cada promesa con la prueba o el chequeo del CI que la comprueba.
- El CI mide la cobertura (`npm run cobertura`) y falla si las pruebas dejan de recorrer el 100 % de las líneas de `scripts/`.
- `verificar-sin-red.mjs` revisa también que el registro solo importe de `node:fs` funciones para crear su carpeta, agregar líneas y leer, que cada `openSync` abra en solo lectura o para agregar al final (nunca con `O_TRUNC` ni `O_RDWR`), y que los hooks de después de una herramienta corran en segundo plano.

### Permisos

- **Nuevo, solo si activas el registro local:** `scripts/registro.mjs` crea la carpeta de datos del plugin (`~/.claude/plugins/data/cabrestero-cabrestero/`) si no existe y agrega líneas a `guardian-registro.jsonl`, con permisos 0600, sin seguir enlaces y hasta 1 MiB. Nunca borra, renombra ni reemplaza archivos. Claude Code borra esa carpeta al desinstalar el plugin, salvo con `--keep-data`.
- **Nuevo:** el Guardián también corre después de `Read`, `Write`, `Edit`, `MultiEdit`, `NotebookEdit`, `Grep`, `Bash` y `PowerShell` (`PostToolUse` y `PostToolUseFailure`), en segundo plano. Con el registro apagado arranca, lee su entrada y termina sin hacer nada; con el registro activo, anota si se ejecutó una acción por la que preguntó. Nunca responde nada en esos eventos.
- El Guardián lee una variable más, `CLAUDE_PLUGIN_OPTION_REGISTRO_LOCAL`, y con el registro activo también `CLAUDE_PLUGIN_DATA`. Sus respuestas son las mismas que en la 0.5.0.
- Sin cambios en el Auditor: sigue solo leyendo.

## [0.5.0] - 2026-12-17

### Agregado

- **Auditor de plugins** (`/cabrestero:auditar`): revisa un plugin o un marketplace antes de instalarlo, sin ejecutarlo, y entrega un informe en español o inglés. Muestra qué trae (skills, comandos, agentes, hooks, servidores MCP y LSP, monitores, mods, ejecutables en `bin/`, opciones) y señala, en tres niveles, los hooks que reciben tus mensajes, responden permisos o envían datos; las skills y comandos que se dan permisos sin preguntar; los servidores MCP remotos, sin cifrar o que descargan paquetes sin versión fija; el código que usa la red, lanza programas, descarga y ejecuta, usa `eval`, está ofuscado, instala paquetes, borra datos, se instala en tu sistema, toca la configuración de Claude Code o lee el historial, las variables de entorno o archivos con secretos; los mods que interceptan peticiones o cambian el prompt; las claves escritas, y el texto invisible o las frases que le dan órdenes a Claude. El informe lo arma código, no la IA.
- `verificar-sin-red.mjs` revisa también que el Auditor solo importe funciones de lectura, que las skills no se den permisos ni corran comandos al cargarse, y que ningún archivo del plugin traiga texto invisible. Revisa la red sobre el código sin comentarios, textos ni expresiones regulares.
- Pruebas del Auditor: un plugin con todas las señales armado en una carpeta temporal, todas las formas de declarar componentes, textos armados para volverlo lento, configuraciones al azar y la revisión de Cabrestero a sí mismo.
- Insignia [OpenSSF Baseline](https://www.bestpractices.dev/projects/18016/baseline-2), nivel 2, en los dos README.
- El CI revisa que cada commit de un PR lleve `Signed-off-by` con el correo de su autor (workflow `dco.yml`), y `main` lo exige antes de unir.
- El código de conducta dice con honestidad qué pasa con un reporte sobre el mantenedor: hoy nadie del proyecto puede juzgarlo, y explica las salidas que hay mientras llega un segundo mantenedor.
- CONTRIBUTING.md explica cómo se eligen, se obtienen y se vigilan las dependencias de desarrollo, y GOVERNANCE.md dice quién tiene acceso a cada recurso sensible del proyecto.

### Permisos

- **Nuevo:** la skill `/cabrestero:auditar`. Cuando la pides, Claude corre `node scripts/auditor.mjs` con tu permiso. Ese script lee los archivos de la carpeta que le pasas, sin seguir enlaces y con límites de cantidad y tamaño, solo con funciones de lectura de `node:fs`: abre cada archivo una vez, en solo lectura y sin seguir enlaces, y lo revisa y lo lee por ese mismo descriptor. No escribe en disco, no ejecuta el plugin revisado, no lanza procesos y no usa la red. No corre solo: no es un hook.
- Sin cambios en el Guardián: corre en los mismos momentos y lee, escribe y ejecuta lo mismo que en la 0.4.2.

## [0.4.2] - 2026-12-11

### Corregido (encontrado con CodeQL)

- La expresión que reconoce llaves privadas podía tardar un tiempo exponencial con un texto armado a propósito: con unas 34 cabeceras falsas pasaba el límite de 10 segundos del hook, y Claude Code dejaba pasar la acción sin revisarla. Ahora cada cabecera termina en un salto de línea obligatorio y la búsqueda tarda lo mismo con cualquier texto. Las llaves con cabeceras (`Proc-Type`, `DEK-Info`) se siguen detectando.

### Agregado

- Releases firmados: al publicar un release, el workflow `release.yml` adjunta el paquete del tag, su SHA-256 y una atestación de procedencia firmada con Sigstore. SECURITY.md explica cómo verificarla con `gh attestation verify`.
- Insignia [OpenSSF Best Practices](https://www.bestpractices.dev/projects/18016), nivel Passing, en los dos README.
- Seguridad y arquitectura: [ARQUITECTURA.md](ARQUITECTURA.md) describe cada pieza y cómo fluye una revisión; [ASEGURAMIENTO.md](ASEGURAMIENTO.md) es el caso de aseguramiento (amenazas, límites de confianza, principios de diseño seguro y contramedidas); SECURITY.md explica qué pasa con un reporte y da crédito a quien lo hace; los README explican cómo desinstalar.
- Gobierno del proyecto: [GOVERNANCE.md](GOVERNANCE.md) (cómo se decide, roles y continuidad), [código de conducta](CODE_OF_CONDUCT.md) (Contributor Covenant 3.0), [hoja de ruta para 2027](ROADMAP.md) con lo que Cabrestero no va a hacer, y el certificado de origen (DCO) en CONTRIBUTING.md y en la plantilla de PR.
- Cumple [REUSE](https://reuse.software/) 3.3: cada archivo de código empieza con su copyright y su licencia en un encabezado SPDX, los JSON y Markdown los declaran en `REUSE.toml`, y el texto de la licencia está en `LICENSES/MIT.txt`. El CI lo revisa en cada PR y el README muestra la insignia de REUSE.

### Cambiado

- El CI prueba en macOS solo con Node 22, porque GitHub tiene poca capacidad de máquinas macOS y los trabajos se cancelaban en la cola. Linux y Windows siguen con Node 20, 22 y 26.

### Permisos

- Sin cambios: el Guardián corre en los mismos momentos y lee, escribe y ejecuta lo mismo que en la 0.4.1. La corrección solo cambia una expresión regular. Los archivos nuevos (documentos, REUSE y el workflow de firma) no se ejecutan al usar el plugin.

## [0.4.1] - 2026-12-11

### Corregido (encontrado con fuzzing)

- Si el nombre de un archivo o un fragmento de comando traía una clave, el aviso la repetía completa. Ahora esos nombres pasan por el mismo enmascarado (`ghp_…`), aunque la clave venga pegada a otras letras, y se recortan a 40 caracteres para que el aviso siga cabiendo.
- Una clave real que por azar contenía "Fake", "dUmMy" o algo parecido se tomaba como valor de ejemplo y no se detectaba. Ahora solo cuentan como relleno esas palabras en minúsculas o en mayúsculas exactas, como `EXAMPLE` en la clave de ejemplo de AWS.

### Cambiado

- Se retira el ícono (`assets/icono.png` y `assets/icono.svg`) y el campo `icon` del manifiesto. El plugin queda sin ícono hasta tener uno propio, antes de enviarlo al directorio de Claude.
- El CI instala Claude Code desde `.github/validar/package-lock.json`, con la versión y el hash de cada paquete fijos, en vez de `npm install --global`.
- SECURITY.md enlaza directo al formulario privado de reportes y dice qué cuenta como vulnerabilidad desde que el Guardián pregunta y revisa claves.

### Agregado

- README completo en inglés ([README.en.md](README.en.md)), enlazado desde el README en español.
- CONTRIBUTING.md: cómo reportar errores y proponer cambios, la política de pruebas (todo cambio de comportamiento trae sus pruebas) y las reglas del plugin. Plantillas para reportar errores, falsos positivos e ideas, un enlace directo al reporte privado de seguridad y una plantilla de PR con la sección de permisos.
- ESLint con las reglas recomendadas y otras más estrictas (`.github/validar/eslint.config.mjs`), versión fijada por hash, en el CI. Corrige una asignación que no se usaba en `guardian-reglas.mjs`.
- Fuzzing (`test/fuzz.test.mjs`): análisis dinámico sin dependencias, con semilla para repetir cada fallo. Revisa que el Guardián nunca falle, nunca repita una clave en un aviso, siempre detecte una clave rodeada de texto cualquiera y no se trabe con textos enormes. Corre en cada CI; para una corrida larga, `CABRESTERO_FUZZ_ITERACIONES=200000 npm test`.
- `package.json` con los comandos de desarrollo: `npm test`, `npm run lint` y `npm run verificar`. El plugin sigue sin dependencias.
- CodeQL (`.github/workflows/codeql.yml`) revisa con las consultas `security-extended` el código del plugin y los workflows de GitHub Actions en cada PR, en cada cambio a `main` y una vez por semana.
- Dependabot (`.github/dependabot.yml`) propone las actualizaciones de las acciones de GitHub y de Claude Code del CI, y espera 7 días después de cada versión nueva antes de proponerla.

### Permisos

- Sin cambios: el Guardián corre en los mismos momentos y lee, escribe y ejecuta lo mismo que en la 0.4.0. Los archivos nuevos (`package.json`, ESLint, CodeQL, Dependabot y las pruebas) son solo para desarrollar y no se ejecutan al usar el plugin.

## [0.4.0] - 2026-12-10

### Agregado

- **Mensajes en inglés** como opción (`mensajes_en_ingles`, apagada por defecto). Una prueba falla si algo que el Guardián reconoce no tiene nombre en inglés.
- **Claves que pegas en el chat.** Si envías un mensaje con una clave real de formato conocido, el Guardián lo detiene antes de que llegue a Claude y te pide quitarla. El aviso no repite el mensaje ni la clave. Opción `revisar_mensajes`, encendida por defecto.
- Ícono propio (`assets/icono.png`, con su fuente `assets/icono.svg`): un escudo con cerradura frente al sol de los Llanos.
- Enlaces de documentación, soporte, privacidad y licencia en el manifiesto, para el directorio de plugins de Claude.
- [PRIVACIDAD.md](PRIVACIDAD.md): Cabrestero no recopila, no guarda y no envía datos.
- El manifiesto declara que el plugin no se conecta a ningún servidor (`"network": { "hosts": [] }`).

### Cambiado

- **Mensajes más cortos.** En la primera prueba en la app de escritorio, el aviso del Guardián no cabía en la ventana de permisos y había que desplazarse para leer cómo apagarlo. Ahora cada aviso dice primero qué encontró y por qué importa, y cabe en unas tres líneas. Una prueba falla si un aviso pasa de 240 caracteres.

### Permisos

- **Nuevo:** el Guardián también corre cada vez que envías un mensaje (hook `UserPromptSubmit`) y revisa en memoria su texto. No lo guarda ni lo envía.
- **Nuevo:** lee las variables `CLAUDE_PLUGIN_OPTION_REVISAR_MENSAJES` y `CLAUDE_PLUGIN_OPTION_MENSAJES_EN_INGLES`, y Claude Code guarda las opciones `revisar_mensajes` y `mensajes_en_ingles` en tu `settings.json`.

## [0.3.0] - 2026-12-10

### Agregado

- **Claves en lo que Claude escribe.** Antes de `Write`, `Edit`, `MultiEdit` y `NotebookEdit`, el Guardián revisa el texto nuevo y te pregunta si encuentra una clave real con formato conocido: llaves privadas, AWS, GitHub, GitLab, Slack, Stripe en producción, OpenAI, Anthropic, npm, PyPI, Hugging Face, SendGrid, Telegram, Wompi en producción y Mercado Pago.
- El mensaje muestra solo el comienzo de la clave, su largo y, en `Write`, la línea. Nunca la clave completa.
- No marca claves de prueba, claves públicas ni valores de ejemplo, y en `Edit` no pregunta por claves que ya estaban en el archivo.
- Opción `revisar_claves`, encendida por defecto, para apagar solo esta revisión.

### Permisos

- **Nuevo:** el Guardián revisa en memoria el texto que Claude va a escribir (`content`, `old_string`, `new_string`, `new_source`). No lo guarda ni lo envía.
- **Nuevo:** también corre antes de `MultiEdit` y `NotebookEdit`.
- **Nuevo:** lee la variable `CLAUDE_PLUGIN_OPTION_REVISAR_CLAVES` y Claude Code guarda la opción `revisar_claves` en tu `settings.json`.
- Sigue sin abrir archivos, sin escribir en disco, sin lanzar procesos y sin usar la red.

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
