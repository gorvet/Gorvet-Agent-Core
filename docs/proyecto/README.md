# Gorvet Agent Core — etapas de implementación

**Spec:** [ESPECIFICACION.md](ESPECIFICACION.md)
**Código:** etapas 01–06 cerradas tras auditoría. Versión 0.2.0 instalable y verificada desde una app externa; API pública en src/index.js. Gmail opcional y fuera del cierre.

## Ciclo

1. Conciliar → `CONCILIACION.md`.
2. Generar tareas → `TAREAS.md` después de cerrar la conciliación.
3. Implementar y verificar.
4. Auditar → `AUDIT.md`; si hay brechas, generar deltas y volver a verificar.

## Ciclo activo

**Objetivo:** definir un prototipo que ejecute herramientas y delegue trabajo con varios modelos.
**Etapas:** 01–03 para el prototipo; 04 Skills y 05 MCP como ampliaciones cerradas tras auditoría. OAuth pertenece a 02.
**Por qué ahora:** 04 cerrada; el usuario corrige el desvío de 05: consumir una integración existente sin trasladar configuración técnica al consumidor.
**Criterio de éxito:** alcance y contratos acordados, seguidos de pruebas reproducibles y una demostración real.
**Fuera de este ciclo:** Electron y modificaciones de correo.
**Siguiente paso:** utilizar el core auditado en aplicaciones de desarrollo; cualquier ampliación se define por separado. Gmail es opcional. El commit inicial de 01 es a390fed; el punto de control siguiente reúne las etapas 02 y 03 auditadas.

## Estado del corte

| # | Carpeta | Resultado | Depende de | Conciliación | Estado | Trabajo activo | Tareas | Auditoría |
|---|---------|-----------|------------|--------------|--------|----------------|--------|-----------|
| 01 | [01-agente-herramientas](01-agente-herramientas/CONCILIACION.md) | Agente Gemini que crea y lee texto de forma controlada | Ninguna | cerrada | cerrada | — | [TAREAS.md](01-agente-herramientas/TAREAS.md) | [coincide, pasada 2](01-agente-herramientas/AUDIT.md) |
| 02 | [02-multiproveedor](02-multiproveedor/CONCILIACION.md) | Gemini/ChatGPT OAuth operativos; Groq/Ollama preparados | 01 | cerrada | cerrada | — | [TAREAS.md](02-multiproveedor/TAREAS.md) | [coincide, pasada 2](02-multiproveedor/AUDIT.md) |
| 03 | [03-seleccion-delegacion](03-seleccion-delegacion/CONCILIACION.md) | Selección por tarea y dos subagentes en paralelo | 01, 02 | aprobada; ver archivo | cerrada | — | [TAREAS.md](03-seleccion-delegacion/TAREAS.md) | [coincide, pasada 2](03-seleccion-delegacion/AUDIT.md) |
| 04 | [04-skills](04-skills/CONCILIACION.md) | Skills y complementos completos | 03 | cerrada | cerrada | — | [TAREAS.md](04-skills/TAREAS.md) | [coincide, pasada 2](04-skills/AUDIT.md) |
| 05 | [05-mcp](05-mcp/CONCILIACION.md) | Herramientas MCP autorizadas | 03; después de 04 en el plan | aprobada; ver archivo | cerrada | — | [TAREAS.md](05-mcp/TAREAS.md) | [coincide, pasada 2](05-mcp/AUDIT.md) |
| 06 | [06-reutilizacion](06-reutilizacion/CONCILIACION.md) | Core instalable y contexto por aplicación | 01–05 | aprobada; ver archivo | cerrada | — | [TAREAS.md](06-reutilizacion/TAREAS.md) | [coincide, pasada 1](06-reutilizacion/AUDIT.md) |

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
| §9, OAuth y consumo del plan | 02 | Credenciales y elegibilidad | Autorización e inferencia oficiales | ambiental |
| §10, Skills | 04; fuera del prototipo 01–03 | Seguridad y compatibilidad | Skills externos | sistema (propuesto) |
| §10, MCP | 05; fuera del prototipo 01–03 | Proceso externo y permisos | Servidores MCP | sistema; revisión 3 auditada |
| §10, Electron | Fuera del ciclo actual | Contexto futuro | Proceso principal | Por acordar |

Cada etapa incluye pruebas y documentación. Una prueba real pendiente impide declarar satisfecho su criterio ambiental, aunque los tests con dobles pasen.

## Bloqueos de validación — etapa 01

