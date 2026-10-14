# Etapa 02 — varios proveedores y ChatGPT OAuth

**Estado:** cerrada
**Spec:** [ESPECIFICACION.md](../ESPECIFICACION.md) §§3–5, 7–10, 12.

## Resultado observable

Una aplicación personal local elige proveedor y modelo por agente o tarea, ejecuta texto y herramientas con Gemini o ChatGPT OAuth oficial y dispone de adaptadores Groq/Ollama preparados pero desactivados.

## Dependencias

- **DEP-01 — etapa 01:** cerrada; auditoría pasada 2 con veredicto coincide, commit inicial a390fed.
- La prueba ChatGPT requiere consentimiento oficial del usuario en el navegador. Cuentas Free/Plus y uso personal local confirmados; los permisos concretos se verificarán durante el flujo real.

## Entra

- Registro de proveedores/modelos habilitados y capacidades; selección explícita por agente o tarea sin jerarquía fija de marcas.
- Compatibilidad con configuración y herramientas de 01; agentes, datos y configuración independientes entre aplicaciones.
- Gemini Free operativo; descubrir modelos sin equiparar catálogo a cuota garantizada.
- ChatGPT OAuth oficial para uso local: PKCE, state, nonce, navegador del sistema, callback loopback, validación de identidad y permisos.
- Una cuenta activa a la vez, inicialmente Plus. Aceptar Free hasta donde permitan sus permisos oficiales; no rechazar solo por el nombre del plan ni prometer inferencia por identidad.
- Sesión protegida en el PC fuera del repositorio, persistencia, renovación y desconexión; host ID estable.
- Adaptador ChatGPT para Responses público con streaming interno, store desactivado, historial explícito y herramientas locales admitidas.
- Groq/Ollama implementados con simulaciones, desactivados por defecto y sin contacto remoto hasta configuración explícita; validación real pendiente.
- Errores, cancelación, uso reportado y eventos saneados por proveedor/modelo.
- Ejemplos CLI, pruebas comunes y validación real de Gemini/ChatGPT.

## No entra

- Orquestador, rotación automática, fallback silencioso y subagentes: etapa 03.
- API key de OpenAI para inferencia, endpoints privados de ChatGPT o reutilización de sesiones/credenciales de Codex.
- Activar facturación, comprar créditos o cambiar automáticamente a modalidades de pago.
- Obtener claves Groq/Ollama por el usuario, desplegar servidores o exigir pruebas reales de esos dos adaptadores para cerrar 02.
- Varias cuentas activas simultáneas, distribución comercial, interfaz gráfica, audio, imágenes, Skills y MCP completos.

## Aclaraciones

- **Baseline:** conciliación cerrada 2026-10-14 después de preguntas y respuestas explícitas.
- El usuario dispone de Gemini gratuito y pide ChatGPT auth; solicita dejar Groq/Ollama preparados. Aprueba adaptadores desactivados con simulaciones; su activación y validación real se difieren.
- Respuesta del usuario: «1 si, 2 free y plus, 3 personal en mi pc».
- Aprueba navegador, sesión protegida, desconexión y pruebas reales Gemini/ChatGPT; pide cuentas Free hasta donde sea posible. Identidad y permiso de uso del plan se comprobarán por separado.
- Después de preguntar por el orquestador, confirma «ok» a la separación: 02 ejecuta la selección indicada; 03 incorporará las decisiones del orquestador dentro de límites.
- OAuth se adelanta desde el borrador de 04 a 02; 04 se conserva como referencia histórica, sin duplicar implementación.
- Excepción acordada a la restricción original: se permite Responses API de OpenAI exclusivamente mediante OAuth oficial con permiso de uso del plan, manteniendo excluida la inferencia con API key.
- Ningún proveedor adquiere prioridad fija. La cuenta Plus se usa para la primera validación, sin exigir suscripción por código.
- No se garantiza disponibilidad ilimitada ni una cuota adicional al plan de ChatGPT.

## Criterios de aceptación

