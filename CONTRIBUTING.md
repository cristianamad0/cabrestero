# Cómo contribuir a Cabrestero

Gracias por querer mejorar Cabrestero. Esta guía dice cómo reportar errores, cómo proponer cambios y qué necesita un cambio para entrar. Al participar aceptas el [código de conducta](CODE_OF_CONDUCT.md); [GOVERNANCE.md](GOVERNANCE.md) explica cómo se toman las decisiones.

## Obtener Cabrestero

La instalación está en el [README](README.md#instalación). El código está en [github.com/cristianamad0/cabrestero](https://github.com/cristianamad0/cabrestero).

## Reportar un error o proponer una idea

Abre un [issue](https://github.com/cristianamad0/cabrestero/issues/new/choose) con la plantilla que corresponda:

- **Error:** algo no funciona como dice el README.
- **Falso positivo:** el Guardián preguntó por algo que no tiene secretos. Incluye la herramienta (`Read`, `Bash`...) y la ruta o el comando, sin datos reales.
- **Idea:** algo nuevo que te gustaría que hiciera.

**Nunca pegues una clave, un token o un `.env` real en un issue.** Si encontraste una forma de saltarte el Guardián o cualquier otro problema de seguridad, no abras un issue público: sigue [SECURITY.md](SECURITY.md).

Puedes escribir en español o en inglés. *Issues and pull requests in English are welcome.*

## Proponer un cambio

1. Para un cambio grande, abre primero un issue y conversemos el enfoque.
2. Haz un fork y crea una rama desde `main`.
3. Un PR por cambio: es más fácil de revisar y de deshacer.
4. Llena la plantilla del PR, incluida la sección de permisos.
5. El CI tiene que pasar en Windows, macOS y Linux. El mantenedor revisa el PR antes de unirlo.

Al contribuir, aceptas que tu aporte se publique bajo la [licencia MIT](LICENSE) del proyecto.

### Certificado de origen (DCO)

Cada commit lleva la línea `Signed-off-by` con tu nombre y tu correo. Con ella certificas que tienes derecho a aportar ese código bajo la licencia del proyecto, como dice el [Developer Certificate of Origin 1.1](https://developercertificate.org/). Git la agrega solo con `git commit -s`. El CI lo revisa en cada PR (trabajo *Certificado de origen (DCO)*): la línea tiene que llevar el mismo correo del autor del commit. Si te faltó, `git rebase --signoff main` la agrega a todos tus commits.

## Qué necesita un cambio para entrar

### Pruebas

Esta es la política de pruebas del proyecto: **todo cambio de comportamiento trae sus pruebas en el mismo PR.**

- Una regla o un formato de clave nuevo trae al menos una prueba que lo detecta y otra con un caso parecido que no debe generar aviso, para cuidar los falsos positivos.
- Un error corregido trae una prueba que fallaba antes de la corrección.
- Las claves de prueba se arman en tiempo de ejecución, por pedazos (mira `CLAVES` en `test/guardian.test.mjs`). Así el repositorio no tiene cadenas con forma de clave real.
- `npm test` corre las pruebas y el fuzzing. Las pruebas cubren el 100 % de las líneas de `scripts/`, salvo los errores del sistema de archivos que no se pueden provocar en una prueba (marcados con `node:coverage ignore`); un cambio no debe bajar esa cobertura. `npm run cobertura` la mide y falla si baja del 100 %; el CI la corre en cada cambio.
- Una regla nueva del Auditor necesita su prueba en `test/auditor.test.mjs`, y Cabrestero debe seguir revisándose a sí mismo sin hallazgos altos.

### Revisiones automáticas

```bash
npm test                           # pruebas y fuzzing
npm ci --prefix .github/validar    # una vez: instala ESLint y Claude Code fijados por hash
npm run lint                       # ESLint sin errores
npm run verificar                  # el código del plugin no usa la red ni lanza procesos, y solo el registro escribe
npm run cobertura                  # las pruebas recorren el 100 % de las líneas de scripts/
reuse lint                         # cada archivo tiene copyright y licencia (pip install reuse)
.github/validar/node_modules/.bin/claude plugin validate . --strict
```

### Reglas del plugin

- **Sin dependencias en el código que corre en tu equipo.** Los archivos de `scripts/` solo importan archivos propios: nada de `node:`, npm, red, procesos ni `eval`. `npm run verificar` lo revisa.
- **Transparencia.** Si el cambio altera lo que el plugin lee, escribe, ejecuta o qué variables de entorno usa, actualiza [PERMISOS.md](PERMISOS.md) y la sección "Permisos" del [CHANGELOG](CHANGELOG.md).
- **Avisos cortos y en dos idiomas.** Un aviso que ve la persona cabe en unas tres líneas (una prueba falla si pasa de 240 caracteres) y tiene versión en español y en inglés (`TEXTOS` y `NOMBRES_EN` en `scripts/guardian-reglas.mjs`).
- **Nunca mostrar una clave completa** en un aviso. El fuzzing lo revisa.
- **Licencia en cada archivo.** Un archivo de código nuevo empieza con el encabezado SPDX, igual que los demás (las etiquetas `SPDX-FileCopyrightText` y `SPDX-License-Identifier`, con la licencia MIT). `reuse annotate` lo agrega y el CI lo revisa con REUSE.
- **CHANGELOG.** Anota el cambio en la sección "Sin publicar".

### Dependencias

- **El plugin no tiene dependencias.** Lo que corre en tu equipo (`scripts/`) solo usa JavaScript de Node y archivos propios; `npm run verificar` lo revisa en cada cambio.
- **Herramientas de desarrollo.** ESLint y la versión de Claude Code con la que se valida el plugin están en `.github/validar/package.json`, con versión exacta. El CI las instala con `npm ci` desde `package-lock.json`, que guarda el hash de cada paquete.
- **Acciones de GitHub.** Se fijan por el SHA del commit, con la versión en un comentario.
- **Antes de agregar una**, pregúntate si se puede resolver con pocas líneas propias. Si no, revisa que tenga mantenimiento activo, una licencia compatible con MIT y un buen historial de seguridad (por ejemplo, en [OpenSSF Scorecard](https://scorecard.dev/)), y explícalo en el PR.
- **Seguimiento.** Dependabot propone cada semana las actualizaciones de las acciones y de las herramientas, con 7 días de espera después de cada versión nueva, y Scorecard revisa si alguna tiene vulnerabilidades conocidas.

### Estilo

ESLint (`.github/validar/eslint.config.mjs`) define el estilo. Los comentarios y los mensajes del código van en español; también se aceptan en inglés.

## Versiones

Cabrestero usa [versionado semántico](https://semver.org/lang/es/). La versión está en `.claude-plugin/plugin.json` y cada versión publicada tiene su entrada en el CHANGELOG y su tag de git.

## In English

Report bugs, false positives and ideas through the issue templates; report security problems privately as described in SECURITY.md. Participation is covered by the code of conduct (CODE_OF_CONDUCT.md) and decisions follow GOVERNANCE.md. To contribute: fork, branch from `main`, one pull request per change, CI green, and sign off every commit (`git commit -s`, Developer Certificate of Origin 1.1). Every behavior change must include tests in the same pull request (a new rule or key format needs a test that detects it and one that must not trigger), build fake keys at runtime, keep `scripts/` free of dependencies and network access (`npm run verificar`); development tools are pinned by hash and tracked by Dependabot, and a new one needs a reason in the pull request; keep ESLint clean (`npm run lint`), start new code files with the SPDX header (`reuse lint`), update PERMISOS.md when the plugin's permissions change, and add an English version of any new message. Contributions are licensed under MIT.
