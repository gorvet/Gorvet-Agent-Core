# Verificación de implementación de la etapa 03

**Fecha:** 2026-10-14. **Entorno verificado:** Windows, Node.js v24.19.0 del runtime de Codex; Node.js 22 o superior requerido. **Estado:** evidencia de implementación, sin veredicto de auditoría. Suite: 72 pruebas, 71 aprobadas, cero fallidas y una omitida por privilegios.

## Resultado implementado

- `createOrchestrator`: planes individuales, paralelos o encadenados con agentes registrados en una instancia del core.
- Candidatos por agente y perfiles de rigor/economía; elección explícita prevalece, salvo mejora autorizada. Modelo fijo dentro de cada ejecución del Runner.
- Presupuesto compartido de seis llamadas en el ejemplo, sin corte global por duración, con cancelación y timeouts operativos configurables.
- Concurrencia inicial dos, profundidad inicial uno, recuperación técnica acotada con el mismo modelo e historial.
- Revisión por criterios, consulta humana ante ambigüedad y un intento adicional de mejora por defecto. La mejora se ejecuta sin herramientas para no repetir efectos.
- Fallos parciales, dependientes omitidos, uso de cada intento conservado y totales desconocidos cuando falta consumo de un intento.

## Evidencia por tarea

| Tarea | Procedimiento | Resultado/artefacto |
|---|---|---|
| T1 | test/orchestrator.test.js: rigor/economía, elección explícita y candidatos ajenos | Selección básica/exigente y rechazo sin inferencia; ninguna prioridad fija por marca. |
| T2 | Barreras de dos trabajadores, concurrencia uno, dependencias y conflicto de archivos | Solapamiento probado por barrera; ejecución serial al configurar uno; dependientes reciben solo sus resultados; escrituras sobre mismo nombre serializadas sin sobrescritura. |
| T3 | Carreras de reserva y presupuestos cero/dos, timeout global opcional y cancelación | No excede transportes permitidos; tareas canceladas no desaparecen del resultado; sin corte global cuando se omite, aun con timeout legado del core menor que la duración. |
| T4 | Fallos controlados y servidor HTTP/SSE local real | HTTP cuatro y SSE cinco reintentos máximos, sujetos al presupuesto; desconexión y stream bloqueado recuperados con petición idéntica; sin repetición de herramientas ni retry por cuota. |
| T5 | Fixtures de accepted/insufficient/uncertain, selección fija y permiso de mejora, límite cero/uno, consulta cancelable | Consulta sin respuesta no mejora; una mejora con otro candidato sin herramientas; no genera inferencias de mejora al agotar el límite. |
| T6 | Rama fallida, dependiente omitida e independiente completada; eventos y uso | Resultado parcial y relaciones de ejecución/tarea trazables; consumo agregado sin duplicación, con intentos sin métricas registrados como unreportedAttempts. |
| T7 | `npm run orchestrator:demo` y ejecución real con Gemini Free | Demo y real verificadas; [DEMO.json](EVIDENCIA/DEMO.json), [REAL-01.json](EVIDENCIA/REAL-01.json). |
| T8 | Suite, sintaxis, `git diff --check`, validador y escaneo privado local | [TESTS.txt](EVIDENCIA/TESTS.txt), [SNAPSHOT.json](EVIDENCIA/SNAPSHOT.json); sin coincidencias con credenciales reales en los archivos no ignorados. |

## Prueba real

Gemini `gemini-3.5-flash-lite`, proyecto Free confirmado previamente por el usuario. Un plan, dos trabajadores independientes y una síntesis/revisión. Seis intentos y seis respuestas, **2542 tokens reportados**. Los dos archivos existen y coinciden exactamente con sus textos; la salida conserva ambos contenidos.

Intervalos registrados:

- task_2: 2026-10-14T19:51:39.535Z a 19:51:41.452Z.
- task_1: 2026-10-14T19:51:39.535Z a 19:51:41.498Z.

Ambas ejecuciones estuvieron activas a la vez. Los intervalos acreditan solapamiento del trabajo; no miden la planificación interna del servidor Gemini. No se amplió el presupuesto ni se invocó ChatGPT, Groq u Ollama durante esta demostración. ChatGPT conserva su validación real de 02; no se afirma haber repetido la demostración de 03 contra todos los proveedores.

La ejecución real precede a ajustes posteriores de ramas de cancelación, listado de tareas canceladas y contabilización de intentos sin métricas. El recorrido positivo se volvió a comprobar con el Runner y la demo final sin otra inferencia real; el consumo de la demostración no se reescribe como un experimento del snapshot final. Fuente/test de seguridad de archivos siguen idénticos al commit inicial, como acredita SNAPSHOT.json; se conserva la evidencia privilegiada de 01.

## Sensibilidad y límites

- Fallos inyectados antes y después de herramientas, carreras de presupuesto y servidor local que destruye una conexión y deja otra lectura bloqueada.
- No se infieren precios, gratuidad ni cuota restante a partir del catálogo. Las etiquetas económicas son declaraciones de la aplicación.
- La IA evalúa criterios; no es un verificador infalible. Ante ambigüedad la API devuelve needs_input o usa un callback cancelable de la aplicación.
- Un agente ya indicado puede usar el camino directo sin planificación; sin criterios explícitos tampoco se añade revisión automática. La ruta natural consume planificación y evaluación además del trabajo.
- Hay un nivel de delegación efectivo; valores mayores de maxDepth son un techo, no habilitan recursión. No se añadieron herramientas para que trabajadores creen agentes.
- El semáforo pertenece a una instancia del orquestador. Las aplicaciones deben compartir esa instancia si quieren un límite común entre sus ejecuciones.
- El sistema no garantiza detener consumo remoto ya iniciado. Los seis intentos son un control local de admisión, no seis mensajes de cuota equivalentes.
- Sin AUDIT.md ni cierre de 03 en esta pasada; queda para una auditoría separada.
# Corrección posterior — delta 01 (no auditada)

Tras registrar AUDIT.md pasada 1 no coincide, el usuario autorizó corregir. El modelo explícito por agente ahora prevalece en rutas directa y planificada, con override explícito por tarea y mejora desactivada por defecto para una elección fija. Sonda independiente original pasa; nueva regresión recorre ambas rutas y autorización de mejora.

Suite en serie: 73 pruebas, 72 aprobadas, cero fallidas, una omitida por privilegios. La primera ejecución concurrente dejó dos fallos locales conservados (puerto de callback rechazado y caso HTTP/SSE), descritos en TAREAS-delta-01.md; no se declara ausencia de intermitencia. Demo local verified true con seis llamadas y solapamiento. Sintaxis, espacios, validador y escaneo privado pasan.

La repetición real de auditoría falló por conexión antes del plan. Gemini y OpenAI públicos agotaron comprobaciones de cinco segundos sin credenciales; no se aumentó presupuesto. D01-T1 completa, D01-T2 pendiente de conectividad. Etapa bloqueada sin cierre; próxima auditoría separada tras completar evidencia ambiental. Todos los artefactos fallidos y positivos permanecen en EVIDENCIA.
