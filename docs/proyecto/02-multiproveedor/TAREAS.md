# Tareas — etapa 02 varios proveedores y OAuth

**Principal:** sí
**Origen:** CONCILIACION.md cerrada 2026-10-14
**Spec:** [ESPECIFICACION.md](../ESPECIFICACION.md) §§3–5, 7–10, 12.
**Estado:** auditada

## Listado

- [x] T1 — Incorporar registro de proveedores/modelos y selección explícita por agente o tarea, conservando configuración de 01 (CA-01, CA-09; spec §§3–5).
  Impacto: API pública, configuración y runtime.
  Verificar: sistema; ejecutar instancias/agentes con selecciones distintas y proveedores espía; oráculo: candidato exacto, sin fallback ni mezcla entre aplicaciones, desconocidos/desactivados sin transporte.
- [x] T2 — Declarar y comprobar capacidades y opciones antes de inferencia (CA-02, CA-05; spec §§5, 8).
  Impacto: contratos de adaptadores y catálogo.
  Verificar: conductual; fixtures de texto, herramientas, historial y opciones incompatibles para los cuatro adaptadores; oráculo: traducción correcta o rechazo anterior al transporte.
- [x] T3 — Implementar adaptadores Groq/Ollama preparados, con configuración externa y activación explícita (CA-03, CA-05; spec §8).
  Impacto: proveedores y configuración; sin cuentas ni servidores nuevos.
  Verificar: sistema; servidores locales de prueba/respuestas simuladas, autenticación opcional de Ollama y errores de cuota; oráculo: contrato común, cero contactos remotos por defecto y estado real pendiente visible.
- [x] T4 — Implementar registro e inicio de sesión OAuth oficial local de ChatGPT (CA-06; spec §9).
  Impacto: autenticación, callback loopback y lifecycle.
  Verificar: conductual; servidor de autorización/JWKS simulado y casos de state/nonce/firma/audience/issuer/expiración, código reutilizado y cambio de identidad; oráculo: rechazos sin guardar sesión inválida ni inferencia.
- [x] T5 — Proteger, persistir, renovar y desconectar la sesión en Windows (CA-06, CA-07; spec §§7, 9).
  Impacto: credenciales locales, almacenamiento y recuperación.
  Verificar: sistema; reinicio de proceso sobre almacenamiento real protegido, renovación concurrente y desconexión con autorización simulada; oráculo: host ID estable, secreto ausente de archivos planos/repositorio/logs y sesión inválida sin nuevas solicitudes.
- [x] T6 — Verificar permisos de uso del plan y descubrir modelos con la cuenta autorizada (CA-01, CA-06, CA-07; spec §§8–9).
  Impacto: cuenta activa y catálogo; sin administrador de múltiples cuentas.
  Verificar: conductual; simular cuentas Free/Plus con permisos concedidos/ausentes y catálogos distintos; oráculo: acceso por permisos efectivos, nunca por nombre del plan ni identidad sola; errores explican indisponibilidad sin forzar compra.
- [x] T7 — Adaptar Responses oficial de ChatGPT al SDK y consumir streaming internamente (CA-02, CA-08; spec §9).
  Impacto: proveedor, historial y herramientas.
  Verificar: conductual; servidor HTTP/SSE de prueba con turnos de herramientas, namespaces y eventos terminales; oráculo: OAuth al endpoint público, store false, stream true, completed para éxito y rechazo de campos/endpoints no admitidos.
- [x] T8 — Normalizar errores, eventos y consumo de todos los proveedores (CA-03, CA-08, CA-09; spec §7).
  Impacto: observabilidad, límites y redacción.
  Verificar: conductual; inyectar fallos de autenticación, cuota, timeout, stream cortado y respuesta incompleta con/sin métricas; oráculo: error explícito, uso reportado sin duplicación, desconocido null, sin secretos ni cambio de proveedor/pago.
- [x] T9 — Entregar CLI de login/estado/desconexión, selección de proveedor/modelo y guía actualizada (CA-01, CA-04, CA-05, CA-07; spec §§4, 8–9).
  Impacto: ejemplos/configuración/documentación, sin interfaz gráfica.
  Verificar: sistema; ejecutar ejemplos con proveedores simulados y revisar mensajes de cuenta/gestión de uso; oráculo: configuración aislada, preparados desactivados identificados y consentimiento necesario explicado sin exponer tokens.
- [x] T10 — Ejecutar validación real con Gemini Free y ChatGPT OAuth tras consentimiento del usuario (CA-04; spec §§7–9).
  Impacto: validación ambiental y evidencia saneada.
  Verificar: ambiental; en Windows ejecutar creación/lectura con cada proveedor operativo; oráculo: ambos completan herramientas y salida correcta, registro de modelo/uso disponible, cero destinos incorrectos y credenciales fuera de evidencia. Si ChatGPT no autoriza inferencia, registrar bloqueo; una simulación no satisface este criterio.
- [x] T11 — Verificar invariantes de 01 y preparar evidencia para auditoría separada (CA-05, CA-09; spec §§6–7).
  Impacto: regresión, documentación y trazabilidad.
  Verificar: sistema; suite completa, comprobación sintáctica, sondas de consumo y prueba de aislamiento; oráculo: sin regresiones y permisos de archivos conservados. Reutilizar el test privilegiado solo si sus hashes permanecen iguales; en otro caso repetirlo en entorno con permisos.

## Trazabilidad

| Criterio | Tareas | Verificación prevista |
|----------|--------|-----------------------|
| CA-01 | T1, T6, T9 | selección exacta y sin fallback |
| CA-02 | T2, T7 | contratos de request/response |
| CA-03 | T3, T8 | fallos y uso sin secretos |
| CA-04 | T9, T10 | ejecución real de Gemini/ChatGPT |
| CA-05 | T2, T3, T9, T11 | suite común y estado pendiente de preparados |
| CA-06 | T4, T5, T6 | OAuth negativo y permisos efectivos |
| CA-07 | T5, T6, T9 | persistencia, renovación y desconexión |
| CA-08 | T7, T8 | transporte/SSE y errores terminales |
| CA-09 | T1, T8, T11 | regresión e independencia |

## Verificación global

- [x] Tests y comprobaciones relevantes, con fallos inyectados proporcionales al riesgo.
- [x] Documentación/configuración actualizadas, sin secretos en artefactos ni Git.
- [x] Sin ampliaciones fuera del alcance conciliado.

### Notas de implementación (no auditadas)

- Implementación verificada el 2026-10-14: 55 tests, 54 aprobados, cero fallidos y una omisión privilegiada con evidencia reutilizable de 01. Véase [VERIFICACION.md](VERIFICACION.md) y EVIDENCIA/TESTS.txt.
- Gemini Free y ChatGPT OAuth completaron creación/lectura reales. Consentimiento humano recibido mediante el navegador; no se reutilizaron sesiones de Codex.
- API/configuración: src/providers/registry.js, src/runtime/core.js y src/config/config.js. Adaptadores: src/providers/. OAuth/DPAPI: src/auth/. CLI: examples/.
- Auditoría pasada 2: coincide; etapa cerrada tras delta 01.
- Groq/Ollama preparados no equivalen a validados contra sus servicios reales. Activación posterior explícita.
- No se añade un orquestador en esta etapa; se expone el contrato que utilizará en 03.

## Fuera de este listado

Rotación automática, fallback silencioso, subagentes, varias cuentas activas, facturación nueva, despliegues, distribución comercial, interfaz, audio, imágenes, Skills y MCP completos. No duplicar OAuth en 04.
