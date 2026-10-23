# Especificación de Gorvet Agent Core

**Fecha:** 2026-10-14
**Estado:** etapas 01–03 cerradas tras auditoría. Selección explícita corregida y demostración ambiental completada; pasada 2 de 03 coincide. Etapa 04 Skills/complementos cerrada tras auditoría pasada 2. MCP en conciliación en 05.

## 1. Propósito

Crear un paquete reutilizable para aplicaciones de agentes de IA. El núcleo recibe instrucciones en lenguaje natural, herramientas autorizadas y configuración; ejecuta tareas, delega trabajo y devuelve resultados observables. Debe funcionar sin interfaz gráfica y poder integrarse posteriormente en Electron.

## 2. Decisiones expresadas por el usuario

- Usar OpenAI Agents SDK como motor de orquestación.
- Node.js 22 o superior; preferencia inicial por JavaScript moderno, con apertura a TypeScript.
- Independencia del núcleo respecto de las aplicaciones consumidoras.
- Proveedores al mismo nivel: selección y rotación según necesidad y complejidad, sin principal o alternativo fijo.
- Considerar Gemini, Ollama remoto, ChatGPT mediante OAuth oficial y posiblemente Groq.
- Mantener las credenciales fuera del código fuente.
- Priorizar seguridad, modularidad y mantenimiento; evitar dependencias y funciones innecesarias.
- Primera fase con herramientas de archivos, dos subagentes, paralelismo, registros, pruebas y ejemplo ejecutable.
- No desarrollar todavía interfaz gráfica ni sistemas completos de Skills o MCP.
- Presentar y aprobar la definición antes de programar.

El alcance aprobado se rige por cada CONCILIACION.md cerrada. Las propuestas generales no sustituyen las preguntas de conciliación por etapa.

## 3. Arquitectura propuesta

Un único paquete al comienzo, con módulos internos pequeños; sin monorepo, base de datos ni servidor HTTP general.

| Módulo previsto | Responsabilidad | Límite |
|---|---|---|
| `src/index.js` | API pública del paquete | No expone detalles de credenciales |
| `src/runtime/` | Crear agentes, ejecutar tareas, delegar y aplicar límites | Usa el ciclo del Agents SDK |
| `src/providers/` | Registro de modelos y adaptadores por proveedor | Declara capacidades y rechaza opciones incompatibles |
| `src/routing/` | Selección mediante reglas configurables | No decide permisos de herramientas |
| `src/tools/` | Registro y ejecución de herramientas autorizadas | Acceso denegado salvo asignación explícita |
| `src/observability/` | Eventos y salida JSONL | Redacta secretos; limita el contenido registrado |
| `src/config/` | Validación y resolución de configuración | No incorpora claves al repositorio |
| `src/auth/` | OAuth oficial y almacenamiento protegido, cuando se implemente | Separado del motor de agentes |
| `examples/` | Aplicación CLI mínima consumidora | No forma parte del núcleo |
| `test/` | Pruebas automatizadas y de integración | Dobles de modelo más pruebas reales identificadas |

Propuesta de lenguaje: JavaScript ES modules con JSDoc y comprobación estática de tipos en desarrollo cuando aporte valor. TypeScript puede incorporarse posteriormente sin cambiar el comportamiento público. Los tipos no sustituyen la validación de configuración ni de entradas externas.

Dependencias candidatas: `@openai/agents`, `zod` para los esquemas y `@google/genai` para Gemini. Para otros proveedores se elegirá entre un adaptador compatible y su API nativa después de verificar capacidades. No se añadirá otro framework de orquestación. Pruebas con `node:test`; carga de configuración mediante funciones nativas de Node.js cuando sea suficiente.

## 4. Contratos y funcionamiento

API conceptual, cuyos nombres se conciliarán antes de implementarse:

- `createCore(config)`: instancia aislada con proveedores, herramientas, política y destino de eventos.
- `createAgent({ name, instructions, tools, modelPolicy })`: crea un agente con herramientas de una lista autorizada.
- `runTask(agent, { input, complexity, requirements, model })`: ejecuta una tarea y devuelve estado, resultado, acciones y uso disponible.
- `close()`: libera recursos y completa la escritura de registros.

