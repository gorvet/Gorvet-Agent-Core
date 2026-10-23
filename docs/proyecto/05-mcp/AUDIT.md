# Auditoría — etapa 05 MCP

## Pasada 1 — 2026-10-15

**Contra:** TAREAS.md (principal), auditoría intermedia solicitada explícitamente por el usuario.
**Baseline:** conciliación cerrada 2026-10-15, revisión 2 y aclaración posterior de core básico; origen de tareas 2026-10-15. Working tree sobre e88a91b80c55936746621fe2eea1d8309c06ef00. Windows, Node.js 24.19.0 del runtime de Codex. Snapshot en AUDIT-01-SNAPSHOT.json. No se modificó la implementación durante esta pasada.

| Criterio | Afirmaciones auditadas | Tareas | Resultado | Evidencia reproducible | Limitaciones |
|---|---|---|---|---|---|
| CA-01 | Agente con herramienta autorizada devuelve resultado mediante stdio/HTTP; servidor no disponible falla explícitamente | T1, T2, T4 | parcial | E-01, E-02, E-03 | Base de sistema comprobada; T4 conserva consulta externa de correo pendiente. No se sustituye por Gmail del chat. |
| CA-02 | Servidor deshabilitado/ausente y herramientas no asignadas no ejecutan; tarea no amplía permisos; aislamiento de aplicaciones | T2, T4 | cumple | E-01, E-03 | Servidores de referencia reales; no se atribuye validación externa a estas pruebas. |
| CA-03 | Cancelación, timeout, error remoto, desconexión y cierre coherentes; secretos ausentes en registros | T3, T4 | no cumple | E-01, E-03, E-04 | Ciclo de vida comprobado. El token aislado de una cabecera Authorization Bearer puede quedar visible en el saneamiento. |

### Ledger de evidencia

En los comandos, NODE es C:/Users/Juank de Gorvet/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node.exe. Ejecuciones de esta pasada el 2026-10-15; timestamp de sondas en su JSON.

