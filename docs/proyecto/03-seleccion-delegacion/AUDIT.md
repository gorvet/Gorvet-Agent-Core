# Auditoría — etapa 03

## Pasada 1 — 2026-10-14

**Contra:** TAREAS.md (principal).
**Baseline:** conciliación cerrada 2026-10-14; tareas derivadas de las decisiones del chat; commit a390fed86cd22e5435cc6c7ca5fc44b60db1644e más working tree de etapas 02/03. Windows, Node v24.19.0 comprobado. Estado auditando, principal implementada. Sin reparación de producción durante esta pasada.

| Criterio | Afirmaciones auditadas | Tareas | Resultado | Evidencia reproducible | Limitaciones |
|---|---|---|---|---|---|
| CA-01 | Rigor simple/alto, suficiencia, economía declarada, candidatos y razón; sin jerarquía de marcas | T1, T8 | cumple | E-01, E-02 | Costes declarados por la aplicación, sin cuotas inventadas. |
| CA-02 | Selección prohibida por destino/capacidad rechazada antes del transporte | T1, T8 | cumple | E-01, E-02 | Registro de 02 y candidatos restringidos; prueba sin inferencia del trabajador. |
| CA-03 | Barreras dos/uno, dependencias y escrituras en conflicto serializadas | T2, T8 | cumple | E-01, E-02 | Concurrencia de trabajadores dentro de una instancia. |
| CA-04 | Fallo independiente, dependientes omitidos, cancelación de ramas, resultados/uso y efectos conservados | T3, T4, T6, T8 | cumple | E-01, E-02, E-04 | No se garantiza detener consumo remoto ya iniciado. |
| CA-05 | Herramientas sin escalada, contexto por agente/aplicación, profundidad y límites inválidos | T2, T6, T8 | cumple | E-01, E-02, E-05 | Sin delegación recursiva; maxDepth superior es techo. |
| CA-06 | Dos archivos, síntesis y solapamiento real en Windows | T7, T8 | parcial | E-04, E-05 | Demostración de implementación exitosa conservada, pero repetición de auditoría falla por conexión antes de planificar. Repetir cuando haya conectividad. |
| CA-07 | Elección explícita por agente/tarea y mejora solo autorizada; rigor y candidatos | T1, T5, T8 | no cumple | E-01, E-03 | El orquestador ignora selection fijada al crear el agente. La selección por tarea sí pasa. |
| CA-08 | Criterios/evaluación antes de mejora, ambigüedad consulta, fallo técnico no cambia modelo, sin repetir herramientas | T5, T8 | cumple | E-01, E-02 | Mejora exclusivamente textual sin herramientas. |
| CA-09 | Cero/uno/configuración inválida y agotamiento de mejoras | T5, T8 | cumple | E-01, E-02 | No ampliar límites por instrucciones. |
| CA-10 | Individual sin planificador cuando la aplicación fija trabajador, paralelo independiente, cadenas con barreras | T2, T6, T8 | cumple | E-01, E-02 | Decisiones naturales controladas por JSON validado. |
| CA-11 | Reserva atómica compartida, seis/cero, plazo opcional, cancelación, uso desconocido conservador | T3, T6, T7, T8 | cumple | E-01, E-02, E-04 | Cinco intentos de conexión fallidos de E-04 no se presentan como cero tokens. |
| CA-12 | HTTP cuatro/SSE cinco, inactividad, mismo historial/modelo, backoff cancelable, sin retry de cuota/autenticación/permisos | T4, T8 | cumple | E-01, E-02, E-04 | SSE usa reloj real con límites cortos y progreso periódico; HTTP/SSE con servidor local real. |

### Ledger de evidencia

