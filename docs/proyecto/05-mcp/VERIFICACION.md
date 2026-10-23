# Verificación de implementación — etapa 05

Fecha: 2026-10-15. Working tree sobre e88a91b80c55936746621fe2eea1d8309c06ef00, sin commit nuevo. Esta evidencia corresponde a implementación; no es una auditoría de cierre.

## Entorno y reproducción

Windows, Node.js 24.19.0 del runtime de Codex. Los comandos siguientes usan ese ejecutable; el Node del sistema tuvo restricciones de red en comprobaciones anteriores.

```powershell
$node = 'C:/Users/Juank de Gorvet/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node.exe'
& $node --test test/*.test.js
& $node --test test/mcp.test.js test/gmail-mcp.test.js
& $node scripts/check.js
& $node examples/mcp-agent.js
& $node examples/gmail-agent.js
& $node 'C:/Program Files/nodejs/node_modules/npm/bin/npm-cli.js' audit --json
```

## Resultados observados

| Comprobación | Resultado | Artefacto |
|---|---|---|
| Suite completa final | exit 0; 93 pruebas, 92 aprobadas, 0 fallidas, 1 omitida | REGRESSION.txt |
| MCP y Gmail focalizadas | exit 0; 10 aprobadas | FOCUSED-FINAL.txt |
| Sintaxis | exit 0 | CHECK.txt |
| Demo MCP | exit 0; completed, respuesta de proceso diferente | DEMO.json |
| Demo Gmail local | exit 1; failed, cero consultas completadas; no existe sesión autorizada | GMAIL-DEMO.json |
| Dependencias | exit 0; cero vulnerabilidades reportadas | DEPENDENCIES.json |

La omisión es la prueba histórica de enlace simbólico de archivo por privilegios de Windows; no es una omisión MCP. TESTS.txt, TESTS-FINAL.txt y FOCUSED-TESTS.txt conservan ejecuciones anteriores; REGRESSION.txt y FOCUSED-FINAL.txt corresponden al código final.

## Sensibilidad y alcance

- stdio ejecuta un servidor real con el SDK MCP oficial en un proceso hijo. La prueba obtiene su PID y comprueba que desaparece al cerrar. Una variable secreta no asignada no se hereda.
- Streamable HTTP usa un servidor HTTP real en loopback y el transporte oficial del SDK MCP. El cliente usa las APIs públicas de OpenAI Agents SDK.
- Runner real con proveedor determinista: ejecuta MCP y devuelve su resultado. No se consulta un LLM remoto ni se atribuye capacidad de decisión al modelo de prueba.
- Negativos: servidor ausente/deshabilitado, herramientas no asignadas, restricción de tarea, aplicación independiente y dos servidores con el mismo nombre de herramienta. Un marcador de filesystem confirma que los intentos denegados no ejecutan la herramienta.
- Fallos inyectados: ejecutable inexistente, herramienta configurada ausente, argumentos rechazados por el servidor, `isError` con texto secreto, desconexión, llamada lenta, cancelación, timeout MCP y cierre del núcleo durante una llamada. Se verifican estado fallido, ausencia de éxito tardío y evento terminal coherente.
- Gmail: transporte en memoria real del SDK comprueba exactamente tres herramientas de consulta, parámetros limitados, metadatos, URL codificada y errores sin datos privados. Esto demuestra el contrato del servidor, no acceso real a Google.
- OAuth de Gmail: la URL y PKCE proceden de google-auth-library; callback loopback real con state inválido y cancelación. El canje de códigos se sustituye en las pruebas: el consentimiento y el canje real quedan pendientes.
- La sesión local Gmail usa el almacén DPAPI existente; no se han leído sesiones de Codex ni copiado sus credenciales. Dependencias de ejemplos y servidores de prueba en devDependencies, fijadas por versión.

## Bloqueo B-01

La primera llamada del conector Gmail del chat falló al enviar la petición a su transporte. La repetición de `get_profile({})` devolvió `UNAUTHORIZED`, `UNAUTHENTICATED`, `authError`, acción `TRIGGER_REAUTHENTICATION`. El usuario recibió la solicitud de reconectar Gmail. No se obtuvo perfil ni mensajes.

El conector del chat y el servidor local del ejemplo son autorizaciones independientes. Para verificar Gmail en el core se necesita un cliente OAuth de Google de tipo escritorio, Gmail API habilitada y consentimiento del usuario. La implementación concreta está disponible con `npm run gmail:login -- C:/ruta/externa/credentials.json` y `npm run gmail:demo`. No se intentó iniciar OAuth sin ese cliente.

Gorvet Mail había fallado al listar carpetas. No se concluye que SMTP esté averiado: una consulta usa IMAP o Gmail API y no requiere SMTP. No se enviaron ni modificaron mensajes.

T1–T3 terminadas; T4 pendiente de consulta real autorizada. La etapa queda bloqueada para ese paso y pendiente de auditoría; no se declara cerrada.


## Actualización de conexión — 2026-10-15

Tras la reautenticación del usuario, el conector Gmail del chat completó get_profile, search_email_ids con in:inbox y máximo 3, y batch_read_email de uno de los identificadores obtenidos. Las tres operaciones devolvieron isError: false. No se enviaron ni modificaron mensajes. Se registra solo el resultado, sin copiar identificadores, perfil ni contenido del correo al repositorio.

Se resuelve el bloqueo del conector del chat. Esto no valida el servidor local de examples/gmail: la autorización OAuth propia de la aplicación y la prueba gmail:demo siguen pendientes. T4 y la auditoría de cierre permanecen pendientes por esa frontera.


## Autorización local recibida — 2026-10-15

El usuario restauró el JSON OAuth externo, añadió su cuenta como tester y completó el consentimiento. Sesión local guardada con DPAPI. El primer intento venció a los dos minutos; se amplió el plazo a diez minutos. Corregida la cabecera UTF-8 del callback para evitar texto mal codificado. Las tres pruebas focalizadas de Gmail aprobaron tras ampliar el plazo.

La prueba posterior del core falla antes de completar herramientas. Diagnóstico directo con OAuth oficial, sin imprimir credenciales ni datos del perfil: HTTP 403 PERMISSION_DENIED, accessNotConfigured, SERVICE_DISABLED para gmail.googleapis.com. Falta habilitar Gmail API en el mismo proyecto Google Cloud. No se ha demostrado todavía una consulta Gmail exitosa desde el core; T4 permanece pendiente.


## Corrección de ruta del producto — revisión 2, 2026-10-15

Por petición explícita del usuario se retira la configuración del servidor Gmail propio del flujo del consumidor. El laboratorio permanece opcional y sus comandos pasan a dev:gmail:login y dev:gmail:demo. No se borra ni se revoca la sesión externa existente. La API genérica del core no cambia en esta corrección.

Documentación vigente en docs/MCP.md y laboratorio separado en docs/MCP-LAB-GMAIL.md. T4 requiere validar un servicio MCP de correo existente desde la aplicación; no se declara satisfecha por el conector del chat. Sigue pendiente integrar autorización y retorno de ese servicio y la auditoría de cierre.

Verificación de esta corrección: tres pruebas Gmail aprobadas; demo MCP con servidor real completada; contrato estructural estricto y git diff --check aprobados. La última suite completa anterior conserva 93 pruebas, 92 aprobadas y una omitida. No se repitió esa suite por cambios de documentación, nombres de comandos y mensajes del laboratorio.
