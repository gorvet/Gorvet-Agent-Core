# Tareas — etapa 04 Skills y complementos

**Principal:** sí
**Origen:** CONCILIACION.md cerrada 2026-10-14
**Spec:** ESPECIFICACION.md §§1, 2, 6, 10, 12
**Estado:** auditada

## Listado

- [x] T1 — Validación Agent Skills/Agent Plugins y catálogo por aplicación (CA-01, CA-05).
  Impacto: src/skills, dependencias YAML/ZIP, catálogo e identidad.
  Verificar: conductual; manifiestos válidos/inválidos, sin red, hijos inmediatos y fallos aislados.
- [x] T2 — Instalar carpetas y ZIP completos conservando archivos (CA-01, CA-04).
  Impacto: filesystem, límites, instalación atómica y limpieza.
  Verificar: conductual; filesystem temporal, bytes idénticos, rutas peligrosas, duplicados, límites y ausencia de instalación parcial.
- [x] T3 — Leer recursos y ejecutar scripts con política configurable (CA-03, CA-04).
  Impacto: procesos, intérpretes, entorno y cancelación.
  Verificar: sistema; Node real con texto y binario; bloqueo, cancelación, salida excesiva y permisos ausentes; comprobar terminación.
- [x] T4 — Integrar catálogo, selección y herramientas mediante SDK público (CA-02, CA-03, CA-04, CA-06).
  Impacto: configuración/core, contexto por agente y presupuesto del orquestador.
  Verificar: sistema; Runner real y modelo determinista activan Skill, leen recurso y ejecutan script; selección manual y denegación entre agentes/aplicaciones.
- [x] T5 — API/CLI, ejemplo, documentación y regresión (CA-01, CA-03, CA-06).
  Impacto: index, examples, scripts, README.
  Verificar: sistema y estructural; CLI instalar/listar, ejemplo sin red, npm test y npm run check; registrar evidencia.

## Trazabilidad

| Criterio | Tareas | Verificación prevista |
|---|---|---|
| CA-01 | T1, T2, T5 | Tests y CLI real |
| CA-02 | T4 | Runner y aislamiento |
| CA-03 | T3, T4, T5 | Script real y ejemplo |
| CA-04 | T2, T3, T4 | Fallos, límites y cancelación |
| CA-05 | T1 | Corpus portable |
| CA-06 | T4, T5 | SDK, regresión y documentación |

## Verificación global

- [x] Tests y lints relevantes.
- [x] Documentación/configuración actualizadas.
- [x] Sin cambios fuera del alcance aprobado.

## Fuera de este listado

Interfaz, descargas, dependencias automáticas, MCP activo, hooks y sandbox de procesos.

## Notas de implementación (no auditadas)

Verificación y límites en VERIFICACION.md. Suite completa: 81 aprobadas y 1 omitida; tras ajustes finales, 9 pruebas de Skills y 29 de runtime/orquestación aprobadas. Demo completa y CLI verificadas. La auditoría independiente queda pendiente.

## Cierre de auditoría

Pasada 2 coincide el 2026-10-14, después del delta 01. Suite: 83 pruebas, 82 aprobadas y 1 omitida. Sonda de aislamiento deniega los tres intentos; colaboración autorizada y recursos compartidos verificados. Evidencia nueva en AUDIT.md; la pasada fallida se conserva.
