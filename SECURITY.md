# Seguridad

## Versiones con soporte

Solo la última versión publicada recibe correcciones. Si usas una anterior, actualiza antes de reportar.

## Verificar una versión

Desde la 0.4.2, cada release trae tres archivos que adjunta el workflow [`release.yml`](.github/workflows/release.yml) al publicarse:

- `cabrestero-vX.Y.Z.tar.gz`: el código exacto del tag.
- `cabrestero-vX.Y.Z.tar.gz.sha256`: su huella SHA-256.
- `cabrestero-vX.Y.Z.tar.gz.sigstore.json`: la atestación de procedencia firmada con [Sigstore](https://www.sigstore.dev/). No hay una llave privada guardada en ningún lado: el certificado de la firma identifica al workflow y al tag que la produjeron.

Para comprobar que el paquete viene de este repositorio y de ese workflow, descarga el paquete y su firma, y usa la [CLI de GitHub](https://cli.github.com/):

```bash
gh attestation verify cabrestero-vX.Y.Z.tar.gz \
  --bundle cabrestero-vX.Y.Z.tar.gz.sigstore.json \
  --repo cristianamad0/cabrestero \
  --signer-workflow cristianamad0/cabrestero/.github/workflows/release.yml
```

Sin `--bundle`, la CLI busca la atestación en GitHub. Para comparar con lo que instalaste, el contenido del paquete es el mismo del tag `vX.Y.Z` del repositorio.

## Cómo reportar una vulnerabilidad

**No abras un issue público.** Repórtala en privado en [github.com/cristianamad0/cabrestero/security/advisories/new](https://github.com/cristianamad0/cabrestero/security/advisories/new), que es la opción *Report a vulnerability* de la pestaña *Security* ([cómo funciona](https://docs.github.com/es/code-security/how-tos/report-and-fix-vulnerabilities/report-privately)). Incluye la versión de Cabrestero, la versión de Claude Code, tu sistema operativo, cómo reproducirlo y qué impacto tiene.

Respondo en un plazo de 7 días.

## Qué pasa con tu reporte

1. **Recibo y confirmo.** En 7 días te respondo en el mismo aviso privado que el reporte llegó y si pude reproducirlo.
2. **Evalúo.** Decido la gravedad según lo que permite hacer y a quién afecta, y te cuento la conclusión.
3. **Corrijo en privado.** La corrección se prepara en el aviso de seguridad de GitHub, con sus pruebas, sin publicar detalles antes de tiempo. Si quieres, puedes revisarla.
4. **Publico.** Sale una versión corregida, se anota en el `CHANGELOG.md` y se publica el aviso de seguridad, con un CVE cuando corresponde.

Si el reporte no se confirma, te explico por qué y cerramos el aviso.

## Crédito

Quien reporta una vulnerabilidad confirmada aparece con su nombre o su usuario de GitHub en el aviso de seguridad y en el `CHANGELOG.md` de la versión que la corrige, salvo que pida quedar en el anonimato.

## Qué cuenta como vulnerabilidad

- Que el Guardián deje pasar sin preguntar un `Read`, un `Grep`, una escritura o un comando sobre un archivo que su lista marca como sensible, o que en modo estricto no bloquee `Read` y `Grep` sobre ese archivo.
- Que un aviso del Guardián muestre una clave completa.
- Que el plugin use la red, escriba archivos o lance procesos que no estén en [PERMISOS.md](PERMISOS.md).
- Cualquier forma de hacer que el plugin ejecute código de un tercero.

## Qué no cuenta

- Los rodeos que el README ya declara fuera de alcance, como un script que abre el archivo por su cuenta o un `grep -r` sobre una carpeta completa. Si tienes una idea para cubrirlos mejor, abre un issue normal.
- Los falsos positivos, como un comando que pide confirmación sin necesidad: repórtalos como un issue normal.