- B-01 resuelto: credencial local configurada, nivel Free confirmado por el usuario y prueba real completada con gemini-3.5-flash-lite. Evidencia: GEMINI-REAL.json, contrastada con el archivo real.
- B-02 resuelto para el handoff: el usuario aportó una ejecución con 19 pruebas aprobadas y cero omitidas. Evidencia y límites: [PRUEBA-WINDOWS-USUARIO.md](01-agente-herramientas/PRUEBA-WINDOWS-USUARIO.md).
- Estado durante la verificación inicial: pendiente de auditoría. El cierre posterior está registrado más abajo. Véase [verificación](01-agente-herramientas/VERIFICACION.md).

## Resultado de auditoría — etapa 01

Pasada 1: no coincide. Se encontró pérdida del consumo reportado en respuestas incompletas de Gemini. Se conserva la evidencia y se propone el delta 01; no se reparó código durante la auditoría. La carpeta todavía no está inicializada como repositorio Git.

## Cierre de etapa 01

Pasada 2: coincide. Corregida la pérdida de consumo en errores; sonda y regresiones aprobadas, ejemplo real completado. Se conserva evidencia privilegiada del usuario para symlinks y la limitación de la sesión de Codex. En ese momento, la conciliación de 02 seguía pendiente; ahora está cerrada y sus tareas están listas.

## Hoja de ruta aprobada — 2026-10-14

01 agente y herramientas; 02 proveedores y OAuth; 03 orquestador y subagentes; 04 Skills; 05 MCP. Los detalles de 03–05 se preguntarán antes de implementar cada etapa. El [antiguo borrador OAuth](04-chatgpt-oauth/CONCILIACION.md) se conserva como referencia histórica, sin trabajo duplicado.

## Handoff de implementación 02

Implementada y verificada el 2026-10-14. Gemini y ChatGPT OAuth completaron herramientas reales; Groq/Ollama permanecen preparados y desactivados. Suite: 55 tests, 54 aprobados y una omisión privilegiada, con código de archivos sin cambios respecto a 01. [Evidencia de implementación](02-multiproveedor/VERIFICACION.md). La auditoría y el commit de esta etapa quedan pendientes; no se inicia 03.

## Auditoría 02, pasada 1

Veredicto no coincide: sondas independientes reproducen pérdida de métricas previas y propagación de mensajes crudos al fallar un stream. Suite: 54 aprobadas y una omitida por privilegios; ambas demostraciones reales pasan. [Auditoría](02-multiproveedor/AUDIT.md) y [delta 01 pendiente](02-multiproveedor/TAREAS-delta-01.md). Sin reparación de código en esta pasada; 03 no se implementa hasta cerrar esta dependencia.

Etapa 02 cerrada tras pasada 2: delta 01 corregido, 56 pruebas aprobadas y una omisión privilegiada documentada. Continúa 03 conforme a decisiones acordadas.

## Handoff de implementación 03

Orquestador implementado y verificado: 72 pruebas, 71 aprobadas y una omisión privilegiada conservada; cero fallidas. Prueba Gemini Free: dos archivos correctos con trabajadores solapados, síntesis y seis llamadas, 2542 tokens reportados. [Verificación](03-seleccion-delegacion/VERIFICACION.md). Pendiente auditoría separada; no se ha cerrado 03 ni iniciado 04.

## Corrección tras auditoría 03, pasada 1

Veredicto no coincide: el orquestador ignoraba la elección explícita por agente. Usuario autorizó la corrección después de registrar la auditoría. Delta 01 corrige selección y autorización de mejoras, con sonda original y regresiones. D01-T2 bloqueada por conexión: la repetición real falló antes de planificar y los endpoints públicos de Gemini/OpenAI agotan cinco segundos. No se cierra 03 ni se inicia Skills. Evidencia y trabajo pendiente en [delta 01](03-seleccion-delegacion/TAREAS-delta-01.md).

Bloqueo ambiental de 03 resuelto: ChatGPT OAuth completó dos archivos y síntesis con seis llamadas, 2354 tokens reportados e intervalos solapados. Suite habitual repetida: 72 aprobadas, cero fallidas y una omitida. Delta 01 implementada; comienza auditoría separada de la lista principal.

## Cierre de etapa 03

Auditoría pasada 2 coincide: selección explícita por agente/tarea conservada; suite habitual repetida con 72 aprobadas, cero fallidas y una omitida; prueba ChatGPT OAuth con dos archivos correctos, intervalos solapados y síntesis, seis llamadas y 2354 tokens reportados. Archivos y JSONL contrastados independientemente; escaneo sin coincidencias privadas. Historial fallido y sensibilidad intermitente de pruebas locales conservados en AUDIT.md. Etapa cerrada; 04 Skills pendiente de conciliación detallada. No se ha creado un commit nuevo.

