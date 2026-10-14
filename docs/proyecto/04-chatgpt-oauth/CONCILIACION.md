# Etapa 04 — ChatGPT mediante OAuth oficial

**Estado:** borrador-corte
**Spec:** [ESPECIFICACION.md](../ESPECIFICACION.md) §§7–10.

**Nota de corte — 2026-10-14:** este borrador se conserva como referencia histórica. El usuario adelantó OAuth a la etapa 02 para uso personal local; el alcance vigente y sus criterios están en [02-multiproveedor/CONCILIACION.md](../02-multiproveedor/CONCILIACION.md). No se implementa ni contabiliza una segunda integración en 04.

## Resultado observable

Una aplicación local elegible inicia sesión mediante OAuth oficial y ejecuta tareas con el plan autorizado de ChatGPT a través del mismo contrato de modelos.

## Dependencias

- **DEP-01 — etapas 02 y 03:** requieren estado `cerrada` antes de implementar; actualmente borradores, sin excepción propuesta.
- **DEP-02 — elegibilidad y excepción de inferencia:** confirmar modalidad de distribución y permiso para Responses API mediante OAuth; sin esto no se cierra el alcance operativo.

## Entra

- Flujo oficial con PKCE, state, nonce y registro aplicable al tipo de aplicación.
- Permiso de uso del plan comprobado por separado del inicio de sesión.
- Almacenamiento protegido externo al repositorio, renovación y desconexión.
- Adaptador que descubre modelos de la cuenta y aplica las restricciones de Responses.
- Streaming interno con verificación del evento terminal; herramientas locales compatibles.
- Pruebas de autorización, errores, límites y ejecución real con consentimiento humano.

## No entra

- API key de OpenAI para inferencia; endpoints privados de ChatGPT; extracción de sesiones o credenciales de Codex.
- Interfaz gráfica, publicación comercial, herramientas hospedadas incompatibles, Skills y MCP completos.

## Aclaraciones

- **Baseline:** propuesta del 2026-10-14, sin cierre.
- 2026-10-14 — **Decisión del usuario:** usar ChatGPT con OAuth oficial siempre que la aplicación cumpla los requisitos.
  - Motivo: disponer de otro proveedor autorizado.
  - Consecuencias: verificar elegibilidad y reconocer que el consumo descuenta de la cuota del plan.
- La excepción a la prohibición original de API de OpenAI está propuesta, todavía no aprobada explícitamente.

## Criterios de aceptación

- **CA-01 — invariante acumulado:** callback con estado/nonce inválido, código reutilizado o permisos insuficientes → rechazo; no se habilita inferencia solo por identidad; evidencia `conductual`.
- **CA-02 — invariante acumulado:** guardar, renovar y desconectar credenciales → almacenamiento protegido fuera del repositorio y sin secretos en logs; la desconexión local impide nuevas solicitudes y se documenta cómo retirar autorización remota según soporte oficial; evidencia `sistema`.
- **CA-03 — invariante acumulado:** petición de inferencia → endpoint oficial, `store: false`, `stream: true`, parámetros/herramientas admitidos e historial explícito; opciones incompatibles se rechazan; evidencia `conductual`.
- **CA-04 — invariante acumulado:** stream incompleto, error final o límite de uso → fallo visible y sin declarar éxito por texto parcial; no cambia automáticamente a una opción pagada; evidencia `conductual`.
- **CA-05 — condición de salida:** aplicación y cuenta elegibles con consentimiento concedido → inicio de sesión oficial, inferencia y una herramienta local completados; evidencia `ambiental` en Windows, una sesión completa con modelo, resultado y log saneado, sin capturar tokens. La falta de elegibilidad se registra como no verificado/bloqueo, no como implementación completa.
- **CA-06 — invariante acumulado:** documentación y ejecución → informa uso del plan y enlace de gestión, sin prometer cuota adicional o acceso a conversaciones previas; evidencia `sistema`.

## Riesgos y compatibilidad

- Elegibilidad y restricciones del flujo en preview; compatibilidad con el contrato del Agents SDK pendiente de prueba.
- Protección de tokens, renovación concurrente y discrepancias entre modelos disponibles por cuenta.
- Requisitos de consentimiento, marca y gestión de uso adaptados a CLI sin crear interfaz gráfica.

## Bloqueos

- Ninguno confirmado; modalidad de distribución y cuenta de prueba aún no verificadas.

## Preguntas abiertas

- ¿Gorvet se distribuirá como proyecto abierto, uso personal local o producto privado/comercial? La elegibilidad depende de esta elección.
- ¿Se aprueba la excepción «permitir Responses API únicamente mediante OAuth oficial para uso autorizado del plan»? Propuesta: sí.
- ¿Se mantiene esta integración después de la primera entrega funcional? Propuesta: sí, etapa independiente.
- ¿Qué mecanismo protegido de almacenamiento se usará en Windows y qué cuenta elegible validará el flujo? Se resuelve antes de implementar autenticación; no compartir credenciales en el chat.

## Criterio para cerrar conciliación

Confirmar elegibilidad, excepción, almacenamiento, consentimiento y límites; dependencias cerradas o excepción explícita aprobada.