| ID | CA | Procedimiento/comando | Esperado | Observado/exit | Entorno y timestamp | Artefacto/log | Limitación |
|---|---|---|---|---|---|---|---|
| E-01 | CA-01–CA-12 | Runtime Node `--test test/*.test.js`, repetido en esta pasada | Regresión y negativos sin fallos | 72 pruebas; 71 aprobadas, cero fallidas, una omitida; exit 0 | Windows, Node v24.19.0; 2026-10-14, 60,1 s | EVIDENCIA/AUDIT-01-TESTS.txt | Symlink requiere privilegios; evidencia privilegiada de 01 reutilizable solo con archivos intactos. |
| E-02 | CA-01–CA-05, CA-07–CA-12 | Inspección de runtime/core, orchestrator, execution, routing/policy, adaptadores y pruebas; trazabilidad inversa a T1–T8 | Comportamientos y límites observables coherentes con alcance | Suite acredita barreras, fallos parciales, cancelación, contadores, HTTP/SSE local, herramientas y mejoras; fuentes justifican fronteras | Snapshot 2026-10-14T20:07:23Z | Fuentes citadas; test/orchestrator.test.js, providers.test.js, runtime.test.js | Inspección complementaria; no reemplaza la demostración ambiental. |
| E-03 | CA-07 | `node docs/proyecto/03-seleccion-delegacion/EVIDENCIA/audit-01-probes.mjs` | Modelo fixed conservado por agente y por tarea | Directo fixed; orquestado basic incorrecto; control explícito por tarea fixed; exit 1 | 2026-10-14T20:03:53Z, Node v24.19.0 | EVIDENCIA/audit-01-probes.mjs; EVIDENCIA/AUDIT-01-PROBES.json | Fixture sin datos privados. No modificar la sonda para corregir su expectativa. |
| E-04 | CA-04, CA-06, CA-11, CA-12 | Node `--env-file-if-exists=.env examples/orchestrated-files.js` | verified true, dos archivos, síntesis y seis llamadas como máximo | Falló antes del plan: PROVIDER_NETWORK_ERROR; cinco intentos HTTP, sin archivos ni solapamiento; exit 1 | Windows actual, 2026-10-14 | EVIDENCIA/AUDIT-01-REAL.json | No demuestra paralelismo real en esta pasada; conservar fallo de conexión. |
| E-05 | CA-05, CA-06; global | `node .../EVIDENCIA/audit-01-snapshot.mjs`; `node scripts/check.js`; `git -c core.safecrlf=false diff --check`; validador estricto | Hashes/sintaxis/espacios válidos, sin secretos | 96 archivos revisados sin coincidencias de clave .env ni tokens reales cargados privadamente mediante DPAPI; código/test de archivos idénticos a HEAD; check/diff exit 0 | 2026-10-14T20:07:23Z | EVIDENCIA/AUDIT-01-SNAPSHOT.json; REAL-01.json y SNAPSHOT.json de implementación | Evidencia histórica real verified true con 2542 tokens/seis llamadas; fuentes principales coinciden con hashes auditados. No sustituye E-04 fallido. Escaneo puntual. |

**Veredicto:** no coincide

### Verificación global

- Suite, sintaxis, espacios y escaneo ejecutados nuevamente; la suite no detectaba la selección explícita por agente.
- Trazabilidad de T1–T8 revisada. El método ambiental de T7 queda incompleto en esta pasada por fallo de conexión.
- No se modificó CONCILIACION.md ni se reparó producción durante esta pasada. El usuario autorizó corregir el fallo después de registrar el resultado.
- La omisión privilegiada no es regresión: fuente/test de archivos intactos y prueba Windows histórica del usuario preservada.

### Desviaciones de alcance

- Ninguna ampliación funcional. Sondas y snapshot independientes pertenecen a la verificación T8.

### Huecos

- H-01: conservar selección explícita por agente en el orquestador y su protección frente a mejora sin autorización (CA-07).
- H-02: repetir demostración ambiental tras corregir y con conectividad disponible; conservar la evidencia fallida (CA-06).
- [Delta 01](TAREAS-delta-01.md). Etapa lista, sin cierre ni inicio de Skills.

## Pasada 2 — 2026-10-14

**Contra:** TAREAS.md (principal), tras TAREAS-delta-01.md implementada.
**Baseline:** misma conciliación cerrada del 2026-10-14, sin alterar alcance ni criterios. Commit a390fed86cd22e5435cc6c7ca5fc44b60db1644e más working tree corregido; Windows, Node v24.19.0. Etapa auditando y delta implementada antes de iniciar esta pasada. Hashes en AUDIT-02-SNAPSHOT.json. No se reparó producción durante esta pasada.

