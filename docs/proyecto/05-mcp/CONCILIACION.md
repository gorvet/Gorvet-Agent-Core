# Etapa 05 — herramientas MCP

**Estado:** borrador-corte
**Spec:** [ESPECIFICACION.md](../ESPECIFICACION.md) §§1, 2, 10, 12.

El usuario aprueba el orden de esta etapa, pero el alcance detallado todavía requiere preguntas y conciliación. No hay tareas ni implementación aprobadas.

## Resultado observable

Una aplicación conecta herramientas MCP autorizadas y las asigna a sus agentes mediante el mismo núcleo.

## Dependencias

- **DEP-01 — etapa 03:** infraestructura de agentes y ejecución; debe estar cerrada o tener una excepción conciliada antes de implementar.
- El orden de desarrollo aprobado sitúa esta etapa después de 04 Skills; no se presupone que MCP necesite técnicamente un Skill para funcionar.

## Entra

- Propuesta: conexión a servidores MCP configurados explícitamente, descubrimiento y selección de herramientas por aplicación/agente.
- Propuesta: gestión de conexión, errores, cancelación, registro saneado y permisos coherentes con el core.
- Pruebas con servidores de referencia y una integración real que se elegirá al conciliar.

## No entra

- Activar servidores, herramientas o credenciales por instrucciones del modelo.
- Transportes, autenticaciones, servidores externos e interfaz no acordados.

## Aclaraciones

- **Baseline:** borrador del 2026-10-14.
- El usuario aprueba MCP como etapa 05, después de Skills.

## Criterios de aceptación

- **CA-01 — [condición de salida | invariante acumulado]:** servidor y herramienta autorizados → un agente ejecuta una tarea mediante MCP y devuelve su resultado; falla de forma explícita si el servidor no está disponible; evidencia sistema.
- **CA-02 — [invariante acumulado | condición de salida]:** herramienta no asignada o servidor no autorizado → no se ejecuta ni se concede acceso por instrucciones; evidencia conductual.
- **CA-03 — [invariante acumulado | condición de salida]:** cancelación, desconexión o error remoto → recursos y resultado final coherentes, sin secretos en registros; evidencia sistema.

## Riesgos y compatibilidad

- Procesos y destinos externos, permisos, autenticación y ciclo de vida; transportes y versión del protocolo pendientes de conciliar.

## Bloqueos

- Ninguno confirmado; etapa futura sin definición operativa cerrada.

## Preguntas abiertas

- ¿Qué transportes y tipos de servidores entran primero?
- ¿Qué permisos, credenciales y herramientas se permitirán por aplicación?
- ¿Qué servidor real se usará para validar y qué recursos MCP entran además de herramientas, si alguno?

## Criterio para cerrar conciliación

Acordar con el usuario servidores, transportes, permisos, alcance y evidencia antes de generar TAREAS.md.
