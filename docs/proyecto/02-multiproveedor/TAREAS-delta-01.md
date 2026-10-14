# Delta 01 — etapa 02 consumo y errores SSE

**Principal:** no
**Cierra:** AUDIT.md pasada 1; CA-03, CA-05, CA-08, CA-09; E-03; H-01 y H-02.
**Hueco:** pérdida de métricas previas y exposición de mensajes crudos al fallar la lectura del stream.
**Estado:** implementada

## Listado

- [x] D01-T1 — Conservar uso previo cuando una terminal omite métricas, sin sumar snapshots ni duplicar consumo (CA-03, CA-08; T8 principal).
  Impacto: src/providers/chatgpt.js y pruebas de proveedor/runtime.
  Verificar: conductual; ejecutar sonda usage-before-terminal y regresiones completed/failed/incomplete/interrupción, campos ausentes y cero explícito; oráculo: conservar siete tokens conocidos, null solo para datos no reportados y cero solo si fue reportado; una entrada de uso por respuesta.
- [x] D01-T2 — Sanear errores de lectura/decodificación del stream, incluso antes de reportar uso, conservando códigos seguros y cancelación (CA-03, CA-05, CA-09; T7–T8 principal).
  Impacto: proveedor ChatGPT y pruebas integradas de observabilidad.
  Verificar: sistema; inyectar error de lectura con marcador privado sintético, con/sin uso previo, ejecutar Runner con onEvent y JSONL temporal; oráculo: marcador ausente de error, resultado, eventos y archivo; error explícito, cancelación reconocible y uso intacto.
- [x] D01-T3 — Reejecutar sondas independientes y regresiones, guardar evidencia sin reemplazar la pasada fallida (CA-03, CA-05, CA-08, CA-09; T11 principal).
  Impacto: evidencia y notas de implementación del delta.
  Verificar: sistema; sonda independiente, suite, sintaxis y validador; oráculo: ambas sondas y control positivo pasan, sin regresiones ni cambios en herramientas de archivos. No repetir inferencia real si solo cambian ramas de error y las pruebas acreditan el recorrido positivo conservado.

## Fuera de este delta

- Orquestador y límites de 03; reintentos nuevos; activación Groq/Ollama; cambios de criterios de 02; cierre sin auditoría posterior.
- No borrar artefactos de la pasada 1 ni implementar dentro de la auditoría.

## Notas de implementación (no auditadas)

Snapshots conservan campos previos y cero explícito; errores del lector usan mensajes fijos y códigos permitidos. Regresiones integradas verifican resultado, onEvent y JSONL con/sin métricas. Sondas originales pasan; evidencia DELTA-01-PROBES.json.
