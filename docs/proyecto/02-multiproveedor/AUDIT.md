# Auditoría de la etapa 02

## Pasada 1 — 2026-10-14

**Contra:** TAREAS.md (principal, implementada).
**Baseline:** conciliación cerrada y origen de tareas 2026-10-14; commit `a390fed86cd22e5435cc6c7ca5fc44b60db1644e` más cambios locales de 02 sin commit. Windows, Node.js 24.13.0 del runtime de Codex; zona del usuario America/Havana. Snapshot y hashes: EVIDENCIA/AUDIT-01-SNAPSHOT.json. Sin modificaciones de código de producción durante esta pasada.

| Criterio | Afirmaciones auditadas | Tareas | Resultado | Evidencia reproducible | Limitaciones |
|---|---|---|---|---|---|
| CA-01 | Selección exacta por agente/tarea, desconocidos/desactivados sin transporte, aislamiento y catálogo de cuenta | T1, T6, T9 | cumple | E-01, E-02, E-05 | Selección automática pertenece a 03. |
| CA-02 | Texto, historial y funciones; capacidades/opciones incompatibles rechazadas antes de inferencia | T2, T7 | cumple | E-01, E-02 | Solo capacidades declaradas; no paridad total entre proveedores. |
| CA-03 | Errores y eventos explícitos, uso conservado sin duplicación, saneamiento y ausencia de fallback | T3, T8 | no cumple | E-01, E-03 | Una terminal sin uso borra métricas previas; un error de lectura puede exponer texto privado sintético. |
| CA-04 | Gemini Free y ChatGPT OAuth completan ambas herramientas y salida exacta en Windows, con proveedor/modelo/uso | T9, T10 | cumple | E-04, E-05 | Una ejecución por proveedor, sin generalizar a todos los modelos/cuentas. |
| CA-05 | Suite común de adaptadores y preparados desactivados/pendientes; contratos coherentes | T2, T3, T9, T11 | parcial | E-01, E-02, E-03 | Groq/Ollama y recorridos positivos pasan; ChatGPT falla en las sondas independientes de error/uso. |
| CA-06 | Loopback, PKCE, state/nonce, firma/issuer/audience/expiración, código repetido, identidad y permisos | T4, T5, T6 | cumple | E-01, E-02 | OAuth negativo simulado con firmas reales; aceptación por permisos efectivos, sin condición por plan. |
| CA-07 | DPAPI fuera del repositorio, persistencia, host estable, refresh serializado entre procesos, desconexión | T5, T6, T9 | cumple | E-01, E-02, E-06 | Dos procesos reales con autorización simulada; no se desconectó la cuenta real. DPAPI no protege contra procesos bajo el mismo usuario. |
| CA-08 | Responses público, OAuth, store false, stream true, namespaces/historial, terminal y uso en stream fallido | T7, T8 | no cumple | E-01, E-03, E-04 | Se pierde uso previo cuando response.failed omite usage. |
| CA-09 | Archivos, aislamiento, límites, redacción y uso; sin GUI ni permisos por instrucciones | T1, T8, T11 | parcial | E-01, E-03, E-05, E-06 | Archivos/aislamiento conservados; nueva frontera SSE incumple saneamiento/uso. |

### Ledger de evidencia

