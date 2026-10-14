# Verificación de implementación — etapa 01

**Fecha:** 2026-10-14
**Estado actual:** etapa cerrada por AUDIT.md pasada 2. Este documento conserva la verificación de implementación previa; la auditoría contiene la decisión de cierre.
**Entorno:** Windows, Node.js 24.13.0, npm 11.6.2.

## Resultados reproducibles

| Procedimiento | Resultado observado | Limitación |
|---|---|---|
| `npm test` | 19 tests: 18 aprobados, 0 fallidos y 1 omitido | Windows no permitió crear un enlace simbólico de archivo |
| `npm test`, ejecución posterior aportada por el usuario | 19 aprobados, 0 fallidos y 0 omitidos; duración 3311.0572 ms | Salida recibida en el chat; no ejecutada por Codex ni acompañada de metadatos completos |
| `npm run check` | Sintaxis válida de src, examples, test y scripts | No es comprobación estática de tipos |
| `npm run demo` | Código 0; creación, lectura y salida exacta; Runner real con modelo determinista | No usa inferencia |
| Instalación npm con versiones fijadas | 61 paquetes instalados; auditoría inicial con 0 vulnerabilidades conocidas | Resultado de la instalación, no garantía futura |
| Validador estructural de etapa con `--strict` | Contratos y trazabilidad comprobados | El índice usa «aprobada; ver archivo» para distinguir conciliación del estado de etapa |
| Prueba real Gemini con `gemini-3.5-flash-lite` | Código 0, estado completed y verified true; tres solicitudes, archivo creado/leído y salida exacta | Solo se verifica este modelo y esta tarea; nivel Free confirmado por el usuario |

El resultado saneado de la demo está en [DEMO.json](DEMO.json). Sus archivos y logs locales están en las carpetas ignoradas `workspaces` y `logs`.

## Sensibilidad de las pruebas

- Se inyectan errores del proveedor, de herramientas, de límite de turnos y de timeout. Los tests comprueban fallos explícitos sin reintentos de efectos.
- Las pruebas usan directorios temporales reales para escapes, tamaños, sobrescritura, junctions y hardlinks. El archivo fuera de la raíz conserva su contenido.
- Las pruebas del SDK detectaron incompatibilidades de formato entre cadenas y objetos de salida de herramientas y la representación de outputType; después de corregir la traducción pasaron los ciclos completos.
- Un fixture conserva firmas de pensamiento y dos llamadas en el orden original sin duplicar el turno nativo.
- Se verifica que métricas de tokens no se oculten por la redacción y que secretos conocidos, bearer y firmas no aparezcan en eventos.

## Verificación ambiental adicional

El usuario aportó una ejecución posterior con la prueba de enlaces simbólicos aprobada. El resumen y la procedencia se conservan en [PRUEBA-WINDOWS-USUARIO.md](PRUEBA-WINDOWS-USUARIO.md). La omisión de la primera ejecución queda conservada como evidencia histórica, no como bloqueo actual.

## Validación real completada

El usuario confirmó proyecto en nivel Free. Se configuró `gemini-3.5-flash-lite`, que figura con nivel gratuito en los [precios oficiales](https://ai.google.dev/gemini-api/docs/pricing), sin activar facturación ni usar otro modelo.

Se ejecutó `node --env-file=.env examples/text-agent.js` con el Node.js del runtime integrado. [GEMINI-REAL.json](GEMINI-REAL.json) conserva el resultado saneado. Uso reportado: 1177 tokens de entrada, 141 de salida y 1318 totales, en tres solicitudes. Se contrastaron la salida, el resultado de lectura y el archivo real. Se comprobó que la credencial no aparezca en la evidencia.

La consulta previa del catálogo no era una prueba de inferencia. Esta ejecución sí valida el adaptador y ambas herramientas con Gemini real. La auditoría de aceptación valoró la prueba ambiental aportada por el usuario y la identidad del código de seguridad.

La auditoría separada quedó registrada en [AUDIT.md](AUDIT.md): pasada 1 fallida, delta 01 implementado y pasada 2 con veredicto coincide. La suite ampliada tiene 27 tests: Codex ejecutó 26 con éxito y uno quedó omitido por permisos; ese caso conserva la evidencia privilegiada del usuario sobre código sin cambios.
