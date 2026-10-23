# Tareas — etapa 05 MCP

**Principal:** sí
**Origen:** CONCILIACION.md cerrada 2026-10-15; revisión 2 aprobada por corrección explícita del usuario
**Spec:** ESPECIFICACION.md §§1, 2, 10, 12
**Estado:** en curso

## Listado

- [x] T1 — Conectar y descubrir herramientas mediante SDK público, stdio y HTTP (CA-01).
  Impacto: src/mcp, configuración y ciclo de vida.
  Verificar: sistema; servidor real por ambos transportes y destino inexistente.
- [x] T2 — Asignar herramientas por aplicación/agente/tarea (CA-01, CA-02).
  Impacto: runtime, nombres y permisos.
  Verificar: sistema; Runner real, dos servidores, herramienta no asignada y tarea restringida.
- [x] T3 — Cancelar, desconectar y propagar errores sin secretos (CA-03).
  Impacto: procesos, señales, registros y cierre.
  Verificar: sistema; fallo remoto inyectado, petición lenta cancelada, cierre y redacción.
- [ ] T4 — Documentar API y ejemplo; regresión y consulta externa mediante un servicio MCP de correo existente (CA-01, CA-02, CA-03).
  Impacto: examples, docs y evidencia.
  Verificar: sistema y ambiental; suite, check y ejemplo; registrar el resultado real desde el core y cualquier bloqueo sin declarar éxito; no exigir al consumidor un servidor, un proyecto Cloud ni un JSON OAuth.

## Trazabilidad

| Criterio | Tareas | Verificación prevista |
|---|---|---|
| CA-01 | T1, T2, T4 | Transportes reales y Runner |
| CA-02 | T2, T4 | Denegaciones y configuración |
| CA-03 | T3, T4 | Fallos, cancelación y logs |

## Verificación global

- [x] Tests y lints relevantes.
- [x] Documentación/configuración actualizadas.
- [x] Sin cambios fuera del alcance aprobado.

## Fuera de este listado

Envíos de correo, recursos/prompts MCP, interfaz y autenticación implícita mediante Codex.

## Notas de implementación (no auditadas)

T1–T3 verificadas con servidores reales stdio/HTTP, Runner y fallos inyectados. T4 tiene documentación, ejemplo MCP funcional, servidor Gmail de consulta e inicio OAuth implementados; falta la consulta real autorizada de correo. No se cierra la etapa ni se declara auditada.

B-01: Gmail del chat requiere reautenticación (get_profile: UNAUTHORIZED/UNAUTHENTICATED); el ejemplo local también requiere su propia sesión y un cliente OAuth de escritorio de Google. No se han copiado credenciales de Codex ni leído mensajes. La prueba local termina failed, calls: 0, conservada en GMAIL-DEMO.json. El usuario puede reconectar el conector del chat; para probar este core debe ejecutar gmail:login con su JSON externo y después gmail:demo.


## Actualización de conexión — 2026-10-15

Tras la reautenticación del usuario, el conector Gmail del chat completó get_profile, search_email_ids con in:inbox y máximo 3, y batch_read_email de uno de los identificadores obtenidos. Las tres operaciones devolvieron isError: false. No se enviaron ni modificaron mensajes. Se registra solo el resultado, sin copiar identificadores, perfil ni contenido del correo al repositorio.

Se resuelve el bloqueo del conector del chat. Esto no valida el servidor local de examples/gmail: la autorización OAuth propia de la aplicación y la prueba gmail:demo siguen pendientes. T4 y la auditoría de cierre permanecen pendientes por esa frontera.


## Autorización local recibida — 2026-10-15

El usuario restauró el JSON OAuth externo, añadió su cuenta como tester y completó el consentimiento. Sesión local guardada con DPAPI. El primer intento venció a los dos minutos; se amplió el plazo a diez minutos. Corregida la cabecera UTF-8 del callback para evitar texto mal codificado. Las tres pruebas focalizadas de Gmail aprobaron tras ampliar el plazo.

La prueba posterior del core falla antes de completar herramientas. Diagnóstico directo con OAuth oficial, sin imprimir credenciales ni datos del perfil: HTTP 403 PERMISSION_DENIED, accessNotConfigured, SERVICE_DISABLED para gmail.googleapis.com. Falta habilitar Gmail API en el mismo proyecto Google Cloud. No se ha demostrado todavía una consulta Gmail exitosa desde el core; T4 permanece pendiente.


## Estado vigente — revisión 2, 2026-10-15

T1–T3 permanecen verificadas. T4 sigue pendiente: la ruta normal debe consumir una integración MCP existente preparada por el desarrollador, con consentimiento de cuenta del usuario. El bloqueo de Google Cloud del laboratorio propio se retira de la ruta del producto. Las notas anteriores son historial de la exploración y no instrucciones vigentes para consumidores.

Corrección de documentación y comandos: docs/MCP.md explica el contrato de uso; docs/MCP-LAB-GMAIL.md reúne la prueba opcional del desarrollador; los comandos pasan a dev:gmail:login y dev:gmail:demo. No se ha implementado una UI de conexión ni verificado aún un proveedor MCP de correo para el core. Pendiente de auditoría.


## Alcance básico aprobado — 2026-10-15

El usuario prioriza un core reutilizable para sus aplicaciones y para otros desarrolladores. Cada desarrollador conserva su configuración y sus credenciales externas al repositorio. No se contratan intermediarios ni se construye ahora una experiencia comercial de Gmail para usuarios finales. Distribución pública, verificación OAuth de producto y pantallas comerciales quedan aplazadas.

El siguiente trabajo es verificar y auditar la base MCP del core. La conexión Gmail permanece como prueba de integración de desarrollo pendiente, no como justificación para añadir una plataforma externa o una aplicación distribuida. No se declaran satisfechas comprobaciones externas que aún no se han ejecutado. Cualquier cambio en el criterio de cierre debe documentarse antes de auditar; los resultados históricos se conservan.