| ID | CA | Procedimiento/comando | Esperado | Observado/exit | Entorno y timestamp | Artefacto/log | Limitación |
|---|---|---|---|---|---|---|---|
| E-01 | CA-01–CA-09 | Node del runtime de Codex: `--test test/*.test.js` | Suite sin fallos; negativos y procesos | 55 pruebas, 54 aprobadas, cero fallidas, una omitida; exit 0 | Windows, Node24.13.0; 2026-10-14, pasada anterior a 19:35 UTC | EVIDENCIA/AUDIT-01-TESTS.txt | No detectaba los dos casos de E-03. Symlink omitido por privilegios. |
| E-02 | CA-01, CA-02, CA-05–CA-07 | Inspección de src/config, runtime, providers, auth, observability, ejemplos y pruebas providers/oauth/runtime | Trazabilidad T1–T9/T11 y contratos negativos | Selección exacta; Runner/HTTP local; firmas RSA, DPAPI y refresh entre procesos probados; Responses fijo y trazas desactivadas | Snapshot 2026-10-14T19:36:34Z | EVIDENCIA/AUDIT-01-SNAPSHOT.json; código/test indicados | Inspección complementa las ejecuciones, no las sustituye. |
| E-03 | CA-03, CA-05, CA-08, CA-09 | `node docs/proyecto/02-multiproveedor/EVIDENCIA/audit-01-probes.mjs` | Conservar siete tokens previos; ocultar error privado; control positivo pasa | Uso null en vez de 7; marcador privado sintético visible en resultado/eventos; control positivo pasa; exit 1 | Windows, Node24.13.0; 2026-10-14T19:35:49Z | EVIDENCIA/audit-01-probes.mjs; EVIDENCIA/AUDIT-01-PROBES.json | No se expuso ninguna credencial real; solo marcador sintético. |
| E-04 | CA-04, CA-08 | Node del runtime con `--env-file-if-exists=.env examples/text-agent.js`; GORVET_PROVIDER=gemini o chatgpt en el proceso | Ambas herramientas y texto exacto | Ambos exit 0 y verified true; Gemini 1285 tokens, ChatGPT 1075 tokens; tres respuestas cada uno | Host actual; timestamps de cada JSON, 2026-10-14 | EVIDENCIA/AUDIT-01-GEMINI.json; EVIDENCIA/AUDIT-01-CHATGPT.json | Consumo adicional de auditoría; Luna con low configurado. No valida coste monetario/cuota restante. |
| E-05 | CA-01, CA-04, CA-09 | Comparar archivos reales con output y tool.end; hashes y comparación binaria de fuente/test de archivos con HEAD | Contenido exacto y herramientas intactas | Dos archivos coinciden; create/read presentes; fuente/test idénticos al commit inicial; exit 0 | 2026-10-14T19:36:34Z | EVIDENCIA/AUDIT-01-SNAPSHOT.json | Se admite evidencia privilegiada histórica porque ambos contenidos siguen intactos. |
| E-06 | CA-07, CA-09; global | `node scripts/check.js`; `git -c core.safecrlf=false diff --check`; validador `validate_stage.py ... --strict`; revisar exclusiones y escaneo local | Sintaxis, formato y contrato válidos; secretos fuera de Git | Comandos exit 0; DPAPI fuera de raíz; .env ignorado; escaneo real anterior sin coincidencias | 2026-10-14; timestamp en SECRET-SCAN.json | EVIDENCIA/SECRET-SCAN.json; .gitignore; prueba Windows del usuario de 01 | Escaneo previo es corroboración puntual, no detector universal. |

**Veredicto:** no coincide

### Verificación global

- Reejecutados suite, sintaxis, espacios, validador y ambas pruebas reales. Archivos/procesos contrastados con resultados observables.
- Inspeccionada la trazabilidad de las once tareas. Los checks de implementación no sustituyen los fallos de las sondas.
- Sensibilidad independiente: métricas seguidas de terminal sin uso y lectura de stream fallida antes de reportar uso. El control completado conserva métricas y pasa.
- Las decisiones de 03 solo afectan su documentación; no se implementó su orquestador.

### Desviaciones de alcance

- Informativa: soporte reasoning low solicitado expresamente durante la implementación, probado con traducción/rechazos; no activa pago.
- No se reparó código ni se alteró CONCILIACION.md de 02 para acomodar los resultados.

### Huecos

- H-01: conservar métricas conocidas durante el stream si una terminal omite campos, sin duplicarlas (CA-03/CA-08).
- H-02: normalizar errores de lectura/decodificación sin mensajes crudos, incluso antes de recibir uso; probar resultado, eventos y JSONL (CA-03/CA-09).
- Corrección pendiente: [TAREAS-delta-01.md](TAREAS-delta-01.md). La etapa no se cierra y 03 conserva su dependencia pendiente.


## Pasada 2 — 2026-10-14

**Contra:** TAREAS.md (principal), tras TAREAS-delta-01.md implementada.
**Baseline:** conciliación cerrada 2026-10-14 sin cambios; commit inicial más working tree corregido. Windows, Node24.13.0. SHA-256 y escaneo sin secretos: EVIDENCIA/AUDIT-02-SNAPSHOT.json. No se reparó código en esta pasada.