| Criterio | Afirmaciones auditadas | Tareas | Resultado | Evidencia reproducible | Limitaciones |
|---|---|---|---|---|---|
| CA-01 | Simple/alto seleccionan capacidad suficiente; elegibilidad, economía conocida, razón y falta de candidato; sin ranking universal de marcas | T1, T8 | cumple | E-06, E-10 | Economía declarada por aplicación, no estimación de cuota remota. |
| CA-02 | Destino/modelo/capacidad prohibidos rechazados sin inferencia del trabajador | T1, T8 | cumple | E-06, E-10 | La política limita candidatos y herramientas; no inspecciona semánticamente todo dato enviado. |
| CA-03 | Barreras de concurrencia dos/uno, dependencias y exclusión de archivos en conflicto | T2, T8 | cumple | E-06, E-08, E-10 | Límite de trabajadores por instancia de orquestador. |
| CA-04 | Fallos parciales preservan independientes y uso; dependientes omitidos, cancelación/límite propaga; sin repetir efectos | T3, T4, T6, T8 | cumple | E-06, E-10 | No promete detener una inferencia remota ya iniciada. |
| CA-05 | Permisos por agente, sin herramientas/delegación añadidas por instrucciones, límites 2/1 y configuración inválida | T2, T6, T8 | cumple | E-06, E-09, E-10 | Delegación registrada de un nivel; niveles superiores no habilitan recursión. |
| CA-06 | Dos archivos distintos exactos, síntesis y solapamiento real; registros saneados | T7, T8, D01-T2 | cumple | E-08, E-09 | Demostración con ChatGPT OAuth; no acredita disponibilidad actual de Gemini ni cuota ilimitada. |
| CA-07 | Selección explícita por agente/tarea conservada; override por tarea, mejora con permiso, automático solo entre autorizados y razón | T1, T5, T8, D01-T1 | cumple | E-06, E-07, E-10 | Elección fija distinguida del primer candidato automático. |
| CA-08 | Evaluación de criterios antes de mejora, consulta ambigua sin respuesta no actúa, fallos técnicos no cambian modelo ni repiten efectos | T5, T8 | cumple | E-06, E-10 | Mejora textual sin herramientas; no corrige efectos ya ejecutados. |
| CA-09 | Mejora cero/uno/agotamiento, configuración negativa/no entera/no finita rechazada | T5, T8 | cumple | E-06, E-10 | Presupuesto global puede terminar antes que el contador de mejora. |
| CA-10 | Individual cuando basta, paralelo independiente, cadena tras resultados; decisiones registradas y sin delegación obligatoria | T2, T6, T8 | cumple | E-06, E-08, E-10 | Ruta directa evita planificación innecesaria. |
| CA-11 | Reserva compartida antes de transporte, carreras, seis/cero, plazo opcional, cancelación y métricas parciales | T3, T6, T7, T8 | cumple | E-06, E-08, E-10 | Límite por ejecución, no cuota real del proveedor ni límite acumulado de todas las pruebas. |
| CA-12 | HTTP cuatro/SSE cinco, mismo modelo/historial, inactividad configurable y backoff cancelable; sin retry por cuota/auth/permisos/cancelación | T4, T8 | cumple | E-06, E-10 | Pruebas con HTTP local real y timeouts reducidos; no reanudación exacta de stream remoto. |

### Ledger de evidencia