Flujo de una tarea:

1. Validar instrucciones, configuración, herramientas y límites.
2. Resolver un modelo explícito o aplicar reglas de selección.
3. Verificar capacidades requeridas antes de enviar datos al proveedor.
4. Ejecutar el agente mediante el Agents SDK.
5. Validar y ejecutar sus llamadas a herramientas dentro de permisos y límites.
6. Si se delega, crear ejecuciones hijas con contexto mínimo y permisos explícitos.
7. Reunir resultados y registrar el estado final, incluidos fallos parciales.

Si falla un subagente, continúan las subtareas independientes y se detienen las que dependan del resultado fallido. Se devuelven resultados parciales con errores y consumo individual; no se presenta éxito completo ni se repiten efectos inciertos. La cancelación global detiene todas las ramas.

La delegación no es obligatoria: resolver con un solo agente cuando baste. El orquestador evalúa y registra si conviene trabajo individual, subtareas independientes en paralelo o subtareas encadenadas por sus dependencias. La demostración con dos subagentes no impone esa estructura a todas las aplicaciones o tareas.

Separar interpretación y ejecución mecánica: usar IA para interpretar contenido o decidir su estructura cuando sea necesario; usar código y herramientas deterministas para aplicar reglas conocidas y generar artefactos. Una aplicación puede resolver un trabajo mecánico sin invocar al modelo. Por ejemplo, en una futura aplicación documental, la IA podría identificar títulos y apartados ambiguos, mientras el código aplica la plantilla, genera el DOCX y comprueba las reglas de formato. Si la estructura ya está definida, esa aplicación podría omitir la IA. Este ejemplo no incorpora generación de Word al alcance actual del núcleo.

Las instrucciones describen el comportamiento; no conceden acceso a herramientas, credenciales o archivos por sí mismas. La creación de agentes no implica generar ni ejecutar código arbitrario.

## 5. Selección y rotación de modelos

Cada modelo se identifica por proveedor y nombre. El catálogo declara herramientas, contexto, modalidades, opciones admitidas y estado de verificación. Los perfiles de complejidad son configurables y no representan una clasificación universal de calidad.

Cada agente podrá tener modelos permitidos según el rigor de la tarea. Se admiten ambos modos: selección explícita del usuario/aplicación o evaluación del rigor y elección por el orquestador. La selección explícita prevalece dentro de permisos, capacidades y límites; en su ausencia el orquestador elige entre candidatos autorizados. No se fija un único modelo para todas las tareas.

Cada aplicación consumidora define sus proveedores, modelos elegibles, destinos de datos, permisos y límites; el núcleo valida esa configuración y el orquestador decide dentro de ella. Las políticas no se comparten automáticamente entre aplicaciones. Para la prueba de 03 se autorizan Gemini Free y ChatGPT OAuth, manteniendo Groq/Ollama desactivados; el perfil de calibración acordado no impone esos destinos o límites a otras aplicaciones.

Si se fija un modelo, el cambio por calidad requiere activar expresamente «permitir mejora con otro modelo», desactivado por defecto. Esta excepción conserva los candidatos autorizados, los límites y la prohibición de cambiar de proveedor por errores técnicos.

