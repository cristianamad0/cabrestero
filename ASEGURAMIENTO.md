# Caso de aseguramiento de Cabrestero

Este documento explica por qué se puede confiar en Cabrestero y hasta dónde. Describe sus amenazas, sus límites de confianza, cómo aplica los principios de diseño seguro y cómo contrarresta las debilidades más comunes, con la evidencia de cada punto. Lo que el plugin promete a quien lo usa está en la sección [Qué protege y qué no protege](README.md#qué-protege-y-qué-no-protege) del README.

## Afirmación

Instalar Cabrestero no agrega riesgos a tu equipo, y reduce la probabilidad de que Claude lea, muestre o escriba un secreto sin que tú lo decidas.

Se sostiene en tres partes:

1. El plugin no puede hacer daño: no abre archivos, no escribe en disco, no lanza procesos y no usa la red.
2. El plugin hace lo que dice: sus reglas están probadas y el fuzzing busca entradas que las rompan.
3. Lo que se publica es lo que se revisó: los cambios entran por PR a una rama protegida, con revisiones automáticas, y la distribución es por GitHub sobre HTTPS.

## Amenazas

| Amenaza | Ejemplo | Qué hace Cabrestero |
| --- | --- | --- |
| Claude toca un secreto por error o por una instrucción escondida en un archivo (inyección de prompt) | Claude decide leer `.env` o ejecutar `printenv` | Te pregunta antes, con el archivo y el motivo. En modo estricto, bloquea la lectura |
| Claude escribe una clave real en el código | Copia una clave de producción de Stripe en un archivo de configuración | Te pregunta antes de escribirla |
| La persona pega una clave por descuido | Pega un token de GitHub en el chat | Detiene el mensaje antes de que llegue a Claude |
| Una entrada armada para romper el Guardián | Un texto enorme o diseñado para que una expresión regular tarde minutos y el hook pase su límite de tiempo | Límite de 5 millones de caracteres, expresiones regulares revisadas por CodeQL y probadas contra entradas adversas |
| Un aviso que filtra la clave que quería proteger | El nombre de un archivo que contiene una clave | Todo lo que se muestra pasa por el enmascarado |
| Un cambio malicioso al plugin | Un PR que agrega una llamada de red | Rama `main` protegida, CI obligatorio, `npm run verificar`, CodeQL y revisión del mantenedor |

**Fuera de alcance**, como dice el README: alguien que rodea los filtros a propósito (por ejemplo, con un script que abre el archivo sin nombrarlo), fallas del propio Claude Code o de otros plugins, y secretos que ya están en la conversación.

## Límites de confianza

1. **Claude Code → Guardián.** El JSON que llega por la entrada estándar no es confiable: puede traer texto escrito por un atacante a través de un archivo que Claude leyó. El Guardián revisa el tipo de cada campo y trata todo como texto; nunca lo ejecuta ni lo usa para abrir algo.
2. **Guardián → tu equipo.** El Guardián no cruza este límite: solo puede leer su entrada y cinco variables de entorno, y solo puede escribir su respuesta. `npm run verificar` revisa en cada cambio que el código no importe módulos de Node ni use la red.
3. **Contribuciones → `main`.** El código de un PR corre en el CI sin secretos, con un token de solo lectura y sin `pull_request_target`. Para llegar a `main` necesita los 12 chequeos en verde.
4. **GitHub → tu equipo.** Claude Code descarga el plugin desde GitHub por HTTPS. Desde la 0.4.2, cada release trae su paquete firmado con Sigstore para verificarlo (ver SECURITY.md).

## Principios de diseño seguro

| Principio | Cómo se aplica |
| --- | --- |
| Mínimo privilegio | El Guardián no tiene más acceso que su entrada y su salida. El manifiesto declara que no se conecta a ningún servidor |
| Valores seguros por defecto | La revisión de claves y la de mensajes vienen encendidas. Ante un hallazgo, la decisión por defecto es preguntar |
| Mediación completa | Cada llamada a las ocho herramientas que pueden tocar secretos y cada mensaje pasan por el Guardián |
| Economía del mecanismo | Tres archivos de código y cero dependencias. Se puede leer todo en una tarde |
| Diseño abierto | El código es MIT y público, y no depende de nada secreto para funcionar |
| Separación | La entrada y la salida están solo en `guardian.mjs`; las reglas son funciones puras |
| Aceptabilidad | Avisos cortos y claros, en español o en inglés, para que nadie apague el plugin por molesto |

Hay un límite que no depende de Cabrestero: si el Guardián falla (por ejemplo, porque Node.js no está instalado), Claude Code deja pasar la acción. Para reducir ese riesgo, el fuzzing comprueba que el Guardián nunca lance una excepción, y el README lo declara.

## Debilidades comunes y contramedidas

| Debilidad | Contramedida | Evidencia |
| --- | --- | --- |
| Entrada sin validar (CWE-20) | Cada campo se revisa con `typeof`; una entrada inesperada no produce aviso ni error | El fuzzing manda entradas de cualquier tipo (números, listas, `null`, textos al azar) y exige que nunca fallen |
| Expresiones regulares que se cuelgan (CWE-1333) | Patrones sin retroceso exponencial y límite de tamaño | CodeQL (`js/redos`) revisa cada PR: en diciembre de 2026 encontró un caso en el patrón de llaves privadas, corregido con su prueba de regresión (#23). El fuzzing exige menos de 250 ms por llamada y menos de 2 s con textos enormes |
| Exponer un secreto en un mensaje (CWE-200, CWE-532) | Enmascarado de toda clave y de los nombres de archivo que muestra un aviso | El fuzzing revisa que ninguna clave generada aparezca en un aviso; pruebas de regresión |
| Inyección de comandos (CWE-78) | El plugin no lanza procesos ni arma comandos | `npm run verificar` |
| Inyección de código (CWE-94) | Sin `eval` ni `new Function` | ESLint con `no-eval`, `no-implied-eval` y `no-new-func` |
| Dependencias comprometidas (CWE-1357) | Cero dependencias en el plugin; herramientas de desarrollo y acciones de GitHub fijadas por hash | Lockfile con hashes, acciones fijadas por SHA, Dependabot con 7 días de espera, Scorecard |
| Credenciales en el repositorio (CWE-798) | Las claves de prueba se arman en tiempo de ejecución | Secret scanning y protección de push de GitHub activos |
| Workflows inseguros | Permisos mínimos, sin `pull_request_target`, credenciales del checkout sin guardar | CodeQL para GitHub Actions y Scorecard |

## Riesgos que quedan

- El factor bus del proyecto es 1; el plan para subirlo está en [GOVERNANCE.md](GOVERNANCE.md).
- Las versiones anteriores a la 0.4.2 no están firmadas.
- Las listas de archivos y de formatos de claves pueden quedarse cortas. Un falso negativo se reporta como dice [SECURITY.md](SECURITY.md).

## In English

Claim: installing Cabrestero adds no risk to your machine and lowers the chance that Claude reads, shows or writes a secret without your decision. It rests on three legs: the plugin cannot do harm (no file access, no disk writes, no processes, no network), it does what it says (tests plus fuzzing), and what ships is what was reviewed (protected main branch, required CI, HTTPS distribution). Threats covered: Claude touching secrets by mistake or prompt injection, keys written into code, keys pasted by the user, adversarial input (ReDoS, huge text), warnings leaking keys, malicious pull requests. Trust boundaries: untrusted hook JSON, the hook's minimal access, contributions to main, and GitHub to the user. It applies least privilege, safe defaults, complete mediation, economy of mechanism, open design, separation and psychological acceptability, and counters CWE-20, CWE-1333 (CodeQL found one ReDoS in the private key pattern in December 2026, fixed with a regression test in #23), CWE-200/532, CWE-78, CWE-94, CWE-1357 and CWE-798. Remaining risks: bus factor 1, releases before 0.4.2 are unsigned, and incomplete key or file lists.