- **CA-01 — [invariante acumulado | condición de salida]:** configuración y selección de proveedor/modelo por agente/tarea → candidato exacto; desconocido o desactivado falla antes de inferencia, sin fallback; instancias independientes; evidencia sistema.
- **CA-02 — [invariante acumulado | condición de salida]:** capacidad u opción incompatible → error anterior al transporte; texto, herramientas e historial respetan cada contrato sin asumir compatibilidad total; evidencia conductual.
- **CA-03 — [invariante acumulado | condición de salida]:** autenticación, cuota, timeout o respuesta incompleta → error explícito, eventos relacionados y uso disponible sin duplicación, secretos ni cuotas inventadas; sin cambio automático de proveedor/modalidad pagada; evidencia conductual.
- **CA-04 — [condición de salida | invariante acumulado]:** Windows, Gemini Free configurado y ChatGPT autorizado → ambos completan creación/lectura real con salida verificable; proveedor/modelo, resultado y uso disponible en artefactos saneados, cero envíos al destino equivocado; evidencia ambiental: una ejecución completa por proveedor en el host actual. Sin permiso/cuota no se aprueba por simulación.
- **CA-05 — [invariante acumulado | condición de salida]:** suite común sobre cuatro adaptadores → contratos coherentes de selección, herramientas, resultados y errores; Groq/Ollama desactivados sin configuración y marcados como pendientes de validación real; evidencia sistema.
- **CA-06 — [invariante acumulado | condición de salida]:** OAuth con state/nonce incorrectos, código reutilizado, cambio de identidad o permisos insuficientes → rechazo sin inferencia; loopback, PKCE y firma/issuer/audience/expiración del ID token verificados; Free sin permiso informa indisponibilidad sin forzar suscripción; evidencia conductual.
- **CA-07 — [invariante acumulado | condición de salida]:** login, reinicio de proceso, renovación y desconexión → almacenamiento protegido fuera del repositorio, host ID estable, una cuenta activa y renovación sin mezclar identidades; desconexión local impide solicitudes y documenta retirada remota según soporte oficial; evidencia sistema mediante almacenamiento/procesos reales y autorización simulada para negativos.
- **CA-08 — [invariante acumulado | condición de salida]:** petición ChatGPT → Responses público con OAuth, store false, stream true, historial y herramientas admitidos; solo éxito tras completed; stream interrumpido/incompleto/fallido conserva uso reportado y falla; sin API key de OpenAI ni endpoints privados; evidencia conductual.
- **CA-09 — [invariante acumulado | condición de salida]:** suite y ejemplos de 01 tras ampliar → conserva seguridad de archivos, aislamiento, límites, redacción y uso; sin interfaz ni herramientas concedidas por instrucciones; evidencia sistema, con evidencia privilegiada reutilizable solo si código/test de seguridad no cambiaron.

## Riesgos y compatibilidad

- Elegibilidad y contrato de OAuth; Free no implica inferencia garantizada.
- Validar namespaces/herramientas y restricciones de Responses con el Agents SDK; streaming interno no hace compatibles opciones rechazadas.
- Protección de tokens, persistencia y renovación en Windows; no guardar tokens OAuth en .env, logs o fixtures.
- Simulaciones Groq/Ollama no acreditan servidor, versión, modelo o cuota reales.
- La sesión no da acceso a conversaciones de ChatGPT ni crea comunicación o memoria compartida entre aplicaciones.

## Bloqueos

- Ninguno confirmado de alcance. Consentimiento humano requerido en la validación de ChatGPT; si no se concede, registrar evidencia faltante sin cerrar la etapa.

## Preguntas abiertas

- Ninguna. El modelo ChatGPT se descubrirá en la cuenta autorizada y se elegirá entre candidatos compatibles.
- Activación y validación real de Groq/Ollama diferidas a una futura etapa de activación de proveedores, que se conciliará cuando el usuario la solicite.

## Criterio para cerrar conciliación

Cumplido el 2026-10-14: alcance, uso personal local, adaptadores preparados, validación y separación del orquestador confirmados. La implementación y el cierre de etapa requieren cumplir estos criterios y una auditoría posterior.
