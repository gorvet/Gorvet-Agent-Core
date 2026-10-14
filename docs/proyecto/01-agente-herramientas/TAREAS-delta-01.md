# Delta 01 — etapa 01

**Principal:** no
**Cierra:** AUDIT.md pasada 1; CA-04; E-03; H-01.
**Hueco:** el consumo reportado por Gemini se pierde cuando una respuesta se transforma en error de incompleta, bloqueada o inválida.
**Estado:** implementada

## Listado

- [x] D01-T1 — Conservar uso disponible en errores de respuesta del adaptador y acumularlo una sola vez en el runtime (CA-04; TAREAS.md T4; AUDIT.md H-01).
  Impacto: contratos de error, runtime y observabilidad; sin cambiar el baseline.
  Verificar: conductual; ejecutar la sonda de auditoría y pruebas de respuestas incompletas/bloqueadas con y sin usageMetadata; oráculo: tarea fallida conserva 10/2/12 tokens y una solicitud cuando se reportan, sin duplicación ni métricas inventadas cuando faltan.
- [x] D01-T2 — Añadir regresiones para uso en errores y verificar el resto de la etapa (CA-04, invariantes CA-01–03 y CA-05).
  Impacto: pruebas y documentación del contrato de uso.
  Verificar: sistema; suite, comprobación sintáctica y sonda; oráculo: no se pierde uso en error, éxito y fallo de herramienta no duplican consumo; la prueba Windows privilegiada conserva su evidencia y no se atribuye a otra ejecución.

## Fuera de este delta

Otros proveedores, selección de modelos, subagentes, interfaz, audio, imágenes, OAuth, Skills, MCP, cambios de permisos del sistema o modificación de los criterios para adaptarlos al código.

La corrección no se implementa en la pasada de auditoría. Después de ejecutarla se añade una nueva pasada contra el listado principal y se conserva el resultado fallido original.

## Notas de implementación (no auditadas)

Se preservan métricas normalizadas en los errores de conversión y se acumulan una sola vez en runtime. Los errores no contienen la respuesta cruda. Se añadieron ocho regresiones para conversión, cancelación y consumo en fallos. La sonda que falló en pasada 1 ahora pasa; evidencia: EVIDENCIA/probes-delta-01.json. La prueba privilegiada de archivos no cambió y conserva la evidencia aportada por el usuario. Comprobación sintáctica aprobada.
