# Etapa 02 — ejecución con varios proveedores

**Estado:** borrador-corte
**Spec:** [ESPECIFICACION.md](../ESPECIFICACION.md) §§3, 7, 8.

## Resultado observable

La misma aplicación ejecuta una tarea de texto y herramientas con un modelo elegido explícitamente de distintos proveedores, sin cambiar su lógica.

## Dependencias

- **DEP-01 — etapa 01:** requiere estado `cerrada` antes de implementar; actualmente borrador, sin excepción propuesta.

## Entra

- Registro configurable de proveedores/modelos y capacidades verificadas.
- Adaptadores Ollama remoto y, si se aprueba, Groq.
- Selección explícita por proveedor y modelo; pruebas de contrato compartidas y errores por incompatibilidad.
- Configuración externa, autenticación del servicio remoto, consumo y límites reportados cuando existan.
- Pruebas reales por adaptador y ejemplo configurable.

## No entra

- Selección por complejidad, rotación automática, delegación, OAuth y modelos adicionales sin necesidad acordada.

## Aclaraciones

- **Baseline:** propuesta del 2026-10-14, sin cierre.
- 2026-10-14 — **Decisión del usuario:** considerar varios modelos, incluido Ollama remoto y posiblemente Groq.
  - Motivo: utilizar recursos adecuados a cada necesidad.
  - Consecuencias: no inferir que todos los modelos ofrecen herramientas ni que el plan gratuito tiene capacidad ilimitada.

## Criterios de aceptación

- **CA-01 — invariante acumulado:** una tarea nombra proveedor/modelo → se resuelve ese candidato; nombres desconocidos fallan antes de inferencia y no recurren a OpenAI por defecto; evidencia `conductual`.
- **CA-02 — invariante acumulado:** un modelo no admite una capacidad u opción requerida → error de compatibilidad sin solicitud incompatible; evidencia `conductual`.
- **CA-03 — invariante acumulado:** respuestas con cuota, timeout y errores de autenticación → error normalizado y registro saneado, sin inventar tokens o cuota; evidencia `conductual`.
- **CA-04 — condición de salida:** endpoints y modelos aprobados disponibles → cada adaptador incluido completa una tarea real con herramienta y registra versión/modelo, resultado y uso disponible; evidencia `ambiental`, una ejecución completa por proveedor con cero llamadas al destino equivocado y log saneado. El alcance no se declara completo con proveedores sin verificar.
- **CA-05 — invariante acumulado:** suite compartida sobre los adaptadores → mismos contratos públicos para herramientas y resultados, con diferencias documentadas; evidencia `sistema`.

## Riesgos y compatibilidad

- Compatibilidad parcial de OpenAI; versión y modelo del servidor Ollama.
- Modelos y cuotas cambiantes de Groq; la disponibilidad debe comprobarse.
- Transporte remoto y permisos para transmitir datos a cada destino.

## Bloqueos

- Ninguno confirmado; credenciales y endpoint de pruebas pendientes de comprobar.

## Preguntas abiertas

- ¿Se incluye Groq en la primera entrega o se mantiene solo como candidato futuro? Propuesta: incluirlo.
- ¿Qué endpoint y modelo Ollama se usarán para validación, y qué autenticación requiere? Se resuelve antes de la prueba real; no escribir secretos en estos documentos.
- ¿Qué modelos concretos se habilitan para Gemini y Groq? Propuesta: elegir modelos disponibles con herramientas y registrar las versiones durante implementación.

## Criterio para cerrar conciliación

Acordar los adaptadores comprometidos, las capacidades mínimas y el entorno real de validación; dependencia 01 cerrada o excepción explícitamente aprobada.
