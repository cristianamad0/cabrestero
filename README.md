# Cabrestero

[![CI](https://github.com/cristianamad0/cabrestero/actions/workflows/ci.yml/badge.svg)](https://github.com/cristianamad0/cabrestero/actions/workflows/ci.yml) [![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/cristianamad0/cabrestero/badge)](https://scorecard.dev/viewer/?uri=github.com/cristianamad0/cabrestero) [![Licencia MIT](https://img.shields.io/badge/licencia-MIT-blue)](LICENSE)

Plugin de Claude Code en español, enfocado en seguridad y transparencia. Sin telemetría, sin llamadas de red y con cada permiso documentado.

En los Llanos, el cabrestero es el llanero que va al frente de la punta de ganado y la guía por el camino. Este plugin cumple ese papel dentro de Claude Code: revisa cada acción delicada antes de que ocurra, te dice qué encontró y te deja decidir.

> **Estado:** versión 0.2.0. Incluye el primer módulo, el **Guardián**. Los demás módulos están en la [hoja de ruta](#hoja-de-ruta).

## Por qué Cabrestero

Antes de escribir código revisamos qué critican los usuarios de otros plugins y hooks de seguridad para Claude Code. Cabrestero responde a esas críticas:

| Lo que se suele criticar | Cómo lo resuelve Cabrestero |
| --- | --- |
| Avisos por todo, hasta al escribir un Markdown | Solo interviene con archivos que suelen tener secretos y con volcados de variables de entorno. Las pruebas incluyen los archivos y comandos normales que no deben generar avisos |
| Avisos que no dicen de qué plugin vienen ni cómo quitarlos | Cada mensaje empieza con "Cabrestero · Guardián (plugin)" y dice cómo desactivarlo |
| Reglas imposibles de saltar, que terminan desactivadas | Por defecto **te pregunta** y tú decides. El bloqueo total es opcional (modo estricto) |
| Dependencias de Python, cuentas en la nube o datos enviados a un servidor | Solo necesita Node.js. Todo corre en tu equipo, sin cuenta y sin red. El CI lo prueba en Windows, macOS y Linux |
| Cientos de reglas que nadie puede auditar | Dos archivos de código, y lo que hace cada pieza está en [PERMISOS.md](PERMISOS.md) |

## Qué protege y qué no protege

Cabrestero reduce el riesgo; no lo elimina. Antes de instalarlo, revisa qué hace y hasta dónde llega.

| Cabrestero sí | Cabrestero no |
| --- | --- |
| Te pregunta antes de que Claude lea, busque o escriba archivos `.env`, llaves privadas, certificados y carpetas de credenciales | Borra de la conversación un secreto que ya esté en ella: si tú lo pegaste o Claude lo escribió, Claude ya lo conoce |
| Te pregunta antes de un comando que nombre esos archivos o que pueda mostrar variables de entorno con secretos (`printenv`, `env`, `echo $API_KEY`, `docker compose config`) | Frena a quien rodee los filtros a propósito, por ejemplo con un script que abra el archivo sin nombrarlo, ni revisa las búsquedas sobre una carpeta completa |
| En modo estricto, bloquea que Claude lea o busque en esos archivos | Reemplaza el sandbox de Claude Code, un contenedor ni una máquina virtual |
| Explica cada aviso en español, con el archivo y el motivo | Protege contra fallas del propio Claude Code ni de otros plugins instalados |
| No envía datos a ningún lado: no tiene telemetría ni hace llamadas de red, y el CI lo verifica en cada cambio | Interviene si Node.js no está instalado o el hook falla: en ese caso Claude Code deja pasar la acción y muestra el aviso `hook failed` |

## Instalación

En Claude Code:

```text
/plugin marketplace add cristianamad0/cabrestero
/plugin install cabrestero@cabrestero
```

Requisitos: Node.js 20 o superior en el `PATH`, porque el Guardián corre con `node`. El plugin pasa `claude plugin validate --strict` con Claude Code 2.1.337 y 2.1.341.

Antes de instalar puedes leer todo lo que corre en tu equipo: `hooks/hooks.json` y los dos archivos de `scripts/`.

**Actualizar** desde una versión anterior: en la app de escritorio, abre Configuración → Plugins → Cabrestero → **Actualizar**. Desde la terminal:

```bash
claude plugin marketplace update cabrestero
claude plugin update cabrestero@cabrestero
```

Después abre una sesión nueva, porque los hooks se cargan al iniciar.

## El Guardián

Corre antes de cada llamada a estas herramientas y decide así:

| Herramienta | Si la llamada toca algo sensible | En modo estricto |
| --- | --- | --- |
| `Read`, `Grep` | Te pregunta si sigue | Lo bloquea y le explica el motivo a Claude |
| `Write`, `Edit` | Te pregunta si sigue | Te pregunta si sigue |
| `Bash`, `PowerShell` | Te pregunta si sigue | Te pregunta si sigue |
| `Glob` y las demás | No interviene. `Glob` solo lista nombres; no lee contenido | No interviene |

Esto es lo que ves cuando Claude quiere leer un `.env`:

> Cabrestero · Guardián (plugin): Claude quiere leer .env (parece un archivo .env). Puede contener secretos y, si lo permites, el resultado entra a la conversación. ¿Lo permites? Para apagarlo, desactiva el plugin Cabrestero en /plugin.

**Archivos sensibles:**

- `.env`, `.env.*`, `*.env` y `.envrc`, excepto las plantillas `.env.example`, `.env.sample`, `.env.template`, `.env.dist` y `.env.defaults`.
- Llaves SSH privadas: `id_rsa`, `id_ed25519`, `id_ecdsa` e `id_dsa`. Las `.pub` no.
- Llaves y certificados: `*.pem`, `*.key`, `*.p12`, `*.pfx`, `*.jks`, `*.keystore` y `*.ppk`.
- Carpetas de credenciales: `.ssh/`, `.gnupg/`, `.aws/`, `.azure/`, `.kube/`, `.config/gcloud/`, `.config/gh/` y `.docker/config.json`.
- Archivos de credenciales: `.git-credentials`, `.netrc`, `_netrc`, `.pgpass`, `.npmrc`, `.pypirc` y `credentials.json`.

**Comandos que vuelcan variables de entorno:** muchas herramientas cargan el `.env` en las variables de entorno, así que mostrarlas puede mostrar tus secretos sin nombrar el archivo. El Guardián pregunta ante `printenv` y `env` sin argumentos, `export -p`, `docker compose config`, `Get-ChildItem env:` y cualquier variable cuyo nombre tenga `KEY`, `TOKEN`, `SECRET`, `PASSWORD`, `AUTH` o `CREDENTIAL`, como `$GITHUB_TOKEN`. Deja pasar `printenv PATH`, `echo $HOME` o `env DEBUG=1 npm test`.

Reconoce rutas de Linux, macOS y Windows, sin importar mayúsculas.

**Falso positivo conocido:** un comando como `echo ".env" >> .gitignore` también pregunta, porque nombra `.env`. Es intencional: es preferible preguntar de más que de menos.

### Configuración

- **Modo estricto:** en Claude Code, corre `/plugin configure cabrestero@cabrestero` y activa **Modo estricto**.
- **Apagarlo por una sesión:** abre Claude Code con la variable `CABRESTERO_GUARDIAN=apagado`.
- **Apagarlo del todo:** desactiva el plugin en `/plugin`.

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

Y una regla de oro: no le pegues secretos a Claude en el chat. Lo que entra a la conversación ya no lo puede proteger ningún plugin.

## Transparencia

- [PERMISOS.md](PERMISOS.md) dice qué lee, qué escribe y qué ejecuta cada pieza.
- El código que corre en tu equipo no importa ningún módulo de Node. El CI falla si eso cambia o si aparece algo que pueda usar la red ([verificar-sin-red.mjs](.github/scripts/verificar-sin-red.mjs)).
- Cada versión anota en el [CHANGELOG](CHANGELOG.md) qué permisos cambiaron.

## Seguridad

Para reportar una vulnerabilidad en privado, sigue [SECURITY.md](SECURITY.md). Las prácticas del repositorio se miden con [OpenSSF Scorecard](https://scorecard.dev/viewer/?uri=github.com/cristianamad0/cabrestero).

## Hoja de ruta

- **Guardián:** avisar cuando pegues en el chat algo que parece una llave, avisar cuando el sandbox de Claude Code esté apagado y llevar un registro local de las acciones.
- **Auditor de plugins:** revisar otros plugins antes de instalarlos y entregar un informe de permisos.
- **Módulos opcionales:** flujo de trabajo con PRs, repos profesionales, publicación de paquetes, modo tutor y "Hecho para Colombia".

## Desarrollo

```bash
node --test test/guardian.test.mjs        # pruebas
node .github/scripts/verificar-sin-red.mjs  # cero red
claude plugin validate . --strict           # validación oficial
claude --plugin-dir .                       # probarlo sin instalar
```

## Licencia

[MIT](LICENSE).

## In English

Cabrestero is a Spanish-first Claude Code plugin focused on security and transparency. Its first module, the Guardian, is a `PreToolUse` hook that asks you before Claude reads, searches, or writes secret files (`.env`, private keys, certificates, credential folders), or runs a command that names them or dumps environment variables. An optional strict mode blocks reads instead of asking. It has no telemetry and makes no network calls; CI enforces that the hook code imports no modules, and tests run on Windows, macOS, and Linux. It is one layer of defense, not a sandbox. Install with `/plugin marketplace add cristianamad0/cabrestero` and `/plugin install cabrestero@cabrestero`.