## Punto de control Git de etapas 02 y 03

El usuario autorizó continuar con el commit tras el cierre de 03. Se guardan código, pruebas, documentación y evidencias de ambas etapas, junto con el roadmap existente. Escaneo privado previo sin coincidencias (03-seleccion-delegacion/EVIDENCIA/PRE-COMMIT-SNAPSHOT.json). .env, credenciales DPAPI, dependencias, logs y archivos de trabajo permanecen fuera del repositorio. El alcance detallado de Skills sigue sin aprobarse.

## Cierre de etapa 04

Pasada 1 detectó acceso cruzado mediante rutas de una Skill no asignada. Delta 01 implementada y pasada 2 coincide: colaboración entre Skills asignadas preservada; recursos comunes disponibles; destinos ajenos denegados también por alias. Suite fresca: 82 aprobadas y 1 omitida. Continúa 05 MCP; modelos pequeños y ejecutores mecánicos siguen siendo ideas, sin implementación añadida.

## Avance de etapa 05 — 2026-10-15

Integración MCP mediante SDK público, stdio/Streamable HTTP, herramientas por aplicación/agente/tarea, cancelación y cierre verificados. Servidor Gmail de consulta y ejemplo OAuth preparados. Etapa bloqueada para T4: el conector Gmail del chat requiere reautenticación; el ejemplo del core requiere un cliente OAuth de escritorio y consentimiento propios. Evidencia en [VERIFICACION.md](05-mcp/VERIFICACION.md). Sin consulta real de correo ni auditoría de cierre.


Actualización 05: conector Gmail del chat recuperado; perfil, búsqueda de tres identificadores y lectura de un mensaje completados. Sigue pendiente autorizar y probar Gmail desde el servidor MCP de la aplicación local.


## Corrección de rumbo 05 — 2026-10-15

Revisión 2 aprobada: el consumidor conecta y autoriza; el desarrollador prepara la integración. El laboratorio Gmail propio no es una condición para usar el producto. Base MCP implementada y probada; falta integrar y validar un servicio de correo existente desde el core y auditar. Las notas históricas sobre habilitar Gmail API se refieren exclusivamente al laboratorio.


Prioridad vigente: core reutilizable para aplicaciones propias y de otros desarrolladores. Sin proveedor adicional contratado ni desarrollo de una app pública de correo en este ciclo.


## Auditoría 05, pasada 1 — 2026-10-15

No coincide: base stdio/HTTP y ciclo de vida verificados, suite fresca con 92 aprobadas y una omitida. Sonda independiente detecta que el token Bearer aislado de una cabecera configurada puede quedar visible en registros. Delta 01 pendiente; no se reparó implementación durante la auditoría. T4 de correo permanece pendiente y no se amplía a un producto distribuido. Véase 05-mcp/AUDIT.md.


Revisión 3 de 05: el usuario retira Gmail del requisito de cierre porque no todas las apps lo usarán. T4 genérica verificada; queda corregir H-01 y reauditar. Se preservan la lista anterior y la pasada 1.


## Cierre de etapa 05 — 2026-10-15

Pasada 2 coincide contra revisión 3: token Bearer aislado saneado, cabeceras completas y entorno protegidos, JSONL y callbacks verificados. Suite de auditoría: 94 pruebas, 93 aprobadas, una omitida; seis sondas independientes true; demo MCP completada. Delta 01 cerrada y evidencia fallida preservada. Gmail es opcional; no se contrató un proveedor ni se agregó una interfaz comercial. No hay commit nuevo.


## Ciclo activo 06 — 2026-10-15

El usuario aprueba implementar paquete versionado, aislamiento de aplicaciones, diagnóstico inicial y ejemplo independiente. Por qué ahora: verificar reutilización por otros proyectos. Claude, Gmail y Confías quedan fuera.


## Cierre de etapa 06 — 2026-10-15

Paquete 0.2.0 instalable, contexto explícito por aplicación, sesiones cifradas por namespace y diagnóstico inicial. Instalación real en proyecto temporal externo sin dependencias de desarrollo; app importando por nombre y ejecutando Runner/herramientas completada. Auditoría coincide: 98 pruebas aprobadas, una omitida; cuatro sondas independientes true. Tarball en dist, fuera de Git. No se ha publicado ni creado un commit nuevo. Claude, Gmail y Confías siguen fuera de esta entrega.
