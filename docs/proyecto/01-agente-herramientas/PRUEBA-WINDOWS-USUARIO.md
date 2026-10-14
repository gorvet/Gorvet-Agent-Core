# Pruebas de Windows aportadas por el usuario

**Fecha de recepción:** 2026-10-14.
**Origen:** salida pegada por el usuario en este chat después de las instrucciones para ejecutar `npm test` desde PowerShell con permisos suficientes.
**Entorno declarado:** Windows; directorio del proyecto. La salida no incluye versión de Node.js, hora exacta, código de salida ni confirmación de elevación. No se presenta como una ejecución realizada por Codex.

## Resumen recibido

```text
✔ redacta credenciales anidadas sin ocultar métricas de tokens
✔ eventos secuenciales, timestamp y errores de destino visibles
✔ traduce texto, instrucciones y esquemas; rechaza capacidades incompatibles
✔ conserva orden, firmas y dos llamadas paralelas una sola vez en el historial
✔ uso real distingue pensamiento y campos ausentes
✔ proveedor propaga abort y no contacta transporte con opciones rechazadas
✔ Runner real crea/lee y aísla agentes, eventos y archivos entre aplicaciones
✔ Gemini simulado recorre tres turnos mediante Runner preservando firma y uso
✔ errores del proveedor y contenido saneado en JSONL y resultado de error
✔ fallo de herramienta termina la tarea sin repetir efectos
✔ maxTurns limita ciclos; timeout cancela el transporte y close cancela tareas
✔ agente sin herramientas no recibe permiso mediante instrucciones
✔ configuración inválida falla antes de inferencia
✔ crea y lee UTF-8; límite por bytes y rechazo de sobrescritura
✔ rechaza escapes, rutas de Windows, ADS, nombres reservados y archivos no textuales
✔ rechaza junctions incluso dentro de la raíz y raíz enlazada
✔ rechaza hardlinks
✔ rechaza enlaces simbólicos de archivo
✔ validación, subcarpeta existente, UTF-8 inválido y cancelación
tests 19
suites 0
pass 19
fail 0
cancelled 0
skipped 0
todo 0
duration_ms 3311.0572
```

Se omiten los tiempos individuales al transcribir el resumen; el total se conserva. Esta evidencia resuelve la omisión anterior de enlaces simbólicos para el handoff de implementación. La auditoría debe valorar la evidencia y sus límites.