Ante desconexión o stream bloqueado se permiten reintentos técnicos acotados y configurables con el mismo modelo, solo cuando no dupliquen efectos ejecutados o inciertos. Son independientes de la mejora por calidad, consumen presupuesto global de llamadas y no autorizan cambiar de proveedor. Los fallos de cuota, permisos, autenticación y cancelación manual no activan esta recuperación. Se adopta como referencia la configuración publicada de Codex: hasta cuatro reintentos HTTP y cinco por interrupción SSE, adicionales al intento inicial, con 300000 ms de inactividad SSE. Cada nuevo intento de inferencia cuenta dentro del presupuesto global restante; no hay reintentos ocultos que lo excedan. Por ello, el perfil de seis llamadas puede agotarse antes del máximo técnico. No se garantiza reanudar exactamente un stream interrumpido ni replicar todos los ajustes internos del escritorio. Fuente: [configuración oficial de Codex](https://learn.chatgpt.com/docs/config-file/config-reference).

Propuesta de niveles pendiente de detalle: rigor `simple`, `medio` o `alto`, declarado por la aplicación o evaluado por el orquestador. Se aplican requisitos de capacidades, restricciones de privacidad, modelos permitidos y presupuesto; después, preferencias de coste y latencia. La aplicación puede fijar un modelo explícito.

El orquestador elegirá un modelo básico suficiente para tareas sencillas y uno de mayor capacidad cuando el rigor y los requisitos lo justifiquen. Los perfiles y candidatos se configuran por aplicación; no se establece una clasificación universal de proveedores ni se deduce el coste del plan solo del nombre del modelo.

Entre candidatos autorizados que satisfagan la tarea, priorizar modelos gratuitos verificados o más económicos según coste/consumo conocido y configurado. La preferencia económica no sustituye los requisitos de calidad ni la elección explícita del usuario. Un coste desconocido no equivale a gratuito; no se equiparan precios API y cuotas de ChatGPT, ni se habilita facturación o compra de créditos automáticamente.

La selección registra candidatos descartados y motivo de elección sin secretos. Si no hay candidato válido, se devuelve un error claro. Una cuota desconocida se registra como desconocida, nunca como ilimitada. Las cifras de uso se conservan con su origen; no se equiparan tokens, créditos y porcentajes de distintos proveedores.

La rotación se realiza entre tareas o subtareas. Cambiar un modelo dentro de un ciclo activo queda fuera del prototipo. Los reintentos son limitados; una operación con efectos no se repite automáticamente ante un resultado incierto. Un cambio de proveedor respeta los destinos de datos autorizados y queda registrado.

El usuario permite intentar con otro modelo solo ante un «fallo por inteligencia», entendido como insuficiencia de calidad o razonamiento, y no ante fallos técnicos de conexión, cuota, autenticación, permisos o herramientas. El orquestador evalúa el resultado contra los criterios de la tarea, registra qué no se cumple y consulta al usuario si la clasificación es ambigua; sin respuesta no inicia otro intento. Se permite un intento adicional por defecto, con límite configurable por tarea/subtarea; agotado el límite, se devuelve el resultado y los motivos sin nuevas inferencias de mejora. Esta mejora se realiza en una nueva ejecución y no autoriza repetir efectos ya ejecutados o inciertos.

Ejemplo: el coordinador selecciona un modelo apto para planificar; dos subagentes usan modelos compatibles con archivos de texto y ejecutan tareas independientes; el coordinador reúne las respuestas. No se establece una marca como mejor por defecto.

## 6. Herramientas, seguridad y concurrencia

Herramientas de prueba: crear y leer texto UTF-8 bajo una raíz configurable. Propuesta: creación sin sobrescritura por defecto, tamaño limitado, rechazo de rutas absolutas externas, escapes mediante `..`, enlaces simbólicos y junctions que permitan salir de la raíz. Verificación explícita de casos de Windows. La política de archivos no se presentará como un sandbox del sistema operativo frente a procesos externos que modifiquen simultáneamente el directorio.

No habrá shell genérico, ejecución de código generado ni acceso irrestricto al sistema de archivos. Excepción aprobada en 04: scripts incluidos en Skills mediante intérpretes configurados y autorizados por aplicación, con cancelación y límites. No constituye un sandbox del proceso.

Dos subtareas sin dependencia y con archivos distintos pueden ejecutarse en paralelo. Los límites son configurables por aplicación; los valores iniciales y el ejemplo usarán dos ejecuciones paralelas y un nivel de delegación. La configuración debe ser finita y validada, y el modelo no puede ampliarla mediante instrucciones. Operaciones sobre el mismo recurso se serializan o rechazan. Cada ejecución tendrá límites de turnos, tiempo y profundidad de delegación; se verificará la propagación de cancelación hasta el transporte cuando sea posible.

Cada ejecución tendrá un límite global configurable de llamadas al modelo y un plazo global opcional, compartidos por orquestador, subagentes, planificación, evaluación y mejoras. Cada llamada reserva su lugar antes del transporte, también en paralelo. Al agotarse un límite activo, no se inician nuevas llamadas, se propaga cancelación a las ramas activas y se conservan resultados parciales y consumo disponible. No equivale a medir la cuota real del proveedor ni garantiza detener consumo remoto ya iniciado. Para probar el agente se aprueban seis llamadas y ningún corte global por duración, conservando cancelación manual y tiempos de espera configurables para operaciones bloqueadas. Las operaciones mecánicas no cuentan como llamadas; si la aplicación activa un plazo global, su duración sí cuenta. Los aumentos del presupuesto de llamadas del perfil de prueba requieren decisión explícita después de medir, nunca una ampliación automática. Este perfil no fija un presupuesto universal para todas las aplicaciones.

## 7. Observabilidad y pruebas

Revisión resuelta en 03: el usuario sustituye el corte global de 120 segundos por un plazo global opcional, desactivado en la prueba. Se mantienen seis llamadas, cancelación manual y tiempos de espera operativos. La referencia a Codex expresa esta separación de límites y no una promesa de reproducir su funcionamiento interno completo.

Eventos por tarea, agente, modelo, herramienta y delegación, con identificadores de relación padre/hijo, marcas de tiempo, duración, resultado y error. Registro JSONL local y destino inyectable por la aplicación.

Registrar tokens de entrada, salida y otras categorías solo cuando el proveedor los entregue. No estimar un coste monetario sin tarifas configuradas. Redactar credenciales, cabeceras de autorización y tokens OAuth; registrar resultados de forma limitada y configurable. No exportar trazas a OpenAI por defecto.

Cada etapa incluye sus pruebas. Los dobles de modelo verifican el ciclo, traducción de mensajes, herramientas, fallos y concurrencia de manera reproducible. Las pruebas reales verifican la compatibilidad del modelo y proveedor seleccionados; si faltan credenciales, cuota o servidor, el resultado será pendiente/no verificado, nunca una prueba aprobada.

Las pruebas no deben reenviar automáticamente una tarea con efectos a otro proveedor tras una respuesta ambigua.

## 8. Proveedores y fronteras externas

| Proveedor | Integración propuesta | Verificación necesaria |
|---|---|---|
| Gemini | Adaptador nativo `Model`/`ModelProvider` con `@google/genai` | Conversación, esquemas, resultados de herramientas, firmas de pensamiento y uso |
| Groq | Adaptador de Chat Completions si cubre el contrato requerido | Modelo activo, herramientas, opciones rechazadas, cuotas y errores |
| Ollama remoto | API nativa o compatibilidad verificada | Versión de servidor, modelo, herramientas, autenticación del servicio remoto y transporte |
| ChatGPT OAuth | Registro e inferencia oficiales mediante uso autorizado del plan | Elegibilidad, OAuth, permisos, modelos disponibles y contrato específico de Responses |

Groq y Ollama se incluyen en 02 como adaptadores preparados, desactivados y con pruebas simuladas; su activación y validación real se difieren. La calidad de Ollama depende del modelo alojado; no se clasifica al proveedor completo como de menor calidad.

## 9. ChatGPT mediante OAuth oficial

El usuario solicita este acceso condicionado a cumplir los requisitos oficiales. El usuario incorpora esta integración a 02 para uso personal local, con validación real requerida y Groq/Ollama preparados.

La inferencia oficial de este flujo usa `https://api.openai.com/v1/responses` con OAuth, no una API key. Se acuerda la excepción a la prohibición original de usar la API de OpenAI para inferencia: «No usar inferencia de OpenAI mediante API key; permitir ChatGPT mediante OAuth oficial cuando la integración sea elegible».

El inicio de sesión y el permiso para consumir el plan son distintos. La aplicación necesitará el consentimiento correspondiente y almacenamiento protegido de tokens fuera del repositorio, con renovación y desconexión. No se reutilizarán credenciales de Codex ni sesiones del navegador.

El transporte HTTP exige `stream: true` y `store: false`; no admite todos los parámetros ni herramientas de Responses. El adaptador puede consumir internamente el stream y entregar un resultado completo al núcleo; no requiere interfaz gráfica. Se esperará el evento terminal antes de declarar éxito.

El consumo autorizado descuenta del uso de ChatGPT Work y Codex incluido en el plan y de créditos solo si el usuario lo habilita. No añade una cuota ilimitada ni una bolsa independiente por aplicación.

Se acuerdan uso personal local y almacenamiento protegido en Windows fuera del repositorio; la autorización y elegibilidad concretas se verifican en el flujo real. No se promete disponibilidad para cualquier cuenta o distribución comercial.

## 10. Alcance y entregas

**Primera entrega funcional propuesta:** etapas 01, 02 y 03, con pruebas automatizadas, integración real y ejemplo CLI. La etapa 01 ya produce un agente utilizable; las siguientes incorporan varios proveedores, selección y delegación.

**OAuth oficial:** incorporado a 02 por decisión del usuario. El borrador de 04 queda como referencia histórica, sin implementación duplicada.

**Fuera del ciclo actual:** Skills completos, MCP completo, interfaz gráfica, persistencia de conversaciones, aprendizaje automático de políticas, entrenamiento de un clasificador independiente y conmutación dentro de un ciclo activo. La evaluación del rigor por el orquestador sí se incluye en 03, por decisión del usuario.

**Ampliaciones con orden aprobado:** 04 Skills compatibles con Agent Skills y 05 herramientas MCP. Su alcance detallado se conciliará antes de implementar; siguen fuera del prototipo 01–03. Electron queda sin etapa asignada.

**Incorporación local de Skills (04):** cargar desde carpeta o instalar un ZIP con un Skill o complemento completo: instrucciones, scripts, ejemplos, plantillas, imágenes y demás recursos. El usuario sustituye la exclusión inicial de scripts y autoriza implementar mediante APIs públicas del SDK, con permisos e intérpretes por aplicación. MCP activo sigue en 05 y no se desarrolla interfaz gráfica.

**Formatos de Skills y complementos (04):** adoptar Agent Skills y el formato portable Agent Plugins 1.0.0, sin definir un formato propio. Este último usa plugin.json en la raíz y skills/ para las Skills agrupadas. Los paquetes compatibles se usan directamente, sin conversiones ni versiones específicas para Gorvet. No se solicita copiar los complementos instalados en Codex; la ejecución de cada capacidad depende de las herramientas y permisos disponibles en la aplicación.

## 11. Documentación oficial consultada

Consulta: 2026-10-14. La compatibilidad documental no equivale a una prueba de ejecución real.

- [Models y proveedores personalizados del Agents SDK](https://openai.github.io/openai-agents-js/guides/models/)
- [Orquestación y paralelismo](https://openai.github.io/openai-agents-js/guides/multi-agent/)
- [Trazas del SDK](https://openai.github.io/openai-agents-js/guides/tracing/)
- [Herramientas de Gemini](https://ai.google.dev/gemini-api/docs/function-calling)
- [Opciones de integración de Gemini](https://ai.google.dev/gemini-api/docs/partner-integration)
- [Compatibilidad de Ollama](https://docs.ollama.com/api/openai-compatibility)
- [Modelos de Groq](https://console.groq.com/docs/models)
- [Límites de Groq](https://console.groq.com/docs/rate-limits)
- [OAuth oficial para aplicaciones](https://developers.openai.com/cookbook/articles/sign-in-with-chatgpt)
- [Limitaciones del flujo de ChatGPT](https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations)
- [Inferencia con OAuth](https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference)
- [Uso del plan en otras aplicaciones](https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites)

## 12. Aclaraciones aprobadas

- 2026-10-14 — Cada aplicación consumidora tiene sus propios agentes, herramientas, permisos, contexto y configuración. No hay comunicación, memoria compartida ni delegación entre aplicaciones por defecto. Los subagentes pertenecen a la ejecución de una misma aplicación.
- 2026-10-14 — El usuario autoriza comenzar y pregunta por la conciliación de 01. Se corrige la interpretación inicial: las propuestas técnicas de 01 están pendientes de confirmación explícita.

- 2026-10-14 — El usuario exige preguntas explícitas para conciliar cada etapa antes de generar tareas o implementar. Una indicación general de comenzar no cierra automáticamente las decisiones abiertas. Se aplica el flujo de conciliación con respuestas expresas y registro de decisiones.

- 2026-10-14 — El usuario limita por ahora la selección de Gemini a modelos con nivel gratuito de API. No se autoriza activar facturación ni cambiar automáticamente a modelos de pago. Antes de inferencia debe confirmarse que el proyecto de la credencial utiliza el nivel Free; el catálogo de modelos no demuestra ese dato. Audio e imágenes siguen fuera del alcance implementado de 01.

- 2026-10-14 — El usuario confirma que su proyecto usa plenamente la capa Free. Se valida la tarea de archivos de 01 con gemini-3.5-flash-lite: tres solicitudes, salida exacta y consumo reportado. No se activa facturación ni se habilitan modelos de imágenes.

- 2026-10-14 — Conciliación de 02 cerrada: selección explícita por agente/tarea, Gemini Free y ChatGPT OAuth con pruebas reales; cuentas Plus y Free según permisos efectivos; una cuenta activa y sesión protegida local. Groq/Ollama se implementarán desactivados y con pruebas simuladas, sin validación real prometida. Orquestador y rotación automática siguen en 03; OAuth se absorbe desde el borrador de 04.

- 2026-10-14 — El usuario aprueba el orden 04 Skills y 05 MCP después de 03. Se documentan borradores, sin dar por aprobadas funciones o criterios detallados de esas ampliaciones.


## Corrección de experiencia de conexión — 2026-10-15

El usuario confirma que el consumidor de una aplicación no debe crear servidores MCP, proyectos Google Cloud ni clientes OAuth. La aplicación o el proveedor prepara la integración. La experiencia requerida es conectar, consentir en el proveedor y volver a la aplicación con un estado claro. Se prioriza consumir un servicio MCP existente; el servidor Gmail propio es solo un laboratorio opcional del desarrollador y deja de ser la ruta de validación del producto. Esta aclaración no declara implementada una interfaz ni concede al core acceso a las conexiones privadas de Codex.


## Alcance básico aprobado — 2026-10-15

El usuario prioriza un core reutilizable para sus aplicaciones y para otros desarrolladores. Cada desarrollador conserva su configuración y sus credenciales externas al repositorio. No se contratan intermediarios ni se construye ahora una experiencia comercial de Gmail para usuarios finales. Distribución pública, verificación OAuth de producto y pantallas comerciales quedan aplazadas.

El siguiente trabajo es verificar y auditar la base MCP del core. La conexión Gmail permanece como prueba de integración de desarrollo pendiente, no como justificación para añadir una plataforma externa o una aplicación distribuida. No se declaran satisfechas comprobaciones externas que aún no se han ejecutado. Cualquier cambio en el criterio de cierre debe documentarse antes de auditar; los resultados históricos se conservan.


2026-10-15 — El usuario confirma que Gmail es opcional: no todas las apps lo usarán. El cierre del core MCP exige pruebas genéricas, no una integración de correo. Los proveedores se incorporan por aplicación.


2026-10-15 — Etapa 06 aprobada: paquete instalable versionado, contexto y sesiones por app, diagnóstico inicial y ejemplo consumidor externo. Se excluyen integraciones Claude/Gmail/Confías, interfaz comercial y publicación en npm.
