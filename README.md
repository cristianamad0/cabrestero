# Cabrestero

[![CI](https://github.com/cristianamad0/cabrestero/actions/workflows/ci.yml/badge.svg)](https://github.com/cristianamad0/cabrestero/actions/workflows/ci.yml) [![OpenSSF Best Practices](https://www.bestpractices.dev/projects/18016/badge)](https://www.bestpractices.dev/projects/18016) [![OpenSSF Baseline](https://www.bestpractices.dev/projects/18016/baseline)](https://www.bestpractices.dev/projects/18016) [![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/cristianamad0/cabrestero/badge)](https://scorecard.dev/viewer/?uri=github.com/cristianamad0/cabrestero) [![REUSE status](https://api.reuse.software/badge/github.com/cristianamad0/cabrestero)](https://api.reuse.software/info/github.com/cristianamad0/cabrestero) [![Licencia MIT](https://img.shields.io/badge/licencia-MIT-blue)](LICENSE)

Español · [English](README.en.md)

Plugin de Claude Code en español, enfocado en seguridad y transparencia. Sin telemetría, sin llamadas de red y con cada permiso documentado.

En los Llanos, el cabrestero es el llanero que va al frente de la punta de ganado y la guía por el camino. Este plugin cumple ese papel dentro de Claude Code: revisa cada acción delicada antes de que ocurra, te dice qué encontró y te deja decidir.

> **Estado:** versión 0.6.0. Incluye dos módulos: el **Guardián**, que revisa cada acción delicada antes de que ocurra y, si quieres, lleva un registro local de lo que revisó, y el **Auditor**, que revisa otro plugin antes de que lo instales. Los demás módulos están en la [hoja de ruta](#hoja-de-ruta).

## Por qué Cabrestero

Antes de escribir código revisamos qué critican los usuarios de otros plugins y hooks de seguridad para Claude Code. Cabrestero responde a esas críticas:

| Lo que se suele criticar | Cómo lo resuelve Cabrestero |
| --- | --- |
| Avisos por todo, hasta al escribir un Markdown | Solo interviene con archivos que suelen tener secretos, con volcados de variables de entorno y con claves que tienen un formato conocido. No adivina por "entropía". Las pruebas incluyen los archivos, comandos y textos normales que no deben generar avisos |
| Avisos que no dicen de qué plugin vienen ni cómo quitarlos | Cada mensaje empieza con "Cabrestero · Guardián", dice qué encontró y cómo apagarlo, y cabe en la ventana de permisos sin desplazarse |
| Reglas imposibles de saltar, que terminan desactivadas | Por defecto **te pregunta** y tú decides. El bloqueo total es opcional (modo estricto) |
| Dependencias de Python, cuentas en la nube o datos enviados a un servidor | Solo necesita Node.js. Todo corre en tu equipo, sin cuenta y sin red. El CI lo prueba en Windows, macOS y Linux |
| Cientos de reglas que nadie puede auditar | Siete archivos de código, y lo que hace cada pieza está en [PERMISOS.md](PERMISOS.md). Cada promesa tiene su prueba o su chequeo del CI ([Promesas y cómo se comprueban](#promesas-y-cómo-se-comprueban)) |
| Plugins que se instalan sin saber qué traen | El Auditor te muestra, antes de instalar, qué hooks, servidores y comandos trae un plugin y qué hace su código, sin ejecutarlo |

## Qué protege y qué no protege

Cabrestero reduce el riesgo; no lo elimina. Antes de instalarlo, revisa qué hace y hasta dónde llega.

| Cabrestero sí | Cabrestero no |
| --- | --- |
| Te pregunta antes de que Claude lea, busque o escriba archivos `.env`, llaves privadas, certificados y carpetas de credenciales | Borra de la conversación un secreto que ya esté en ella: si tú lo pegaste o Claude lo escribió, Claude ya lo conoce |
| Te pregunta antes de un comando que nombre esos archivos o que pueda mostrar variables de entorno con secretos (`printenv`, `env`, `echo $API_KEY`, `docker compose config`) | Frena a quien rodee los filtros a propósito, por ejemplo con un script que abra el archivo sin nombrarlo, ni revisa las búsquedas sobre una carpeta completa |
| Te pregunta antes de que Claude escriba en un archivo una clave real con formato conocido: GitHub, AWS, Stripe, OpenAI, Anthropic, Slack, npm, Wompi, Mercado Pago, llaves privadas y otras | Reconoce cualquier secreto: contraseñas sueltas, claves sin prefijo propio o claves dentro de comandos de Bash pasan sin aviso |
| Detiene un mensaje tuyo que traiga una de esas claves, antes de que llegue a Claude | Borra ese mensaje de tu equipo: puede quedar en el historial local de Claude Code |
| En modo estricto, bloquea que Claude lea o busque en esos archivos | Reemplaza el sandbox de Claude Code, un contenedor ni una máquina virtual |
| Explica cada aviso en español, con el archivo y el motivo | Protege contra fallas del propio Claude Code ni de otros plugins instalados |
| Te muestra qué trae otro plugin antes de instalarlo: hooks, permisos sin preguntar, servidores MCP, uso de la red, archivos con secretos, código ofuscado y texto invisible | Prueba que un plugin sea seguro: el Auditor lee el texto de sus archivos sin ejecutarlo, y un informe limpio no lo garantiza |
| No envía datos a ningún lado: no tiene telemetría ni hace llamadas de red, y el CI lo verifica en cada cambio | Interviene si Node.js no está instalado o el hook falla: en ese caso Claude Code deja pasar la acción y muestra el aviso `hook failed` |

## Instalación

En Claude Code:

```text
/plugin marketplace add cristianamad0/cabrestero
/plugin install cabrestero@cabrestero
```

Requisitos: Node.js 20 o superior en el `PATH`, porque el Guardián corre con `node`. El plugin pasa `claude plugin validate --strict` con Claude Code 2.1.341 y 2.1.345.

Antes de instalar puedes leer todo lo que corre en tu equipo: `hooks/hooks.json`, las dos skills de `skills/` y los siete archivos de `scripts/`.

**Actualizar** desde una versión anterior: en la app de escritorio, abre Configuración → Plugins → Cabrestero → **Actualizar**. Desde la terminal:

```bash
claude plugin marketplace update cabrestero
claude plugin update cabrestero@cabrestero
```

Después abre una sesión nueva, porque los hooks se cargan al iniciar.

**Desinstalar:** desde la terminal, o con el administrador de plugins que abre `/plugin` dentro de Claude Code:

```bash
claude plugin uninstall cabrestero@cabrestero
claude plugin marketplace remove cabrestero   # si ya no vas a usar el marketplace
```

Si activaste el registro local, su archivo está en la carpeta de datos del plugin (`~/.claude/plugins/data/cabrestero-cabrestero/`), y Claude Code borra esa carpeta al desinstalar, salvo que uses `--keep-data`. Fuera de eso, Cabrestero no escribe archivos en tu equipo.

## El Guardián

Corre antes de cada llamada a estas herramientas y decide así:

| Herramienta | Si la llamada toca algo sensible | En modo estricto |
| --- | --- | --- |
| `Read`, `Grep` | Te pregunta si sigue | Lo bloquea y le explica el motivo a Claude |
| `Write`, `Edit`, `MultiEdit`, `NotebookEdit` | Te pregunta si sigue, por el archivo o por una clave real en el texto | Te pregunta si sigue |
| `Bash`, `PowerShell` | Te pregunta si sigue | Te pregunta si sigue |
| `Glob` y las demás | No interviene. `Glob` solo lista nombres; no lee contenido | No interviene |

Esto es lo que ves cuando Claude quiere leer un `.env`:

> Cabrestero · Guardián: .env parece un archivo de variables de entorno y puede tener secretos. Si lo permites, su contenido entra a la conversación. Se apaga en /plugin.

**Archivos sensibles:**

- `.env`, `.env.*`, `*.env` y `.envrc`, excepto las plantillas `.env.example`, `.env.sample`, `.env.template`, `.env.dist` y `.env.defaults`.
- Llaves SSH privadas: `id_rsa`, `id_ed25519`, `id_ecdsa` e `id_dsa`. Las `.pub` no.
- Llaves y certificados: `*.pem`, `*.key`, `*.p12`, `*.pfx`, `*.jks`, `*.keystore` y `*.ppk`.
- Carpetas de credenciales: `.ssh/`, `.gnupg/`, `.aws/`, `.azure/`, `.kube/`, `.config/gcloud/`, `.config/gh/` y `.docker/config.json`.
- Archivos de credenciales: `.git-credentials`, `.netrc`, `_netrc`, `.pgpass`, `.npmrc`, `.pypirc` y `credentials.json`.

**Comandos que vuelcan variables de entorno:** muchas herramientas cargan el `.env` en las variables de entorno, así que mostrarlas puede mostrar tus secretos sin nombrar el archivo. El Guardián pregunta ante `printenv` y `env` sin argumentos, `export -p`, `docker compose config`, `Get-ChildItem env:` y cualquier variable cuyo nombre tenga `KEY`, `TOKEN`, `SECRET`, `PASSWORD`, `AUTH` o `CREDENTIAL`, como `$GITHUB_TOKEN`. Deja pasar `printenv PATH`, `echo $HOME` o `env DEBUG=1 npm test`.

Reconoce rutas de Linux, macOS y Windows, sin importar mayúsculas.

### Claves en lo que Claude escribe

Además de mirar la ruta, el Guardián revisa el texto que Claude va a escribir y te pregunta si encuentra una clave real. Así una clave no termina escrita en tu código y, de ahí, en git.

> Cabrestero · Guardián: Claude va a escribir en config.js lo que parece una clave secreta de Stripe de producción (sk_live_…, 32 caracteres, línea 3). Puede terminar en git; mejor usa una variable de entorno. Se apaga en /config.

El mensaje muestra solo el comienzo de la clave y su largo, nunca la clave completa. Si el nombre de un archivo trae una clave, también se oculta.

**Formatos que reconoce:** llaves privadas (`-----BEGIN … PRIVATE KEY-----`), claves de acceso de AWS, tokens de GitHub, GitLab, Slack, npm, PyPI y Hugging Face, webhooks de Slack, claves secretas de Stripe en producción, claves de OpenAI, Anthropic y SendGrid, tokens de bots de Telegram, llaves privadas y secretos de Wompi en producción y access tokens de Mercado Pago.

**Para no avisar de más:**

- Solo reconoce formatos con un prefijo propio; no adivina por lo aleatorio que se ve un texto.
- No marca claves de prueba (`sk_test_`, `prv_test_`) ni claves públicas (`pub_prod_` de Wompi o las `AIza…` de Google, que suelen ir en el frontend).
- Ignora valores de ejemplo como `EXAMPLE` o `xxxxxx`.
- En `Edit`, no pregunta por una clave que ya estaba en el texto que se reemplaza.

### Claves que pegas en el chat

Si envías un mensaje que trae una clave real con alguno de esos formatos, el Guardián lo detiene antes de que llegue a Claude:

> Cabrestero · Guardián: tu mensaje no se envió porque parece tener un token de GitHub (ghp_…, 40 caracteres). Quita ese dato y vuelve a enviarlo: lo que Claude lee queda en el chat. Se apaga en /config.

El aviso no repite tu mensaje ni la clave. Lo que no puede hacer es borrarlo de tu equipo: el texto puede quedar en el historial local de Claude Code. Si de verdad necesitas enviar una clave, apaga la opción **Avisar si pegas una clave en el chat**.

**Falso positivo conocido:** un comando como `echo ".env" >> .gitignore` también pregunta, porque nombra `.env`. Es intencional: es preferible preguntar de más que de menos.

### Configuración

- **Opciones:** en Claude Code, abre `/config` o corre `/plugin configure cabrestero@cabrestero`.
  - **Modo estricto** (apagado por defecto): bloquea leer y buscar en archivos sensibles en vez de preguntar.
  - **Revisar claves en lo que Claude escribe** (encendido por defecto): apágalo si no quieres la revisión de claves en los archivos.
  - **Avisar si pegas una clave en el chat** (encendido por defecto): apágalo si necesitas enviarle una clave a Claude.
  - **Mensajes en inglés** (apagado por defecto): los avisos salen en inglés.
  - **Registro local del Guardián** (apagado por defecto): anota en tu equipo qué revisó el Guardián y si la acción se ejecutó. Ver abajo.
- **Apagarlo por una sesión:** abre Claude Code con la variable `CABRESTERO_GUARDIAN=apagado`.
- **Apagarlo del todo:** desactiva el plugin en `/plugin`.

### Registro local (opcional)

Si quieres saber cuántas veces te preguntó el Guardián y por qué, activa **Registro local del Guardián** en `/config`. Desde ese momento anota en tu equipo cada pregunta, bloqueo o mensaje detenido, y si la acción se ejecutó después. Para ver el resumen, pide `/cabrestero:registro`:

```text
| | Cuenta |
| --- | ---: |
| Preguntas del Guardián | 14 |
| Se ejecutaron después de preguntar | 11 |
| Se intentaron y fallaron | 1 |
| Sin registro de ejecución (las rechazaste, las interrumpiste o se cerró la sesión) | 2 |
```

- **Qué guarda:** la fecha, la herramienta, el tipo de hallazgo ("un archivo de variables de entorno", "un token de GitHub"...) y el identificador de la llamada. Nada más: el formato no tiene campos para rutas, comandos, texto, tus mensajes ni claves. La lista exacta de campos está en [PERMISOS.md](PERMISOS.md#qué-guarda-el-registro-local).
- **Dónde:** en un solo archivo, `guardian-registro.jsonl`, en la carpeta de datos del plugin. Solo agrega líneas, con permisos que solo tu usuario puede leer, y deja de anotar al llegar a 1 MiB.
- **Lo que no puede saber:** Claude Code no les avisa a los hooks cuando rechazas un permiso. Por eso el resumen no dice "rechazaste": una pregunta sin ejecución puede ser un no, una interrupción o una sesión cerrada.
- **Lo que no cambia:** el Guardián responde igual con el registro activo o apagado, y si no puede escribir, sigue sin error.
- El resumen que pides con `/cabrestero:registro` entra a tu conversación con Claude, como cualquier comando. Trae solo cifras, tipos y fechas.

## El Auditor

Revisa un plugin o un marketplace antes de que lo instales y te entrega un informe de qué trae y qué puede hacer. Lo pides tú, con la ruta de la carpeta:

```text
/cabrestero:auditar /ruta/a/la/carpeta
```

Cuando agregas un marketplace con `/plugin marketplace add`, Claude Code lo descarga en `~/.claude/plugins/marketplaces/<nombre>/` sin instalar ninguno de sus plugins: ese es el momento de revisarlo. También sirve con un plugin ya instalado (`~/.claude/plugins/cache/<marketplace>/<plugin>/<versión>/`) o con cualquier carpeta. Si le das un enlace de GitHub, Claude te propone descargarlo en una carpeta temporal y espera a que lo apruebes.

**Qué revisa:**

- **Qué trae:** skills, comandos, agentes, hooks, servidores MCP y de lenguaje, monitores, mods, ejecutables en `bin/`, opciones y los servidores a los que dice conectarse. En un marketplace, revisa cada plugin que está en la carpeta y lista los que se descargan de otro lugar.
- **Hooks:** cuáles reciben cada mensaje que envías, cuáles pueden responder por ti las ventanas de permisos, cuáles envían datos a un servidor y qué script corre cada uno.
- **Permisos sin preguntar:** skills y comandos con `allowed-tools`, en especial los que dejan correr cualquier comando de Bash.
- **Servidores MCP:** los remotos (lo que Claude les envía sale de tu equipo), los que se conectan sin cifrar y los que descargan un paquete al iniciar, con o sin versión fija.
- **Código:** uso de la red, otros programas, descargas que se ejecutan (`curl … | sh`), `eval`, código ofuscado o minificado, instalaciones mientras corre, borrados, persistencia en tu sistema, cambios a la configuración de Claude Code, lectura del historial de la conversación, de las variables de entorno o de archivos con secretos. Si un mismo archivo lee datos delicados y usa la red, lo marca como alto.
- **Mods:** qué hace el código que corre dentro de Claude Code, por ejemplo si intercepta peticiones de red, cambia el prompt del sistema o lee la conversación.
- **Texto que Claude lee y tú no ves:** caracteres invisibles (etiquetas Unicode, cambios de dirección, ancho cero) y frases que intentan darle órdenes a Claude.
- **Claves escritas** en cualquier archivo, con los mismos formatos que reconoce el Guardián.

Los hallazgos van en tres niveles (alto, medio e informativo). Lo que está en pruebas, ejemplos o documentación va aparte, porque no corre al usar el plugin, y una misma señal en muchos archivos va en una sola línea con ejemplos.

**Por qué confiar en el informe:** lo arma un script, no la IA. Un texto escondido en el plugin revisado no puede convencerlo de que es seguro, y todo lo que el informe cita del plugin pasa por un filtro que quita caracteres ocultos y tapa claves. Cabrestero se revisa a sí mismo en cada cambio: el único hallazgo medio es que el Guardián recibe cada mensaje que envías, que es justo lo que hace.

**Qué no hace:** no ejecuta el plugin revisado, no lo instala y no descarga nada. No revisa el código dentro de `node_modules` ni el de los paquetes que se descargan al iniciar, y sus reglas son patrones: pueden avisar de más o pasar por alto código escrito para esconderse. Un informe sin hallazgos no prueba que un plugin sea seguro; el informe lo dice al final.

Lo probamos con el marketplace oficial de Anthropic (316 plugins, 976 archivos en un poco más de un segundo) y con Everything Claude Code (casi 5000 archivos en unos cuatro segundos).

## Refuerza la protección

El Guardián es una capa más, no la única. Claude Code tiene dos protecciones propias que lo complementan:

1. **Reglas de permisos**, que aplica Claude Code mismo. Por ejemplo, en `~/.claude/settings.json`:

   ```json
   {
     "permissions": {
       "deny": [
         "Read(./.env)",
         "Read(./.env.*)",
         "Read(~/.ssh/**)",
         "Read(~/.aws/**)"
       ]
     }
   }
   ```

   `Read(./.env.*)` también bloquea `.env.example`; ajusta la lista a tu proyecto. Detalles en la [guía oficial de permisos](https://code.claude.com/docs/en/permissions).

2. **Sandbox**, que aplica el sistema operativo a los comandos de Bash. Actívalo con la [guía oficial de sandboxing](https://code.claude.com/docs/en/sandboxing). En Windows no funciona de forma nativa: usa WSL2 o un contenedor.

Y una regla de oro: no le pegues secretos a Claude en el chat. El Guardián detiene las claves con formato conocido, pero no reconoce una contraseña suelta, y lo que entra a la conversación ya no lo puede proteger ningún plugin.

## Transparencia

- [PERMISOS.md](PERMISOS.md) dice qué lee, qué escribe y qué ejecuta cada pieza, y [PRIVACIDAD.md](PRIVACIDAD.md) qué pasa con tus datos: nada sale de tu equipo.
- El manifiesto declara que el plugin no se conecta a ningún servidor (`"network": { "hosts": [] }`), y `claude plugin validate` lo muestra.
- Las reglas del Guardián no importan ningún módulo de Node. El registro local, apagado por defecto, es el único archivo que escribe: solo importa de `node:fs` funciones para crear su carpeta y agregar líneas a su archivo, nunca para borrar, renombrar o reemplazar. El Auditor solo importa de `node:fs` funciones que leen, abre cada archivo en solo lectura y solo corre cuando tú lo pides. El CI falla si eso cambia, si aparece algo que pueda usar la red o lanzar procesos, si una skill se da permisos sin preguntar o si un archivo del plugin trae texto invisible ([verificar-sin-red.mjs](.github/scripts/verificar-sin-red.mjs)).
- El Auditor revisado sobre el propio Cabrestero da 0 hallazgos altos, y dice sin esconderlo que el Guardián recibe tus mensajes y que el registro local escribe en disco. Una prueba lo comprueba en cada cambio.
- Cada versión anota en el [CHANGELOG](CHANGELOG.md) qué permisos cambiaron.

### Promesas y cómo se comprueban

Cabrestero solo promete lo que una prueba o un chequeo del CI comprueba en cada cambio. Si una de estas comprobaciones falla, el cambio no entra a `main`.

| Promesa | Cómo se comprueba |
| --- | --- |
| No usa la red ni lanza procesos | `npm run verificar` busca en el código cualquier forma de usar la red o lanzar procesos, y el manifiesto declara `"network": { "hosts": [] }` |
| El Auditor solo lee | `npm run verificar` revisa qué importa de `node:fs` y el modo de cada `openSync`. Las pruebas comprueban que no sigue enlaces ni pasa de sus límites |
| El registro local solo agrega líneas a su archivo, y viene apagado | `npm run verificar` revisa qué importa y el modo de cada `openSync`. Las pruebas comprueban que sin la opción no se crea ningún archivo, que no sigue enlaces, que los permisos son 0600 y que se detiene en 1 MiB |
| El registro nunca guarda una ruta, un comando, un texto ni una clave | Una prueba hace preguntar al Guardián con rutas, comandos y claves de formato real y revisa que nada de eso aparezca en el archivo |
| El Guardián responde igual con o sin registro | Una prueba compara su salida con el registro activo y apagado, y otra le da una carpeta donde no puede escribir |
| No avisa por archivos, comandos y textos normales | Las pruebas incluyen los casos que no deben avisar |
| Los avisos caben en la ventana de permisos | Las pruebas exigen 240 caracteres como máximo |
| El Guardián no se cae con entradas raras | Fuzzing con entradas al azar en cada cambio |
| Todo el código del plugin está probado | `npm run cobertura` exige que las pruebas recorran el 100 % de las líneas de `scripts/` |
| Funciona en Windows, macOS y Linux | El CI corre las pruebas en los tres |
| Lo que se publica es lo que se revisó | `main` exige PR con todos los chequeos en verde, y cada versión va firmada con Sigstore ([SECURITY.md](SECURITY.md)) |

Lo que no está en esta tabla no lo prometemos. Por ejemplo, ninguna prueba puede asegurar que el Auditor encuentre todo lo malo de un plugin, y por eso el informe lo dice.

## Seguridad

Para reportar una vulnerabilidad en privado, sigue [SECURITY.md](SECURITY.md); ahí también está cómo verificar la firma de una versión. Las prácticas del repositorio se miden con [OpenSSF Scorecard](https://scorecard.dev/viewer/?uri=github.com/cristianamad0/cabrestero), y el proyecto tiene las insignias [OpenSSF Best Practices](https://www.bestpractices.dev/projects/18016) en el nivel Passing y [OpenSSF Baseline](https://www.bestpractices.dev/projects/18016/baseline-2) en el nivel 2.

[ARQUITECTURA.md](ARQUITECTURA.md) describe cada pieza del plugin y cómo fluye una revisión, y [ASEGURAMIENTO.md](ASEGURAMIENTO.md) explica sus amenazas, sus límites de confianza y cómo contrarresta las debilidades más comunes.

## Hoja de ruta

El plan para 2027, en orden de prioridad y con lo que Cabrestero no va a hacer, está en [ROADMAP.md](ROADMAP.md). En resumen:

- **Guardián:** avisar cuando el sandbox de Claude Code esté apagado (hoy Claude Code no les pasa ese dato a los hooks, y leerlo de tu configuración rompería la regla de no abrir archivos).
- **Módulos opcionales:** flujo de trabajo con PRs, repos profesionales, publicación de paquetes, modo tutor y "Hecho para Colombia".

## Desarrollo

```bash
npm test                            # pruebas y fuzzing (node --test, sin dependencias)
npm run verificar                   # revisa que el código no use la red
claude plugin validate . --strict   # validación oficial
claude --plugin-dir .               # probarlo sin instalar
```

Para revisar el estilo con ESLint, primero instala las herramientas de desarrollo con `npm ci --prefix .github/validar` y luego corre `npm run lint`.

El fuzzing (`test/fuzz.test.mjs`) lanza miles de entradas aleatorias y armadas para romper el Guardián, con una semilla para repetir cualquier fallo; `CABRESTERO_FUZZ_ITERACIONES=200000 npm test` hace una corrida larga. Las pruebas del Auditor arman en una carpeta temporal un plugin con todas las señales que debe reconocer, prueban textos armados para volverlo lento y lo revisan con configuraciones al azar. Las pruebas cubren el 100 % de las líneas del plugin, salvo los errores del sistema de archivos que el Auditor reporta y que las pruebas no pueden provocar, marcados en el código.

El CI corre las pruebas en Linux y Windows con Node 20, 22 y 26 y en macOS con Node 22, pasa ESLint con reglas estrictas, y valida el plugin con una versión de Claude Code fijada por hash en `.github/validar/package-lock.json`. Dependabot propone las actualizaciones, y CodeQL revisa el código y los workflows en cada PR.

## Contribuir

Los errores, los falsos positivos y las ideas se reportan en los [issues](https://github.com/cristianamad0/cabrestero/issues/new/choose), con su plantilla; los problemas de seguridad, en privado, como dice [SECURITY.md](SECURITY.md). Para proponer un cambio, lee [CONTRIBUTING.md](CONTRIBUTING.md): explica el proceso y qué necesita un cambio para entrar, empezando por sus pruebas. Puedes escribir en español o en inglés.

El proyecto sigue un [código de conducta](CODE_OF_CONDUCT.md), y [GOVERNANCE.md](GOVERNANCE.md) explica cómo se toman las decisiones y quién tiene cada rol.

## Licencia

[MIT](LICENSE). Cada archivo declara su copyright y su licencia según [REUSE](https://reuse.software/): los de código con un encabezado SPDX y los JSON y Markdown en [REUSE.toml](REUSE.toml). El CI lo revisa.

## In English

Cabrestero is a Spanish-first Claude Code plugin focused on security and transparency. Its second module, the Auditor (`/cabrestero:auditar`), reviews another plugin or marketplace before you install it, without running it, and reports its hooks, MCP servers, permissions granted without asking, network use, secret files, obfuscated code and invisible text. Its first module, the Guardian, is a `PreToolUse` hook that asks you before Claude reads, searches, or writes secret files (`.env`, private keys, certificates, credential folders), or runs a command that names them or dumps environment variables. An optional strict mode blocks reads instead of asking. It also asks before Claude writes a real key with a known format (GitHub, AWS, Stripe live, OpenAI, Anthropic, Slack, Wompi, Mercado Pago, private keys...) into a file, and stops a message of yours that contains one before it reaches Claude, showing only the key's prefix and length; test keys, public keys and placeholders are ignored. Messages are in Spanish by default: turn on the **Mensajes en inglés (English messages)** option in `/config` to get them in English. It has no telemetry and makes no network calls. An optional local log (off by default) counts, on your machine, how often the Guardian asked and whether the action then ran, with no paths, commands or keys. CI enforces that the rules import no modules, that the Auditor can only read files and that the log can only append to its own file, and tests run on Windows, macOS, and Linux. It is one layer of defense, not a sandbox. Install with `/plugin marketplace add cristianamad0/cabrestero` and `/plugin install cabrestero@cabrestero`. Full documentation in English: [README.en.md](README.en.md).
