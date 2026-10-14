# Etapa 03 — selección de modelos y delegación paralela

**Estado:** borrador-corte
**Spec:** [ESPECIFICACION.md](../ESPECIFICACION.md) §§4–7, 10.

## Resultado observable

Un coordinador selecciona modelos mediante reglas de tarea, delega dos trabajos independientes en paralelo y reúne resultados con uso y errores trazables.

## Dependencias

- **DEP-01 — etapas 01 y 02:** requieren estado `cerrada` antes de implementar; actualmente borradores, sin excepción propuesta.

## Entra

- Política configurable por complejidad declarada, capacidades, destinos permitidos y presupuesto.
- Modelo explícito por agente/tarea, con reglas de elegibilidad comunes.
- Rotación entre tareas o subtareas y recuperación limitada antes de efectos inciertos.
- Coordinador y dos subagentes con herramientas asignadas y contextos separados.
- Concurrencia limitada, fallos parciales, cancelación y acumulación de consumo sin duplicación.
- Ejemplo CLI completo, pruebas automatizadas y demostración real del prototipo.

## No entra

- Clasificador automático de complejidad, cambio de modelo dentro de un ciclo activo, memoria persistente, Skills, MCP e interfaz.

## Aclaraciones

- **Baseline:** propuesta del 2026-10-14, sin cierre.
- 2026-10-14 — **Decisión del usuario:** rotar modelos según necesidad y complejidad.
  - Motivo: aprovechar varios modelos sin jerarquía fija de proveedores.
  - Consecuencias: las reglas deben ser configurables y la razón de selección observable.

## Criterios de aceptación

- **CA-01 — invariante acumulado:** tareas de complejidad distinta y requisitos explícitos → la política elige candidatos elegibles y registra la razón; sin candidato válido falla; cuota desconocida no equivale a ilimitada; evidencia `conductual`.
- **CA-02 — invariante acumulado:** un modelo explícito viola permisos de destino o capacidades → rechazo sin transmisión; evidencia `conductual`.
- **CA-03 — invariante acumulado:** dos tareas independientes con dobles controlados → ambas comienzan antes de que finalice cualquiera, con máximo dos ejecuciones; recursos en conflicto no se modifican concurrentemente; evidencia `sistema` mediante barreras de sincronización y eventos.
- **CA-04 — invariante acumulado:** falla un subagente o vence un límite → resultado parcial/fallido explícito, uso individual conservado y sin repetir efectos inciertos; evidencia `sistema`.
- **CA-05 — invariante acumulado:** permisos y profundidad restringidos → un subagente no obtiene herramientas nuevas por instrucciones ni delega indefinidamente; evidencia `conductual`.
- **CA-06 — condición de salida:** proveedores de 02 disponibles y política configurada → coordinador delega dos subtareas, se generan dos archivos distintos y una síntesis correcta; evidencia `ambiental` en Windows, una ejecución completa con intervalos solapados, logs saneados y archivos verificados. Si el proveedor impide concurrencia, registrar el fallo sin afirmar paralelismo.

## Riesgos y compatibilidad

- Multiplicación del consumo por delegación y contexto repetido.
- Cuotas remotas y traducción de resultados de agentes a herramientas.
- Conflictos de archivos, cancelación tardía y efectos parcialmente ejecutados.

## Bloqueos

- Ninguno confirmado en la definición; las dependencias aún no están implementadas.

## Preguntas abiertas

- ¿Se aprueban complejidad declarada por la aplicación y reglas explícitas en el prototipo? Propuesta: sí.
- ¿Se aprueba rotar solo entre tareas/subtareas? Propuesta: sí.
- ¿Se aprueban dos ejecuciones paralelas y un solo nivel de delegación para el ejemplo? Propuesta: sí; límites configurables y acotados.
- ¿Qué presupuestos y destinos de datos estarán autorizados? Se resuelve antes de ejecutar pruebas reales de varios proveedores.

## Criterio para cerrar conciliación

Acordar selección, límites, política de recuperación y prueba real; dependencias cerradas o excepción justificada aprobada.