| Criterio | Afirmaciones auditadas | Tareas | Resultado | Evidencia reproducible | Limitaciones |
|---|---|---|---|---|---|
| CA-01 | Selección exacta, rechazo e independencia | T1, T6, T9 | cumple | E-07, E-09 | Sin política automática todavía. |
| CA-02 | Contratos/capacidades, historial y opciones rechazadas | T2, T7 | cumple | E-07, E-09 | Contratos acotados de 02. |
| CA-03 | Uso previo, errores saneados y sin duplicación/fallback | T3, T8, D01-T1, D01-T2 | cumple | E-07, E-08 | Uso desconocido sigue null. |
| CA-04 | Herramientas y salida real Gemini/ChatGPT | T9, T10 | cumple | E-04, E-05, E-07, E-09 | Evidencia ambiental de pasada 1 conservada; delta solo corrige uso/errores y conserva recorrido positivo con Runner/HTTP local. |
| CA-05 | Contratos comunes, preparados desactivados y errores | T2, T3, T9, T11 | cumple | E-07, E-08 | Groq/Ollama remotos diferidos expresamente. |
| CA-06 | PKCE, identidad y permisos efectivos, negativos OAuth | T4–T6 | cumple | E-07, E-09 | Firmas y almacenamiento reales con autorización simulada. |
| CA-07 | Persistencia, host, DPAPI, refresh entre procesos y desconexión | T5, T6, T9 | cumple | E-07, E-09 | No revocar cuenta real; negativos usan fixture. |
| CA-08 | Endpoint/stream/terminal, métricas previas en fallo | T7, T8, D01-T1 | cumple | E-07, E-08 | No streaming público. |
| CA-09 | Archivos, límites, aislamiento, saneamiento y uso | T1, T8, T11, D01-T2 | cumple | E-07, E-08, E-09 | Symlink privilegiado conservado con hashes idénticos. |

### Ledger de evidencia

| ID | CA | Procedimiento/comando | Esperado | Observado/exit | Entorno y timestamp | Artefacto/log | Limitación |
|---|---|---|---|---|---|---|---|
| E-07 | CA-01–CA-09 | Runtime Node: `--test test/*.test.js`, reejecutado después del handoff del delta | Regresiones y negativos pasan | 57 pruebas, 56 aprobadas, cero fallidas, una omitida; exit 0 | Windows, Node24.13.0; 2026-10-14, ejecución de 54,9 s | EVIDENCIA/AUDIT-02-TESTS.txt | Symlink requiere privilegios; contenido de fuente/test idéntico a la evidencia de 01. |
| E-08 | CA-03, CA-05, CA-08, CA-09 | Sonda original `audit-01-probes.mjs` sin modificar; revisar regresiones de snapshots, cero, JSONL y errores con/sin uso | Ambos fallos corregidos y control positivo intacto | Tres sondas pasan, exit 0; regresiones integradas pasan en E-07 | 2026-10-14T19:42:12Z | EVIDENCIA/AUDIT-02-PROBES.json; test/providers.test.js | Datos sintéticos; no se imprimen secretos reales. |
| E-09 | CA-01–CA-09; global | Inspección del diff del delta; sintaxis, espacios, escaneo real privado y snapshot; validador estricto tras ledger | Solo correcciones del delta, sin secretos/regresiones | `check.js`, `git diff --check`, escaneo y validador exit 0; 77 archivos revisados sin coincidencias privadas | 2026-10-14; timestamp en snapshot | EVIDENCIA/AUDIT-02-SNAPSHOT.json; fuente y pruebas | Escaneo puntual. No repetir inferencia real: el delta autorizaba conservar evidencia ambiental si el recorrido positivo quedaba acreditado. |

**Veredicto:** coincide

### Verificación global

- Métodos de TAREAS principal y delta cubiertos; la pasada fallida y sus artefactos permanecen intactos.
- Reejecutadas suite y sondas independientes en una pasada separada de la reparación. Sin cambios de código durante la pasada 2.
- H-01 y H-02 cerrados. Sin desviaciones de alcance bloqueantes ni pendientes de revisión.
- Etapa 02 cerrada; habilita la preparación e implementación de 03 conforme a sus decisiones acordadas.

### Aclaración de entorno

La consulta de versión durante la continuación confirmó v24.19.0 para el runtime de Codex. Las menciones de v24.13.0 en las pasadas de 02 provenían de la anotación inicial del proyecto, sin volver a consultar el binario; no deben tratarse como medición de versión de esas ejecuciones. Los resultados y artefactos originales se conservan. La verificación de 03 registra la versión comprobada y sus hashes.