| ID | CA | Procedimiento/comando | Esperado | Observado/exit | Entorno y timestamp | Artefacto/log | Limitación |
|---|---|---|---|---|---|---|---|
| E-06 | CA-01–CA-12 | Runtime Node `--test test/*.test.js`, reejecutado tras cerrar implementación del delta | Suite habitual sin regresiones; barreras, negativos, firmas y procesos reales | 73 pruebas, 72 aprobadas, cero fallidas, una omitida; exit 0, 42,9 s | Windows, Node v24.19.0; pasada iniciada 2026-10-14T20:33 UTC | EVIDENCIA/AUDIT-02-TESTS.txt | Symlink privilegiado: evidencia del usuario de 01 conservada con fuente/test idénticos. |
| E-07 | CA-07 | `node .../EVIDENCIA/audit-01-probes.mjs AUDIT-02-PROBES.json` | Sonda original conserva fixed por agente y por tarea | Ambos controles pasan; llamadas fixed/fixed/fixed; exit 0 | 2026-10-14T20:33:20Z | EVIDENCIA/AUDIT-02-PROBES.json; sonda original | Solo se parametrizó destino del artefacto para no sobrescribir el fallo; expectativas intactas. |
| E-08 | CA-03, CA-06, CA-10, CA-11 | Ejemplo Windows con GORVET_PROVIDER=chatgpt solo en proceso; contrastar nuevamente archivos y eventos JSONL en auditoría | Dos archivos, síntesis literal, solapamiento, como máximo seis llamadas | completed, verified true, seis llamadas; 1817 entrada + 537 salida = 2354 tokens; ambos archivos exactos; dos tool.end y seis model.attempt en log | Ejecución real 2026-10-14T20:30–20:31 UTC; contraste independiente 20:33:25Z | EVIDENCIA/DELTA-01-REAL-03.json; AUDIT-02-SNAPSHOT.json; JSONL configurado localmente | Se conserva la ejecución ambiental inmediatamente anterior: mismas fuentes/hash y contraste nuevo de archivos/logs; no se añade otra inferencia para repetir evidencia idéntica. No acceso con API key de OpenAI. |
| E-09 | CA-05, CA-06; global | `node .../EVIDENCIA/audit-01-snapshot.mjs AUDIT-02-SNAPSHOT.json DELTA-01-REAL-03.json` | Archivos exactos, registros completos, hashes y ausencia de secretos | 112 archivos más JSONL local revisados, sin coincidencias de clave .env ni tokens reales cargados privadamente mediante DPAPI; seis intentos, dos herramientas, execution.end; herramientas/seguridad idénticas a HEAD; exit 0 | 2026-10-14T20:33:25Z | EVIDENCIA/AUDIT-02-SNAPSHOT.json | Escaneo puntual contra secretos actuales; no garantía universal. |
| E-10 | CA-01–CA-12; global | Inspección de delta core/orchestrator, policy, execution, adaptadores, pruebas, ejemplo y docs; `node scripts/check.js`; `git -c core.safecrlf=false diff --check`; validador estricto de etapa | Cambio mínimo trazable, sin ampliación; sintaxis/espacios/contrato válidos | Modelo explícito expuesto como metadato clonado y respetado en selección/revisión; sin herramientas en mejoras; ejemplo maxTasks:2 y síntesis en coordinador; comandos exit 0 | Windows, pasada 2, 2026-10-14 | Fuentes/tests; TAREAS.md y delta; AUDIT-02-SNAPSHOT.json | No se modificó la conciliación para acomodar código. |

**Veredicto:** coincide

### Verificación global

- Se reejecutaron suite habitual, sonda que detectó H-01, sintaxis, espacios, escaneo y validador en una pasada separada de la reparación. Trazabilidad principal CA → T1–T8 → fuentes/pruebas/evidencia revisada; delta adicional trazado a H-01/H-02.
- H-01 cerrado: elección fija por agente y por tarea, directo/planificado, con mejora por defecto/desactivada/activada acreditados. H-02 cerrado mediante demostración real y contraste independiente del artefacto/JSONL.
- Conservadas la pasada 1 y todas las evidencias fallidas: red Gemini, plan inválido ChatGPT y primera suite del delta. Un plan inválido es rechazado antes de herramientas; no se fuerza un resultado exitoso ni se aumenta el presupuesto.
- No se usa mutación de producción: la sonda original aporta sensibilidad roja/verde directa, y las barreras/fallos HTTP/SSE/cancelación ejercitan fronteras de riesgo.

### Desviaciones y límites conocidos

- Informativa: el ejemplo concreta maxTasks:2 y la responsabilidad de síntesis para ajustarse a sus seis llamadas; configuración de aplicación dentro de T7, sin ampliar funcionalidad del núcleo.
- Informativa: la primera suite del delta registró un «bad port» de fetch en callback OAuth y un fallo del caso HTTP/SSE con timeout corto. El rango TCP dinámico de este host está configurado en 1024–15000 y puede incluir puertos restringidos por fetch/navegador. Se preservan como sensibilidad conocida del entorno/pruebas; no se atribuyen a la selección corregida ni se afirma haber eliminado la intermitencia. La suite posterior habitual del delta y esta nueva suite de auditoría pasan; no se modificaron autenticación ni puertos del sistema en 03. Una futura revisión de robustez del login debe considerar los puertos restringidos.
- Gemini no respondía en esta continuación; CA-06 requiere una ejecución con un proveedor de 02, cumplida mediante ChatGPT autorizado. No se presenta esta prueba como validación de todos los proveedores/modelos.
- Sin desviaciones bloqueantes del alcance de 03. Se cierra la etapa; Skills requiere su propia conciliación y permanece sin implementar.
