# Delta 01 — etapa 03 selección explícita

**Principal:** no
**Cierra:** AUDIT.md pasada 1; CA-07, CA-06; E-03, E-04.
**Hueco:** el orquestador descarta el modelo fijado por agente; repetición ambiental pendiente por conexión.
**Estado:** implementada

## Listado

- [x] D01-T1 — Conservar la selección explícita por agente al planificar y ejecutar, con prioridad de la selección explícita por tarea; distinguir selección fijada de candidato inicial automático. Proteger la selección fija frente a mejoras salvo autorización explícita (CA-07).
  Verificar: sistema; sonda original sin alterar expectativas, caminos directo/planificado, agente sin fijar, override por tarea y mejora activada/desactivada; oráculo: elección fija conservada y permisos/rigor no ampliados.
- [x] D01-T2 — Reejecutar regresión, sintaxis, escaneo privado y demostración real con seis llamadas, dos archivos, síntesis e intervalos solapados; preservar el intento fallido de auditoría (CA-06, CA-07).
  Verificar: ambiental y sistema; suite y ejemplo Windows; oráculo: sin regresiones y verified true con archivos contrastados, sin aumentar presupuesto. Si la conexión sigue fallando, registrar bloqueo sin declarar cierre.

## Fuera de este delta

- Skills, MCP, GUI, cambios en herramientas de archivos, habilitación de pago y aumento automático de límites.

## Notas de implementación (no auditadas)

Selección explícita diferenciada del candidato automático en describeAgent; orquestador respeta elección por agente y override por tarea. Mejora de una selección fija desactivada salvo autorización expresa. Sonda original con expectativas intactas pasa; evidencia DELTA-01-PROBES.json. Nueva regresión recorre planificación/directo y mejora por defecto/desactivada/activada. Pruebas específicas: 16 aprobadas, cero fallos.

Bloqueo de D01-T2: el ejemplo de auditoría agotó cuatro reintentos HTTP ante PROVIDER_NETWORK_ERROR. Dos comprobaciones públicas, sin credenciales, a Gemini y OpenAI expiraron a los cinco segundos; DELTA-01-CONNECTIVITY.json. No se aumentó presupuesto ni se repitió la inferencia real bajo la misma falta de conexión. Conservar REAL-01.json histórico y AUDIT-01-REAL.json fallido. Falta repetir la demostración cuando la red vuelva y auditar el snapshot corregido en una pasada separada.

Regresión completa: la primera ejecución concurrente tuvo 70 aprobadas, dos fallidas y una omitida (DELTA-01-TESTS.txt): callback OAuth rechazado por fetch con «bad port» y caso HTTP/SSE que esperaba completado. No se ocultó el resultado ni se modificó OAuth para este delta. Repetición controlada con `node --test --test-concurrency=1 test/*.test.js`: 73 pruebas, 72 aprobadas, cero fallidas, una omitida, 48,8 segundos; DELTA-01-TESTS-02.txt. La omisión sigue siendo symlink privilegiado y fuente/test de archivos permanecen intactos. El éxito en serie no demuestra ausencia de sensibilidad a puertos/tiempos del entorno en el modo concurrente.

Demo local con Runner: DELTA-01-DEMO.json, verified true, completed, seis llamadas y solapamiento; no sustituye evidencia ambiental remota. Sintaxis, espacios, validador estricto y escaneo privado pasan; DELTA-01-SNAPSHOT.json. Código corregido listo para revisar; etapa bloqueada únicamente en la repetición ambiental pendiente, con incidencias de la primera suite preservadas para la nueva auditoría.

### Continuación del 2026-10-14: bloqueo resuelto

OpenAI volvió a responder; Gemini seguía sin contestar en la comprobación pública. Se eligió ChatGPT OAuth, autorizado para la demostración, sin alterar .env ni habilitar pago/API key de OpenAI. DELTA-01-REAL-02.json conserva el plan inválido rechazado antes de efectos: añadió una tercera tarea con dependencias dentro de un plan paralelo. El ejemplo concreta ahora maxTasks:2 y que la síntesis corresponde a la evaluación del coordinador; sin modificación adicional del core.

DELTA-01-REAL-03.json: Windows, ChatGPT gpt-6-luna con low, completed y verified true; dos archivos exactos contrastados, intervalos solapados, seis llamadas, 1817 tokens de entrada y 537 de salida (2354 reportados). DELTA-01-SNAPSHOT-02.json registra hashes y contraste independiente de archivos; 109 archivos revisados sin coincidencias privadas. La ejecución rechazada anterior consumió una llamada adicional fuera de la ejecución exitosa; su uso se conserva en su JSON, no se elimina ni se suma al presupuesto de otra ejecución.

Suite habitual concurrente repetida: 73 pruebas, 72 aprobadas, cero fallidas, una omitida; DELTA-01-TESTS-03.txt. No se afirma que esto elimine la sensibilidad intermitente previa de las pruebas locales. D01-T2 completada; delta implementada, etapa auditando para una pasada separada contra la lista principal. El historial de bloqueo anterior se conserva.
