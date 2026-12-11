# Seguridad

## Versiones con soporte

Solo la última versión publicada recibe correcciones. Si usas una anterior, actualiza antes de reportar.

## Cómo reportar una vulnerabilidad

**No abras un issue público.** Repórtala en privado en [github.com/cristianamad0/cabrestero/security/advisories/new](https://github.com/cristianamad0/cabrestero/security/advisories/new), que es la opción *Report a vulnerability* de la pestaña *Security* ([cómo funciona](https://docs.github.com/es/code-security/how-tos/report-and-fix-vulnerabilities/report-privately)). Incluye la versión de Cabrestero, la versión de Claude Code, tu sistema operativo, cómo reproducirlo y qué impacto tiene.

Respondo en un plazo de 7 días. Si se confirma, publico una versión corregida y lo anoto en el `CHANGELOG.md`.

## Qué cuenta como vulnerabilidad

- Que el Guardián deje pasar sin preguntar un `Read`, un `Grep`, una escritura o un comando sobre un archivo que su lista marca como sensible, o que en modo estricto no bloquee `Read` y `Grep` sobre ese archivo.
- Que un aviso del Guardián muestre una clave completa.
- Que el plugin use la red, escriba archivos o lance procesos que no estén en [PERMISOS.md](PERMISOS.md).
- Cualquier forma de hacer que el plugin ejecute código de un tercero.

## Qué no cuenta

- Los rodeos que el README ya declara fuera de alcance, como un script que abre el archivo por su cuenta o un `grep -r` sobre una carpeta completa. Si tienes una idea para cubrirlos mejor, abre un issue normal.
- Los falsos positivos, como un comando que pide confirmación sin necesidad: repórtalos como un issue normal.
