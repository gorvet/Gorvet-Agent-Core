# Etapa 01 — agente y herramientas controladas

**Estado:** cerrada
**Spec:** [ESPECIFICACION.md](../ESPECIFICACION.md) §§1–4, 6–8.

## Resultado observable

Una aplicación CLI consume el núcleo para ejecutar un agente Gemini que crea y lee un archivo de texto dentro de una raíz autorizada y devuelve el resultado con registros.

## Dependencias

- Ninguna etapa previa. La validación real requiere acceso a Gemini y un modelo compatible; todavía no se ha comprobado la disponibilidad de credenciales.

## Entra

- Paquete ESM, contratos públicos mínimos y configuración validada.
- Adaptador Gemini de texto y herramientas mediante el Agents SDK.
- Herramientas de creación y lectura con restricciones de rutas y tamaño.
- Límites de ejecución, eventos, JSONL, redacción de secretos y tokens disponibles.
- Tests automatizados, ejemplo CLI y documentación de compatibilidad.

## No entra

- Selección automática, subagentes, otros adaptadores, OAuth, streaming público, interfaz, Skills y MCP.

## Aclaraciones

- **Baseline:** decisiones conciliadas el 2026-10-14.
- 2026-10-14 — **Decisión del usuario:** ningún proveedor tiene una prioridad fija.
  - Motivo: elegir modelos según la tarea.
  - Consecuencias: Gemini es el primer adaptador a verificar, no el proveedor preferido del núcleo.
- 2026-10-14 — Corrección: «ok comencemos» autoriza comenzar el trabajo, pero no se interpreta como respuesta a todas las propuestas. Se reabre conciliación a raíz de la pregunta del usuario. Lenguaje, primer adaptador, límites de archivos y validación ambiental siguen pendientes. No hay credencial Gemini en el entorno.

## Criterios de aceptación

- **CA-01 — [invariante acumulado | condición de salida]:** una aplicación importa el paquete y crea dos instancias con configuración distinta → cada una conserva su configuración; no requiere interfaz ni estado global de proveedor; evidencia `sistema`.
- **CA-02 — [invariante acumulado | condición de salida]:** respuesta Gemini con llamadas a herramientas y resultados posteriores → el ciclo conserva argumentos, identificadores y firmas requeridas; opciones no admitidas fallan explícitamente; evidencia `conductual` mediante fixtures de respuestas y pruebas de contrato.
- **CA-03 — [invariante acumulado | condición de salida]:** rutas normales, escapes, junctions y enlaces simbólicos en Windows → solo se crean/leen archivos dentro de la raíz; tamaño excesivo y sobrescritura no autorizada se rechazan; evidencia `ambiental` en el host Windows actual, una ejecución de la matriz de rutas con cero escapes y reporte de pruebas. No cubre modificaciones hostiles de rutas por procesos externos simultáneos.
- **CA-04 — [invariante acumulado | condición de salida]:** éxito, error de herramienta, error del proveedor y límite de turnos → eventos relacionados y uso disponible sin claves ni tokens OAuth; campos desconocidos siguen desconocidos; evidencia `conductual`.
- **CA-05 — [condición de salida | invariante acumulado]:** Node.js 22+ y credencial Gemini externa al código → ejemplo crea texto, lo lee y devuelve el contenido esperado mediante llamadas reales a herramientas; una ejecución completa con log saneado, modelo y versión registrados; evidencia `ambiental` en Windows. Sin credencial o cuota se declara no verificado.

## Riesgos y compatibilidad

- Traducción de esquemas, historial y firmas de pensamiento de Gemini.
- Diferencias de rutas y enlaces en Windows; no confundir permisos de herramientas con aislamiento de procesos.
- Trazas predeterminadas del SDK y filtración de contenido sensible.

## Bloqueos

- Ninguno confirmado; la disponibilidad de acceso real se verificará antes de ejecutar la integración.

## Preguntas abiertas

- Ninguna. Falta configurar el acceso real, sin alterar el alcance.

## Criterio para cerrar conciliación

Respuesta explícita del usuario sobre las propuestas y ajustes necesarios. Solo después se activa la lista principal y se implementa el core.

## Cierre de conciliación — 2026-10-14

El usuario confirma JavaScript y Gemini, recibe la explicación de la carpeta de pruebas y responde «ohh oko» a las restricciones y validación real. Se acuerdan ES modules con JSDoc, raíz configurable, 64 KiB, creación sin sobrescritura y prueba real necesaria para cerrar la etapa. La credencial se configura externamente; su ausencia no autoriza sustituir la validación real por una simulación.
