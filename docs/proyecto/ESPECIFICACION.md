# Especificación de Gorvet Agent Core

**Fecha:** 2026-10-14
**Estado:** propuesta para conciliación; no autoriza implementación.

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

La petición más reciente autoriza definir el proyecto y sus etapas. No se considera aprobación de todas las elecciones técnicas propuestas a continuación.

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

Las instrucciones describen el comportamiento; no conceden acceso a herramientas, credenciales o archivos por sí mismas. La creación de agentes no implica generar ni ejecutar código arbitrario.

## 5. Selección y rotación de modelos

Cada modelo se identifica por proveedor y nombre. El catálogo declara herramientas, contexto, modalidades, opciones admitidas y estado de verificación. Los perfiles de complejidad son configurables y no representan una clasificación universal de calidad.

Propuesta inicial: complejidad `simple`, `media` o `alta` indicada por la aplicación. Se aplican requisitos de capacidades, restricciones de privacidad, modelos permitidos y presupuesto; después, preferencias de coste y latencia. La aplicación puede fijar un modelo explícito.

La selección registra candidatos descartados y motivo de elección sin secretos. Si no hay candidato válido, se devuelve un error claro. Una cuota desconocida se registra como desconocida, nunca como ilimitada. Las cifras de uso se conservan con su origen; no se equiparan tokens, créditos y porcentajes de distintos proveedores.

La rotación se realiza entre tareas o subtareas. Cambiar un modelo dentro de un ciclo activo queda fuera del prototipo. Los reintentos son limitados; una operación con efectos no se repite automáticamente ante un resultado incierto. Un cambio de proveedor respeta los destinos de datos autorizados y queda registrado.

Ejemplo: el coordinador selecciona un modelo apto para planificar; dos subagentes usan modelos compatibles con archivos de texto y ejecutan tareas independientes; el coordinador reúne las respuestas. No se establece una marca como mejor por defecto.

## 6. Herramientas, seguridad y concurrencia

Herramientas de prueba: crear y leer texto UTF-8 bajo una raíz configurable. Propuesta: creación sin sobrescritura por defecto, tamaño limitado, rechazo de rutas absolutas externas, escapes mediante `..`, enlaces simbólicos y junctions que permitan salir de la raíz. Verificación explícita de casos de Windows. La política de archivos no se presentará como un sandbox del sistema operativo frente a procesos externos que modifiquen simultáneamente el directorio.

No habrá shell genérico, ejecución de código generado ni acceso irrestricto al sistema de archivos.

Dos subtareas sin dependencia y con archivos distintos pueden ejecutarse en paralelo, con concurrencia máxima de dos en el ejemplo. Operaciones sobre el mismo recurso se serializan o rechazan. Cada ejecución tendrá límites de turnos, tiempo y profundidad de delegación; se verificará la propagación de cancelación hasta el transporte cuando sea posible.

## 7. Observabilidad y pruebas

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

Groq es candidato propuesto, no requisito confirmado de la primera entrega. La calidad de Ollama depende del modelo alojado; no se clasifica al proveedor completo como de menor calidad.

## 9. ChatGPT mediante OAuth oficial

El usuario solicita este acceso condicionado a cumplir los requisitos oficiales. Se propone tratarlo como una integración opcional e independiente para no bloquear la primera entrega funcional.

La inferencia oficial de este flujo usa `https://api.openai.com/v1/responses` con OAuth, no una API key. Por tanto, debe acordarse la excepción a la prohibición original de usar la API de OpenAI para inferencia. Formulación propuesta: «No usar inferencia de OpenAI mediante API key; permitir ChatGPT mediante OAuth oficial cuando la integración sea elegible».

El inicio de sesión y el permiso para consumir el plan son distintos. La aplicación necesitará el consentimiento correspondiente y almacenamiento protegido de tokens fuera del repositorio, con renovación y desconexión. No se reutilizarán credenciales de Codex ni sesiones del navegador.

El transporte HTTP exige `stream: true` y `store: false`; no admite todos los parámetros ni herramientas de Responses. El adaptador puede consumir internamente el stream y entregar un resultado completo al núcleo; no requiere interfaz gráfica. Se esperará el evento terminal antes de declarar éxito.

El consumo autorizado descuenta del uso de ChatGPT Work y Codex incluido en el plan y de créditos solo si el usuario lo habilita. No añade una cuota ilimitada ni una bolsa independiente por aplicación.

La elegibilidad de Gorvet y el método de almacenamiento de credenciales se conciliarán antes de esta etapa. No se promete disponibilidad para cualquier cuenta o distribución comercial.

## 10. Alcance y entregas

**Primera entrega funcional propuesta:** etapas 01, 02 y 03, con pruebas automatizadas, integración real y ejemplo CLI. La etapa 01 ya produce un agente utilizable; las siguientes incorporan varios proveedores, selección y delegación.

**Integración adicional condicionada:** etapa 04, ChatGPT OAuth oficial.

**Fuera del ciclo actual:** Skills completos, MCP completo, interfaz gráfica, persistencia de conversaciones, aprendizaje automático de políticas, clasificación automática de complejidad y conmutación dentro de un ciclo activo.

**Etapas futuras nombradas, sin especificación aprobada:** Skills y MCP; aplicación Electron. Los contratos de herramientas y eventos permitirán añadirlas después sin desarrollar ahora cargadores ni protocolos completos.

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
