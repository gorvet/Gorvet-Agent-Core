# Etapa 05 — herramientas MCP

**Estado:** cerrada
**Spec:** [ESPECIFICACION.md](../ESPECIFICACION.md) §§1, 2, 10, 12.

El usuario pide continuar el itinerario tras Skills. La etapa 04 queda cerrada tras la auditoría pasada 2; se abre la definición de 05. El usuario autorizó continuar la integración y probar correo de consulta.

## Resultado observable

Una aplicación conecta herramientas MCP autorizadas y las asigna a sus agentes mediante el mismo núcleo.

## Dependencias

- **DEP-01 — etapa 03:** cerrada, infraestructura de agentes y ejecución auditada.
- **DEP-02 — etapa 04:** orden del itinerario satisfecho; cerrada tras auditoría pasada 2, con colaboración entre Skills asignadas y aislamiento de las no asignadas.
- El orden de desarrollo aprobado sitúa esta etapa después de 04 Skills; no se presupone que MCP necesite técnicamente un Skill para funcionar.

## Entra

- conexión a servidores MCP configurados explícitamente, descubrimiento y selección de herramientas por aplicación/agente.
- procesos locales (stdio) y servidores remotos HTTP mediante las APIs públicas del SDK instalado, sin reimplementar el protocolo. Configuración explícita de cada aplicación y credenciales externas al código.
- gestión de conexión, errores, cancelación, registro saneado y permisos coherentes con el core.
- servidor MCP local de referencia ejecutado realmente, con transportes locales/HTTP y Runner real; sin obligar a usar un servicio de pago ni credenciales externas.

## No entra

- Activar servidores, herramientas o credenciales por instrucciones del modelo.
- Transportes, autenticaciones, servidores externos e interfaz no acordados.

## Aclaraciones

- **Baseline:** revisión 3 cerrada 2026-10-15 por aclaración explícita del usuario; conserva CA-01–CA-03 y exige validación MCP genérica, sin un proveedor de correo obligatorio.
- El usuario aprueba MCP como etapa 05, después de Skills.
- 2026-10-14 — El usuario pide retomar el itinerario. Se audita 04, se corrige el delta 01 contra el mismo baseline y la pasada 2 coincide. Se abre 05; los modelos pequeños y ejecutores mecánicos discutidos no se incorporan silenciosamente a esta etapa.
- 2026-10-14 — Inspección del SDK instalado @openai/agents-core 0.20.0: expone MCPServerStdio, MCPServerStreamableHttp, MCPServerSSE y mcpServers en Agent. La existencia de una API no aprueba su alcance ni implica haber implementado o probado MCP en Gorvet.

## Criterios de aceptación

- **CA-01 — [condición de salida | invariante acumulado]:** servidor y herramienta autorizados → un agente ejecuta una tarea mediante MCP y devuelve su resultado; falla de forma explícita si el servidor no está disponible; evidencia sistema.
- **CA-02 — [invariante acumulado | condición de salida]:** herramienta no asignada o servidor no autorizado → no se ejecuta ni se concede acceso por instrucciones; evidencia conductual.
- **CA-03 — [invariante acumulado | condición de salida]:** cancelación, desconexión o error remoto → recursos y resultado final coherentes, sin secretos en registros; evidencia sistema.

## Riesgos y compatibilidad

- Procesos y destinos externos, permisos, autenticación y ciclo de vida; transportes stdio y Streamable HTTP mediante el SDK público instalado. MCP no es un sandbox.

## Bloqueos

- B-01 histórico: el conector del chat ya está recuperado y la sesión del laboratorio se autorizó. Gmail API deshabilitada afecta solo al laboratorio propio; no es un requisito del consumidor.
- Bloqueo de implementación vigente: H-01, saneamiento del token Bearer aislado; delta 01 pendiente. Gmail no bloquea esta etapa.

## Preguntas abiertas

- Ninguna sobre implementación. Resources/prompts MCP, SSE y envíos quedan fuera de esta etapa.

## Criterio para cerrar conciliación

Aprobado por «ok adelante» y «continúa». El 2026-10-15 el usuario propone Gmail como alternativa a Gorvet Mail. Se usan stdio y Streamable HTTP, lista permitida por aplicación y asignación por agente/tarea. Las credenciales son externas al código; el conector del chat no autentica automáticamente la aplicación. No se importan los MCP de Codex. La consulta no necesita SMTP y no envía ni modifica correo. El bloqueo ambiental se registra sin simular una lectura real.


## Revisión 2 — corrección aprobada 2026-10-15

El usuario pide corregir el desvío: no construir ni configurar un servidor de correo propio como paso de uso del producto. El desarrollador prepara la integración existente y su configuración; el usuario conecta y autoriza su cuenta. Los ejemplos de Gmail propio se conservan solo como laboratorio del desarrollador, separado de la ruta normal.

Entra en esta corrección: separar API técnica y laboratorio de las instrucciones del consumidor, retirar el JSON OAuth como requisito de uso y reflejar el estado pendiente de conexión al servicio existente. T4 se verifica con ese servicio desde el core; no se considera satisfecha por el conector del chat ni por una prueba simulada. No se amplía aquí el alcance para construir una interfaz completa o alojar un nuevo servicio. Los CA-01–CA-03 se conservan.


## Alcance básico aprobado — 2026-10-15

El usuario prioriza un core reutilizable para sus aplicaciones y para otros desarrolladores. Cada desarrollador conserva su configuración y sus credenciales externas al repositorio. No se contratan intermediarios ni se construye ahora una experiencia comercial de Gmail para usuarios finales. Distribución pública, verificación OAuth de producto y pantallas comerciales quedan aplazadas.

El siguiente trabajo es verificar y auditar la base MCP del core. La conexión Gmail permanece como prueba de integración de desarrollo pendiente, no como justificación para añadir una plataforma externa o una aplicación distribuida. No se declaran satisfechas comprobaciones externas que aún no se han ejecutado. Cualquier cambio en el criterio de cierre debe documentarse antes de auditar; los resultados históricos se conservan.


## Revisión 3 — Gmail opcional, 2026-10-15

Decisión explícita del usuario: Gmail no se incorpora ahora como requisito del core porque no todas las apps usarán correo. El core permanece genérico; los proveedores concretos se configuran por aplicación. La prueba y el laboratorio Gmail quedan opcionales y pendientes, fuera del cierre de 05. T4 requiere documentación, regresión y demostración MCP genéricas con servidor real, sin prometer acceso a Google. Se conservan CA-01–CA-03, la auditoría fallida y H-01; este cambio de producto no elimina el fallo de implementación.
