# Etapa 04 — Skills

**Estado:** borrador-corte
**Spec:** [ESPECIFICACION.md](../ESPECIFICACION.md) §§1, 2, 10, 12.

El usuario aprueba el orden de esta etapa, pero su alcance detallado y criterios todavía son propuestas. No autoriza implementación ni generación de tareas.

## Resultado observable

Una aplicación puede asignar Skills compatibles con el estándar abierto Agent Skills a sus agentes mediante el núcleo reutilizable.

## Dependencias

- **DEP-01 — etapa 03:** prevista antes de esta etapa por el orden aprobado; debe estar cerrada antes de implementar o tener excepción conciliada.

## Entra

- Propuesta: descubrimiento, validación, asignación y carga de Skills desde ubicaciones autorizadas por cada aplicación.
- Propuesta: conservar la separación entre instrucciones de un Skill y los permisos efectivos de herramientas.
- Compatibilidad documentada y ejemplos/pruebas contra la versión oficial que se acuerde al conciliar.

## No entra

- MCP completo, interfaz y permisos otorgados automáticamente por instrucciones.
- Fuentes de Skills, instalación o ejecución de scripts no acordadas en la conciliación.

## Aclaraciones

- **Baseline:** borrador del 2026-10-14.
- El usuario aprueba Skills como etapa 04 después del orquestador. El antiguo borrador OAuth de 04 se conserva como referencia y su alcance vigente pertenece a 02.

## Criterios de aceptación

- **CA-01 — [condición de salida | invariante acumulado]:** Skill de prueba conforme a la versión acordada → agente lo recibe y utiliza en una tarea observable; entrada inválida se rechaza con explicación; evidencia sistema.
- **CA-02 — [invariante acumulado | condición de salida]:** Skill pide una herramienta o ubicación no autorizada → no obtiene ese permiso por sus instrucciones; evidencia conductual.
- **CA-03 — [invariante acumulado | condición de salida]:** dos aplicaciones asignan Skills distintos → sus catálogos y contexto quedan aislados; evidencia sistema.

## Riesgos y compatibilidad

- Contenido externo, permisos, rutas y cambios del estándar. Versión y corpus de validación se acordarán antes de cerrar.

## Bloqueos

- Ninguno confirmado; etapa futura sin conciliación detallada.

## Preguntas abiertas

- ¿Qué ubicaciones y formatos se admitirán al comienzo?
- ¿Solo instrucciones y recursos, o también scripts con permisos explícitos?
- ¿Cómo se instalarán, habilitarán y actualizarán los Skills?

## Criterio para cerrar conciliación

Responder las preguntas con el usuario, verificar el estándar y acordar alcance, aceptación y evidencia antes de generar TAREAS.md.
