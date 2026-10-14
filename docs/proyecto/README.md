# Gorvet Agent Core — etapas de implementación

**Spec:** [ESPECIFICACION.md](ESPECIFICACION.md)
**Código:** pendiente; este corte solo crea documentación.

## Ciclo

1. Conciliar → `CONCILIACION.md`.
2. Generar tareas → `TAREAS.md` después de cerrar la conciliación.
3. Implementar y verificar.
4. Auditar → `AUDIT.md`; si hay brechas, generar deltas y volver a verificar.

## Ciclo activo

**Objetivo:** definir un prototipo que ejecute herramientas y delegue trabajo con varios modelos.
**Etapas propuestas:** 01–03 para la primera entrega; 04 como integración adicional condicionada.
**Por qué ahora:** el usuario pide definir el proyecto antes de comenzar a programar.
**Criterio de éxito:** alcance y contratos acordados, seguidos de pruebas reproducibles y una demostración real.
**Fuera de este ciclo:** Skills/MCP completos y Electron.
**Siguiente decisión:** guardar la etapa 01 en el primer commit; conciliar 02 antes de implementarla.

## Estado del corte

| # | Carpeta | Resultado | Depende de | Conciliación | Estado | Trabajo activo | Tareas | Auditoría |
|---|---------|-----------|------------|--------------|--------|----------------|--------|-----------|
| 01 | [01-agente-herramientas](01-agente-herramientas/CONCILIACION.md) | Agente Gemini que crea y lee texto de forma controlada | Ninguna | cerrada | cerrada | — | [TAREAS.md](01-agente-herramientas/TAREAS.md) | [coincide, pasada 2](01-agente-herramientas/AUDIT.md) |
| 02 | [02-multiproveedor](02-multiproveedor/CONCILIACION.md) | Misma tarea ejecutable con modelos de distintos proveedores | 01 | borrador-corte | borrador | — | — | — |
| 03 | [03-seleccion-delegacion](03-seleccion-delegacion/CONCILIACION.md) | Selección por tarea y dos subagentes en paralelo | 01, 02 | borrador-corte | borrador | — | — | — |
| 04 | [04-chatgpt-oauth](04-chatgpt-oauth/CONCILIACION.md) | Uso opcional del plan de ChatGPT con OAuth oficial | 02, 03 y elegibilidad | borrador-corte | borrador | — | — | — |

Gemini se usa en 01 para comprobar un adaptador concreto. Ese orden de implementación no le concede prioridad en la política final.

## Cobertura de requisitos

| Spec | Etapa responsable | Riesgo dominante | Frontera externa | Evidencia máxima requerida |
|---|---|---|---|---|
| §§1–4, paquete independiente y agentes | 01 | Compatibilidad | Node.js y Agents SDK | sistema |
| §6, archivos y permisos | 01; regresión en 03 | Seguridad | Sistema de archivos de Windows | ambiental |
| §7, registros y pruebas | Todas | Datos sensibles | Logs y respuestas del proveedor | ambiental |
| §8, Gemini | 01 | Compatibilidad | API de Gemini | ambiental |
| §8, Groq y Ollama | 02 | Proceso externo | APIs y servidor remoto | ambiental |
| §5, selección y rotación entre tareas | 03 | Coste y disponibilidad | Catálogo/configuración y cuotas | sistema |
| §§4, 6, dos subagentes y paralelismo | 03 | Concurrencia | Ejecuciones y archivos compartidos | ambiental |
| §9, OAuth y consumo del plan | 04 | Credenciales y elegibilidad | Autorización e inferencia oficiales | ambiental |
| §10, Skills/MCP y Electron | Fuera del ciclo actual | Contexto futuro | Protocolos y proceso principal | Por acordar |

Cada etapa incluye pruebas y documentación. Una prueba real pendiente impide declarar satisfecho su criterio ambiental, aunque los tests con dobles pasen.

## Bloqueos de validación — etapa 01

- B-01 resuelto: credencial local configurada, nivel Free confirmado por el usuario y prueba real completada con gemini-3.5-flash-lite. Evidencia: GEMINI-REAL.json, contrastada con el archivo real.
- B-02 resuelto para el handoff: el usuario aportó una ejecución con 19 pruebas aprobadas y cero omitidas. Evidencia y límites: [PRUEBA-WINDOWS-USUARIO.md](01-agente-herramientas/PRUEBA-WINDOWS-USUARIO.md).
- Código y tests disponibles; etapa sin cerrar ni auditar. Véase [verificación](01-agente-herramientas/VERIFICACION.md).

## Resultado de auditoría — etapa 01

Pasada 1: no coincide. Se encontró pérdida del consumo reportado en respuestas incompletas de Gemini. Se conserva la evidencia y se propone el delta 01; no se reparó código durante la auditoría. La carpeta todavía no está inicializada como repositorio Git.

## Cierre de etapa 01

Pasada 2: coincide. Corregida la pérdida de consumo en errores; sonda y regresiones aprobadas, ejemplo real completado. Se conserva evidencia privilegiada del usuario para symlinks y la limitación de la sesión de Codex. La conciliación de 02 sigue pendiente.