| ID | CA | Procedimiento/comando | Esperado | Observado/exit | Entorno y timestamp | Artefacto/log | Limitación |
|---|---|---|---|---|---|---|---|
| E-01 | CA-01–03 | NODE --test test/*.test.js | Sin fallos; stdio/HTTP reales, Runner, permisos, esquema rechazado, error remoto, cancelación y terminación del proceso | 93 pruebas: 92 aprobadas, 0 fallidas, 1 omitida; exit 0 | Windows, Node 24.19.0; 2026-10-15 | AUDIT-01-TESTS.txt | Omisión histórica de symlink de archivo por privilegios de Windows. La suite no detectaba E-04. |
| E-02 | CA-01 | NODE examples/mcp-agent.js | completed con respuesta de proceso MCP real | completed; exit 0 | Mismo entorno; 2026-10-15 | AUDIT-01-DEMO.json | Modelo determinista; sin LLM remoto ni Gmail. |
| E-03 | CA-01–03 | NODE docs/proyecto/05-mcp/audit-01-probes.mjs | Conexiones simultáneas coherentes, cero éxito desconectado, reconexión de agente existente, error tras detener HTTP, cierre repetido seguro | Las cinco sondas de ciclo de vida true; exit global 1 por E-04 | Mismo entorno; timestamp en JSON | AUDIT-01-PROBES.json, AUDIT-01-PROBES.txt | AUDIT-01-PROBES-INITIAL.json conserva la ejecución anterior a añadir la sonda de redacción. |
| E-04 | CA-03 | Sonda configura Authorization: Bearer [token sintético] y una variable de entorno; core.record recibe ambos valores sin prefijo | Ambos valores redactados | Entorno redactado; token Bearer aislado visible; configuredSecretsRedacted:false; aserción falla, exit 1 | Mismo entorno; 2026-10-15 | AUDIT-01-PROBES.json, AUDIT-01-PROBES.txt | Datos sintéticos, sin credenciales reales. Demuestra el saneamiento del registro del core, no una filtración observada de correo. |
| E-05 | Global | NODE scripts/check.js; validate_stage.py docs/proyecto/05-mcp --strict | Sintaxis y contrato válidos | exit 0 en ambos | Mismo entorno; 2026-10-15 | AUDIT-01-CHECK.txt y salida del validador | El contrato no acredita conducta. |
| E-06 | CA-01 / T4 | Contrastar VERIFICACION.md y TAREAS.md con el alcance básico y resultados ambientales anteriores | No declarar consulta externa no realizada | T4 continúa sin marcar; Gmail del core falló con SERVICE_DISABLED; conector del chat no sustituye esa frontera | Inspección documental; 2026-10-15 | VERIFICACION.md, TAREAS.md | No se repitió correo real: pendiente fuera de esta pasada de la base. |

**Veredicto:** no coincide.

### Hallazgo de implementación

H-01: src/mcp/registry.js recopila como secreto el valor completo de Authorization, incluido Bearer. El saneador sustituye ese valor completo y cadenas que conservan el prefijo, pero no conoce el token aislado. Un registro que contiene solamente ese token lo conserva. La sonda usa core.record para comprobar la misma ruta de saneamiento del núcleo; no accede a credenciales del usuario. Cierra: delta 01, CA-03, E-04.

### Verificación global

- Suite y sintaxis repetidas en esta pasada; no se hereda el resultado del implementador.
- Inspeccionados registro MCP, integración de runtime/configuración, permisos y tests. Sondas independientes añadidas para concurrencia, reconexión, caída HTTP y redacción.
- La prueba negativa de redacción falla aun con la suite verde: sensibilidad establecida sin modificar la implementación.
- T1–T3 tienen evidencia de sistema, con H-01 en T3. T4 no está completada; no se elimina ni se marca mediante sustitución de evidencia.
- No se hicieron reparaciones de producto en esta auditoría. No se consultó ni modificó correo.

### Desviaciones de alcance

- Informativa: el laboratorio Gmail propio está separado del flujo del consumidor y no requiere contratar servicios.
- Requiere revisión antes del cierre: T4 mantiene una comprobación externa mientras la prioridad posterior se centra en el core básico. La presente auditoría no modifica ese criterio ni da por retirada la tarea. No se inicia un producto de Gmail ni una contratación para satisfacerla.

### Huecos y siguiente estado

Corregir H-01 mediante TAREAS-delta-01.md y reauditar contra la misma lista principal. La etapa pasa a lista con ese delta activo. La consulta externa de T4 queda pendiente por separado; resolverla o acordar explícitamente su alcance antes de declarar la etapa cerrada.

## Pasada 2 — 2026-10-15

**Contra:** TAREAS.md (principal, revisión 3) y TAREAS-delta-01.md implementada.
**Baseline:** CA-01–CA-03 sin cambios; revisión 3 aprobada expresamente por el usuario: Gmail opcional, T4 exige documentación, regresión y demostración MCP genéricas. El cierre no requiere correo. La revisión anterior se conserva en TAREAS-baseline-revision-2.md; la pasada 1 no se reescribe. Working tree sobre e88a91b80c55936746621fe2eea1d8309c06ef00; snapshot AUDIT-02-SNAPSHOT.json. Windows y Node.js 24.19.0 del runtime de Codex.

| Criterio | Afirmaciones auditadas | Tareas | Resultado | Evidencia reproducible | Limitaciones |
|---|---|---|---|---|---|
| CA-01 | Herramienta autorizada ejecutada por Runner devuelve resultado en stdio/HTTP; indisponibilidad falla explícitamente | T1, T2, T4, D01-T2 | cumple | E-07, E-08, E-09 | Servidores de referencia reales y modelo determinista; no valida proveedores de correo ni un LLM remoto. |
| CA-02 | Servidor y herramienta no autorizados no ejecutan, permisos por tarea no se amplían, instancias aisladas | T2, T4, D01-T2 | cumple | E-07, E-09 | Marcador de filesystem confirma ausencia de ejecución denegada. |
| CA-03 | Cancelación, timeout, desconexión, caída HTTP y cierre sin éxito tardío; valores secretos configurados saneados | T3, T4, D01-T1, D01-T2 | cumple | E-07, E-09, E-10 | Saneamiento del registro del core. El stderr del servidor externo conserva el límite documentado del SDK; no se promete controlar procesos no confiables ni revertir efectos remotos. |

### Ledger de evidencia — pasada 2

NODE conserva la ruta de la pasada 1. Los artefactos nuevos no sustituyen evidencia anterior.

| ID | CA | Procedimiento/comando | Esperado | Observado/exit | Entorno y timestamp | Artefacto/log | Limitación |
|---|---|---|---|---|---|---|---|
| E-07 | CA-01–03 | NODE --test test/*.test.js | Regresión, procesos reales, HTTP, permisos, fallos y cierre correctos | 94 pruebas: 93 aprobadas, 0 fallidas, 1 omitida; exit 0 | Windows, Node 24.19.0; 2026-10-15 | AUDIT-02-TESTS.txt | Omisión histórica de symlink de archivo por privilegios Windows. |
| E-08 | CA-01, T4 | NODE examples/mcp-agent.js | completed y respuesta de otro proceso MCP | completed; exit 0 | Mismo entorno; 2026-10-15 | AUDIT-02-DEMO.json | Modelo determinista, sin consumo de un LLM remoto. |
| E-09 | CA-01–03 | NODE docs/proyecto/05-mcp/audit-01-probes.mjs AUDIT-02-PROBES.json | Repetir la sonda fallida y ciclo de vida | Las seis comprobaciones true, incluida configuredSecretsRedacted; exit 0 | Mismo entorno; timestamp en JSON | AUDIT-02-PROBES.json, AUDIT-02-PROBES.txt | Parámetro de salida evita sobrescribir la pasada 1; aserción de redacción preservada. |
| E-10 | CA-03 | Revisar regresión red/green y repetirla dentro de E-07; contrastar mcpSecrets con el saneador y su integración | Cabecera completa y token aislado protegidos; contenido ordinario intacto | Authorization y Proxy-Authorization con variaciones de mayúsculas/tabulador, variable de entorno, JSONL y callback pasan | Mismo entorno; 2026-10-15 | DELTA-01-RED.txt, DELTA-01-GREEN.txt, AUDIT-02-TESTS.txt | Datos sintéticos. El rojo demuestra que el test distingue la implementación anterior. |
| E-11 | Global | NODE scripts/check.js; validate_stage.py docs/proyecto/05-mcp --strict; git diff --check | Sintaxis, contrato y formato válidos | exit 0 | Mismo entorno; 2026-10-15 | AUDIT-02-CHECK.txt y salidas del turno | Sin modificaciones de implementación durante la pasada 2. |

**Veredicto:** coincide

### Verificación global

- H-01 corregido: se conserva cada cabecera configurada y se añade su token Bearer aislado a los valores saneados. No cambian permisos, selección de herramientas ni transporte.
- La suite completa, la demostración y la sonda independiente se ejecutaron nuevamente en la auditoría, después de verificar el delta.
- T1–T4 y D01-T1–T2 cubiertas al nivel requerido por la revisión 3. La retirada de Gmail es una decisión de alcance explícita del usuario, no una inferencia para eludir la evidencia faltante.
- Trazabilidad inversa revisada: cambio de mcpSecrets y regresión corresponden exclusivamente a CA-03/H-01; el parámetro de salida de la sonda conserva artefactos históricos.
- No se consultaron correos, no se activó facturación ni se contrató un intermediario. Las sesiones existentes no se eliminaron ni se compartieron.

### Desviaciones y cierre

Sin desviaciones bloqueantes contra la revisión 3. El laboratorio Gmail sigue opcional y no se declara validado. La omisión de privilegios Windows se conserva como limitación conocida. Cierra delta 01 y etapa 05 del core MCP genérico; no incorpora interfaz comercial ni autorización OAuth HTTP genérica.
