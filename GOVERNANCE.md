# Gobierno de Cabrestero

Este documento explica cómo se toman las decisiones en Cabrestero, quién tiene cada rol y qué pasa si el mantenedor deja de estar disponible. Se cambia con un PR, como cualquier otro archivo.

## Modelo

Cabrestero es un proyecto con un solo mantenedor. El mantenedor toma la decisión final sobre qué entra al proyecto, pero las decisiones se toman en público:

- Toda propuesta se discute en un issue o en un PR, nunca en privado. La única excepción son los reportes de vulnerabilidades, que siguen [SECURITY.md](SECURITY.md) hasta que se publica la corrección.
- Un cambio grande (un módulo nuevo, algo que cambie los permisos del plugin o la forma de instalarlo) empieza con un issue donde se explica el enfoque antes de escribir código.
- El mantenedor explica en el issue o en el PR por qué acepta o rechaza una propuesta.

Cuando hay que elegir entre dos caminos, estas prioridades deciden, en este orden:

1. **Seguridad de quien usa el plugin.** Ningún cambio puede hacer que Cabrestero muestre una clave, deje pasar algo que antes preguntaba sin avisarlo en el CHANGELOG o use la red.
2. **Transparencia.** Todo lo que el plugin lee, escribe o ejecuta está documentado en [PERMISOS.md](PERMISOS.md).
3. **Pocas molestias.** Un aviso solo aparece cuando hay una razón concreta.
4. **Sencillez.** Sin dependencias en el código que corre en tu equipo.

## Roles y responsabilidades

| Rol | Quién | Responsabilidades |
| --- | --- | --- |
| Mantenedor | Cristian Amado ([@cristianamad0](https://github.com/cristianamad0)) | Revisa y une los PRs, publica las versiones, atiende los reportes de seguridad y de conducta, administra el repositorio, sus permisos y la protección de `main`, y mantiene las respuestas de la insignia de OpenSSF Best Practices |
| Contribuidor | Cualquier persona que abra un issue o un PR | Sigue [CONTRIBUTING.md](CONTRIBUTING.md) y el [código de conducta](CODE_OF_CONDUCT.md) |
| Usuario | Quien instala el plugin | Reporta errores y falsos positivos con las plantillas de issues |

Quien contribuya de forma constante con PRs revisados y unidos puede ser invitado como mantenedor. Un mantenedor nuevo recibe permiso de escritura primero y de administración después, y queda anotado en esta tabla con un PR.

## Acceso a recursos sensibles

| Recurso | Quién tiene acceso |
| --- | --- |
| Administración del repositorio en GitHub: permisos, protección de `main` y configuración de seguridad | Cristian Amado |
| Publicar releases. La firma la hace el workflow `release.yml` con Sigstore, sin llaves guardadas | Cristian Amado |
| Reportes privados de vulnerabilidades (avisos de seguridad de GitHub) | Cristian Amado |
| Correo de reportes de conducta | Cristian Amado |
| Proyecto 18016 en bestpractices.dev y registro en REUSE | Cristian Amado |

El repositorio no guarda secretos, ni en el código ni en GitHub Actions, y el proyecto no tiene cuentas para publicar paquetes. Cuando alguien reciba o pierda uno de estos accesos, esta tabla se actualiza con un PR.

## Continuidad del proyecto

Hoy el mantenedor es la única persona con permiso de administración, así que el factor bus del proyecto es 1. Mientras eso cambia:

- El código es MIT y está completo en GitHub. Cualquier persona puede hacer un fork y seguir el proyecto sin pedir permiso.
- Todo lo necesario para publicar una versión está en el repositorio: las pruebas, el CI, la validación del plugin y el proceso del CHANGELOG. No hay credenciales ni pasos guardados fuera de GitHub.
- El objetivo es sumar una segunda persona con permiso de administración, o designarla como sucesora de la cuenta en GitHub, para que pueda crear y cerrar issues, aceptar cambios y publicar versiones en menos de una semana si el mantenedor falta.

## In English

Cabrestero has a single maintainer, Cristian Amado (@cristianamad0), who makes the final call. Decisions are made in public issues and pull requests (security reports excepted, see SECURITY.md), large changes start with an issue, and the maintainer explains every acceptance or rejection. Priorities, in order: user safety, transparency, few interruptions, simplicity. Sustained contributors can be invited as maintainers. Today only the maintainer has access to sensitive resources (repository administration, releases, private vulnerability reports, the conduct reporting address, the bestpractices.dev and REUSE entries); there are no stored secrets or package publishing accounts. The bus factor is currently 1: the code is MIT and complete on GitHub, nothing needed to release lives outside the repository, and the goal is to add a second person with admin access or a designated account successor.
