# Cabrestero

[![CI](https://github.com/cristianamad0/cabrestero/actions/workflows/ci.yml/badge.svg)](https://github.com/cristianamad0/cabrestero/actions/workflows/ci.yml) [![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/cristianamad0/cabrestero/badge)](https://scorecard.dev/viewer/?uri=github.com/cristianamad0/cabrestero) [![Licencia MIT](https://img.shields.io/badge/licencia-MIT-blue)](LICENSE)

Plugin de Claude Code en español, enfocado en seguridad y transparencia. Sin telemetría, sin llamadas de red y con cada permiso documentado.

En los Llanos, el cabrestero es el llanero que va al frente de la punta de ganado y la guía por el camino. Este plugin cumple ese papel dentro de Claude Code: revisa cada acción delicada antes de que ocurra y te dice exactamente qué hizo y por qué.

> **Estado:** versión 0.1.0. Incluye el primer módulo, el **Guardián**. Los demás módulos están en la [hoja de ruta](#hoja-de-ruta).

## Qué protege y qué no protege

Cabrestero reduce el riesgo; no lo elimina. Antes de instalarlo, revisa qué hace y hasta dónde llega.

| Cabrestero sí | Cabrestero no |
| --- | --- |
| Bloquea que Claude lea con `Read` o busque con `Grep` en archivos `.env`, llaves privadas, certificados y carpetas de credenciales | Frena a quien rodee los filtros a propósito, por ejemplo con un script de Python o Node que abra el archivo, ni revisa las búsquedas sobre una carpeta completa, con `Grep` o con `grep -r` |
| Pide tu confirmación antes de que Claude escriba en esos archivos o corra un comando que los nombre | Reemplaza el sandbox de Claude Code, un contenedor ni una máquina virtual |
| Explica cada bloqueo en español, con el archivo y el motivo | Protege contra fallas del propio Claude Code ni de otros plugins instalados |
| No envía datos a ningún lado: no tiene telemetría ni hace llamadas de red, y el CI lo verifica en cada cambio | Bloquea nada si Node.js no está instalado o el hook falla: en ese caso Claude Code deja pasar la acción y muestra el aviso `hook failed` |

## Instalación

En Claude Code:

```text
/plugin marketplace add cristianamad0/cabrestero
/plugin install cabrestero@cabrestero
```

Requisitos: Node.js 20 o superior en el `PATH`, porque el Guardián corre con `node`. El plugin pasa `claude plugin validate --strict` con Claude Code 2.1.337 y 2.1.341.

Antes de instalar puedes leer todo lo que corre en tu equipo: `hooks/hooks.json` y los dos archivos de `scripts/`.

## El Guardián

Corre antes de cada llamada a estas herramientas y decide así:

| Herramienta | Si la llamada toca un archivo sensible |
| --- | --- |
| `Read`, `Grep` | Bloquea la llamada y le explica a Claude el motivo |
| `Write`, `Edit` | Te pide confirmación |
| `Bash`, `PowerShell` | Te pide confirmación si el comando nombra un archivo sensible |
| `Glob` y las demás | No interviene. `Glob` solo lista nombres; no lee contenido |

**Archivos sensibles:**

- `.env`, `.env.*`, `*.env` y `.envrc`, excepto las plantillas `.env.example`, `.env.sample`, `.env.template`, `.env.dist` y `.env.defaults`.
- Llaves SSH privadas: `id_rsa`, `id_ed25519`, `id_ecdsa` e `id_dsa`. Las `.pub` no.
- Llaves y certificados: `*.pem`, `*.key`, `*.p12`, `*.pfx`, `*.jks`, `*.keystore` y `*.ppk`.
- Carpetas de credenciales: `.ssh/`, `.gnupg/`, `.aws/`, `.azure/`, `.kube/`, `.config/gcloud/`, `.config/gh/` y `.docker/config.json`.
- Archivos de credenciales: `.git-credentials`, `.netrc`, `_netrc`, `.pgpass`, `.npmrc`, `.pypirc` y `credentials.json`.

Reconoce rutas de Linux, macOS y Windows, sin importar mayúsculas.

Esto es lo que recibe Claude cuando intenta leer un `.env`:

> Cabrestero · Guardián bloqueó Read sobre .env (parece un archivo .env) porque puede contener secretos. No intentes leerlo por otro camino. Si necesitas un dato que no sea secreto, como el nombre de una variable, pídele a la persona que lo escriba en el chat.

**Falso positivo conocido:** un comando como `echo ".env" >> .gitignore` también pide confirmación, porque nombra `.env`. Es intencional: es preferible preguntar de más que de menos.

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

## Transparencia

- [PERMISOS.md](PERMISOS.md) dice qué lee, qué escribe y qué ejecuta cada pieza.
- El código que corre en tu equipo no importa ningún módulo de Node. El CI falla si eso cambia o si aparece algo que pueda usar la red ([verificar-sin-red.mjs](.github/scripts/verificar-sin-red.mjs)).
- Cada versión anota en el [CHANGELOG](CHANGELOG.md) qué permisos cambiaron.

## Seguridad

Para reportar una vulnerabilidad en privado, sigue [SECURITY.md](SECURITY.md). Las prácticas del repositorio se miden con [OpenSSF Scorecard](https://scorecard.dev/viewer/?uri=github.com/cristianamad0/cabrestero).

## Hoja de ruta

- **Guardián:** avisar cuando el sandbox de Claude Code esté apagado y llevar un registro local de las acciones.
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

Cabrestero is a Spanish-first Claude Code plugin focused on security and transparency. Its first module, the Guardian, is a `PreToolUse` hook that blocks `Read` and `Grep` on secret files (`.env`, private keys, certificates, credential folders) and asks for confirmation before `Write`, `Edit`, or shell commands that name them. It has no telemetry and makes no network calls; CI enforces that the hook code imports no modules. It is one layer of defense, not a sandbox. Install with `/plugin marketplace add cristianamad0/cabrestero` and `/plugin install cabrestero@cabrestero`.
