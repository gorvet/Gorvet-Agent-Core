# Etapa 06 — reutilización del core

**Estado:** cerrada
**Spec:** [ESPECIFICACION.md](../ESPECIFICACION.md) §§1, 2, 6, 7, 12.

## Resultado observable

Un desarrollador instala una versión empaquetada del core en otra aplicación y la ejecuta con configuración, datos y sesiones propios, recibiendo diagnósticos claros antes de iniciar tareas.

## Dependencias

- **DEP-01 — etapas 01–05:** cerradas y auditadas.

## Entra

- Paquete npm local instalable y versionado, con lista explícita de archivos distribuibles y verificación de instalación fuera del checkout.
- Contexto explícito por appId con rutas separadas para archivos, registros, Skills y sesiones; reutilización de DPAPI existente, sin copiar credenciales entre apps.
- Diagnóstico estructurado de configuración sin red ni inferencia y errores accionables al iniciar.
- App mínima separada que importa la API pública; demo determinista con Runner y filesystem reales, sin consumir un LLM.
- Documentación y pruebas de aislamiento, persistencia, errores e instalación.

## No entra

- Claude, Gmail, Confías, interfaces de producto, publicación en npm, contratación de proveedores o inferencia remota obligatoria.
- Sandbox entre procesos del mismo usuario del sistema ni compartir automáticamente cuentas entre aplicaciones.
- Sustituir o retirar createCore y las APIs actuales.

## Aclaraciones

- **Baseline:** 2026-10-15. El usuario aprueba expresamente los cuatro añadidos propuestos y pide implementarlos, dejando Claude, Gmail y Confías para aplicaciones.
- Se conserva compatibilidad con createCore; el nuevo contexto ofrece valores separados por aplicación. Reutilizar el mismo appId y raíz significa reabrir deliberadamente la misma aplicación.
- Se usa un tarball local; no se publica el paquete ni se envían credenciales. Las sesiones cifradas conservan el límite Windows DPAPI existente.

## Criterios de aceptación

- **CA-01 — [condición de salida | invariante acumulado]:** npm pack de una versión explícita → instalación e importación en un proyecto temporal externo sin rutas al src del checkout; no contiene secretos, logs, workspaces ni pruebas; evidencia sistema.
- **CA-02 — [invariante acumulado | condición de salida]:** dos appId diferentes con la misma raíz base → configuración, archivos, registros, paquetes y sesiones distintos; reiniciar el mismo appId conserva su sesión; identificadores peligrosos y alias de directorio conocidos se rechazan; evidencia sistema.
- **CA-03 — [invariante acumulado | condición de salida]:** configuración incompleta o inválida → informe con código, campo y mensaje sin credenciales ni llamadas al modelo; no inicia una tarea ni crea archivos de trabajo por intentar ejecutar con esa configuración; evidencia conductual y sistema.
- **CA-04 — [condición de salida | invariante acumulado]:** app mínima con paquete instalado → tarea completa mediante Runner y herramientas reales, resultado y consumo disponibles; regresiones del core sin fallos; evidencia sistema.

## Riesgos y compatibilidad

- No mezclar namespaces, no incluir archivos privados en el tarball, compatibilidad de dependencias de producción y diferencias Windows/runtimes. El aislamiento por namespace no sustituye permisos del sistema operativo.

## Bloqueos

- Ninguno confirmado.

## Preguntas abiertas

- Ninguna para el alcance aprobado.

## Criterio para cerrar conciliación

Los cuatro añadidos y las exclusiones fueron aprobados explícitamente por el usuario; las decisiones operativas conservan el SDK y las APIs existentes.
