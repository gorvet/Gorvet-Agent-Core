# Etapa 03 — selección de modelos y delegación paralela

**Estado:** cerrada
**Spec:** [ESPECIFICACION.md](../ESPECIFICACION.md) §§4–7, 10.

## Resultado observable

Un coordinador selecciona modelos mediante reglas de tarea, delega dos trabajos independientes en paralelo y reúne resultados con uso y errores trazables.

## Dependencias

- **DEP-01 — etapas 01 y 02:** requieren estado `cerrada` antes de implementar; 01 y 02 cerradas; 02 con auditoría pasada 2 coincide. Sin excepción.

## Entra

- Política configurable por complejidad declarada, capacidades, destinos permitidos y presupuesto.
- La aplicación consumidora define proveedores, modelos elegibles, destinos de datos, permisos y límites; el núcleo los valida y el orquestador decide dentro de esa política. Para la prueba se autorizan Gemini Free y ChatGPT OAuth; Groq/Ollama permanecen desactivados.
- Modelo explícito por agente/tarea, con reglas de elegibilidad comunes.
- Modelos permitidos por agente y rigor de tarea; elección explícita o selección dentro de los candidatos autorizados, sin un modelo único obligatorio para toda la aplicación.
- Priorizar candidatos gratuitos o de menor consumo/coste conocido que cumplan el rigor, las capacidades y los permisos de la tarea. No equiparar precio API con cuota del plan ChatGPT ni considerar gratuito un candidato de coste desconocido.
- Dos modos: selección explícita del usuario/aplicación o evaluación del rigor y elección por el orquestador. La elección explícita prevalece, dentro de permisos, capacidades y límites configurados.
- Rotación entre tareas o subtareas y recuperación limitada antes de efectos inciertos.
- Coordinador y dos subagentes con herramientas asignadas y contextos separados.
- Delegación según necesidad: resolver con un solo agente cuando baste; evaluar dependencias para elegir ejecución paralela o encadenada. El ejemplo de dos subagentes no obliga a delegar todas las tareas.
- Concurrencia limitada, fallos parciales, cancelación y acumulación de consumo sin duplicación.
- Límites configurables por aplicación, con valores iniciales de dos ejecuciones paralelas y un nivel de delegación; no pueden ampliarse mediante instrucciones del modelo.
- Límite global configurable de llamadas al modelo y plazo global opcional, compartidos por orquestador, subagentes, evaluación y mejoras; al agotarse un límite activo no iniciar nuevas llamadas, cancelar ramas activas y conservar resultados parciales y uso disponible.
- Perfil inicial para probar el agente: seis llamadas al modelo, sin corte global por duración. Conservar cancelación manual y tiempos de espera configurables para operaciones bloqueadas. Las operaciones mecánicas no consumen llamadas; si una aplicación activa un plazo global, su duración cuenta en ese plazo.
- Ante un fallo, continuar las subtareas independientes, detener las dependientes y devolver un resultado parcial con errores y uso individual.
- Permitir otro modelo únicamente ante un «fallo por inteligencia»: el orquestador evalúa calidad y razonamiento contra los criterios de la tarea y consulta al usuario si tiene dudas. Los fallos técnicos no activan el cambio y no se repiten efectos inciertos.
- Límite configurable de intentos adicionales de mejora, con uno por defecto; al agotarlo, devolver el resultado y los motivos sin iniciar nuevas inferencias de mejora.
- Si el usuario fija un modelo, permitir otro para mejorar calidad solo mediante la opción explícita «permitir mejora con otro modelo»; desactivada por defecto para esa selección fija.
- Reintentos técnicos configurables y acotados ante desconexión o stream bloqueado, con el mismo modelo y solo cuando no dupliquen efectos. Referencia inicial de Codex: hasta cuatro reintentos HTTP, cinco por interrupción SSE y 300000 ms de inactividad SSE. Son independientes de la mejora por calidad; cada intento de inferencia cuenta dentro de las seis llamadas globales y puede agotarlas antes de alcanzar el máximo técnico.
- Ejemplo CLI completo, pruebas automatizadas y demostración real del prototipo.

## No entra

- Entrenamiento de un clasificador independiente, cambio de modelo dentro de un ciclo activo, memoria persistente, Skills, MCP e interfaz.
- Generador DOCX y plantillas de Word: ejemplo de una futura aplicación consumidora, sin implementación en esta etapa.

## Aclaraciones

- **Baseline:** cerrada el 2026-10-14 tras decisiones expresas del usuario y cierre auditado de 02. Las propuestas históricas que siguen se resuelven en las aclaraciones posteriores.
- 2026-10-14 — **Decisión del usuario:** rotar modelos según necesidad y complejidad.
  - Motivo: aprovechar varios modelos sin jerarquía fija de proveedores.
  - Consecuencias: las reglas deben ser configurables y la razón de selección observable.
- 2026-10-14 — **Decisión del usuario:** modelos elegibles o indicación al agente de qué modelos puede usar según el rigor de la tarea.
  - Motivo: controlar los candidatos sin fijar un modelo único para todas las tareas.
  - Consecuencias: separar el modelo elegido de los modelos permitidos; las instrucciones no amplían la lista autorizada.
- 2026-10-14 — **Decisión del usuario:** «ambas» opciones de selección.
  - Motivo: poder indicar un modelo o dejar que el orquestador determine el rigor y elija.
  - Consecuencias: la selección explícita prevalece si está autorizada; en su ausencia el orquestador decide dentro de la lista permitida y los límites. Se actualiza la propuesta de la especificación para incluir esta evaluación automática, sin entrenar un clasificador independiente.
- 2026-10-14 — **Decisión del usuario:** límites configurables y valores iniciales a criterio técnico.
  - Motivo: ajustar consumo y concurrencia a cada aplicación sin imponer valores fijos universales.
  - Consecuencias: se establecen inicialmente dos ejecuciones paralelas y un nivel de delegación. La aplicación podrá ajustar límites finitos y validados; el ejemplo real usará 2/1. No se promete que estos valores optimicen todas las cargas o cuotas.
- 2026-10-14 — **Decisión del usuario:** aprueba continuar las tareas independientes ante el fallo de un subagente, detener las dependientes y devolver un resultado parcial con el error.
  - Motivo: conservar trabajo útil sin continuar operaciones que necesitan un resultado fallido.
  - Consecuencias: no declarar éxito completo, conservar resultados y uso de cada rama y no repetir efectos inciertos.
- 2026-10-14 — **Decisión del usuario:** «solo intentar con otro modelo si el fallo es por inteligencia».
  - Motivo: permitir mejorar una respuesta insuficiente sin rotar por cualquier error.
  - Consecuencias: restringir el cambio a insuficiencia de calidad o razonamiento, no a errores de conexión, cuota, autenticación, permisos o herramientas. Sigue pendiente acordar cómo reconocer esta insuficiencia y cuántos intentos permitir; no se autoriza repetir acciones ya ejecutadas o inciertas.
- 2026-10-14 — **Decisión del usuario:** aprueba que el orquestador evalúe el resultado contra los criterios de la tarea y consulte al usuario cuando tenga dudas.
  - Motivo: distinguir insuficiencia de calidad o razonamiento de un fallo técnico sin tratar la evaluación como infalible.
  - Consecuencias: registrar los criterios incumplidos y la razón de evaluación; una clasificación ambigua queda pendiente de decisión humana y no activa un intento automático. Falta acordar el número de intentos adicionales.
- 2026-10-14 — **Decisión del usuario:** aprueba un intento adicional de mejora con otro modelo por defecto, con límite configurable.
  - Motivo: permitir una mejora acotada sin ciclos indefinidos de consumo.
  - Consecuencias: el límite cuenta intentos adicionales por tarea/subtarea evaluada, no sus turnos de herramientas; al agotarlo, devolver el resultado y los motivos sin nuevas inferencias de mejora. Permanecen vigentes los permisos, límites globales y la prohibición de repetir efectos ejecutados o inciertos.
- 2026-10-14 — **Decisión del usuario:** aprueba que una selección fija solo pueda cambiarse por calidad si se activa «permitir mejora con otro modelo».
  - Motivo: conservar el control de la elección explícita sin impedir una mejora autorizada.
  - Consecuencias: opción desactivada por defecto para un modelo fijado; activarla no amplía candidatos, presupuesto ni número de intentos, y no habilita recuperación ante fallos técnicos.
- 2026-10-14 — **Decisión del usuario:** «no llamar varios agentes si no es necesario, evaluar los trabajos en paralelo vs encadenados».
  - Motivo: evitar delegación y consumo innecesarios y respetar las dependencias reales del trabajo.
  - Consecuencias: el orquestador debe justificar delegar; usar un solo agente si basta, paralelizar subtareas independientes sin conflictos y encadenar las dependientes. Mantener límites configurados y registrar la decisión.
- 2026-10-14 — **Antecedente:** inicialmente responde «quizás sí» a límites globales de llamadas y tiempo; la aprobación explícita posterior se registra a continuación.
- 2026-10-14 — **Decisión del usuario:** «sí, añade lo de los límites globales configurables».
  - Motivo: acotar el consumo y la duración del conjunto, además de los límites individuales.
  - Consecuencias: contador y plazo compartidos por todas las ramas, incluidas planificación, evaluación y mejoras. Reservar cada llamada antes de iniciarla para no superar el contador por concurrencia; al agotarse, impedir nuevas llamadas, cancelar trabajo activo y devolver resultados parciales. La cancelación no garantiza detener consumo remoto ya iniciado. Los valores iniciales siguen pendientes.
- 2026-10-14 — **Decisión del usuario:** pide comenzar con menos llamadas que las 24 propuestas para evaluar consumo. Las 24 no quedaron aprobadas.
  - Motivo: medir antes de conceder un presupuesto amplio.
  - Consecuencias: propuesta pendiente de perfil inicial de calibración de seis llamadas y dos minutos. Registrar uso reportado por proveedor/modelo; llamadas y tiempo no equivalen a un coste fijo ni a cuota real. Una demostración con varios agentes puede requerir un presupuesto mayor, que deberá configurarse explícitamente sin exceder el perfil elegido.

- 2026-10-14 — **Decisión del usuario:** aprueba separar interpretación con IA de trabajo mecánico mediante código.
  - Motivo: aplicar una plantilla y generar un DOCX no requiere IA si las reglas y la estructura ya están definidas.
  - Consecuencias: los límites cuentan llamadas al modelo, no operaciones de formato. Las aplicaciones pueden omitir la IA para trabajos deterministas; el ejemplo documental no añade un generador Word a 03 ni obliga a una llamada por paso.

- 2026-10-14 — **Decisión del usuario:** «sí, para probar el agente», sobre seis llamadas al modelo y dos minutos por ejecución.
  - Motivo: calibrar consumo con un presupuesto inicial pequeño antes de aumentarlo.
  - Consecuencias: perfil de prueba aprobado de seis llamadas y 120 segundos para el conjunto, incluyendo orquestador, subagentes, evaluación y mejoras. Las operaciones mecánicas no cuentan como inferencia, aunque sí consumen tiempo. No aumentar límites automáticamente ni interpretar estos valores como presupuesto universal de producción. Si la demostración paralela requiere más llamadas, conciliar explícitamente su presupuesto después de medir.
- 2026-10-14 — **Revisión abierta del tiempo:** el usuario duda del corte global de dos minutos porque podría interrumpir una tarea válida y pregunta cómo lo resuelve Codex.
  - Motivo: distinguir duración total del trabajo y tiempos de espera de operaciones bloqueadas.
  - Consecuencias: seis llamadas siguen aprobadas; el corte global de 120 segundos queda en revisión antes de implementar. Propuesta pendiente: tiempo global opcional, desactivado en el perfil de prueba, conservando cancelación manual y tiempos de espera configurables para operaciones individuales. La documentación de Codex describe, entre otros, un timeout de inactividad SSE de 300000 ms; no equivale a un máximo total por tarea. Fuente: https://learn.chatgpt.com/docs/config-file/config-reference.

- 2026-10-14 — **Decisión del usuario:** «como Codex creo que es lo ideal», aceptando la propuesta de tiempo global opcional y desactivado para la prueba, con seis llamadas, cancelación manual y tiempos de espera operativos.
  - Motivo: no interrumpir trabajo útil solo por alcanzar dos minutos de duración total.
  - Consecuencias: sustituye el perfil temporal de 120 segundos; conservar el historial de la decisión anterior. Probar ausencia de corte global cuando no está configurado y cancelación por plazo cuando sí se activa. No se pretende replicar todos los límites internos de Codex ni adoptar automáticamente sus valores de configuración.

- 2026-10-14 — **Decisión del usuario:** limitar los reintentos cuando se rompe la conexión o el stream queda colgado, antes de cortar.
  - Motivo: recuperarse de interrupciones transitorias sin quedarse bloqueado ni reintentar indefinidamente.
  - Consecuencias: excepción técnica explícita al criterio anterior de no reintentar errores técnicos; no autoriza cambiar de modelo/proveedor. Distinguir el contador técnico del de mejora por calidad, mantener el presupuesto global de llamadas y no repetir efectos ejecutados o inciertos. Autenticación, permisos y cuota no se convierten en errores de conexión reintentables. No se promete reanudar exactamente un stream interrumpido. Falta acordar el número de reintentos adicionales.

- 2026-10-14 — **Decisión del usuario:** pide que los reintentos sigan la referencia de Codex en el PC, en lugar de los dos inicialmente propuestos.
  - Motivo: usar un comportamiento de recuperación conocido, con un máximo antes de cortar.
  - Consecuencias: adoptar como valores iniciales configurables los publicados por Codex: `request_max_retries=4`, `stream_max_retries=5` y `stream_idle_timeout_ms=300000` para SSE. Son máximos adicionales al intento inicial, sujetos al presupuesto global restante. Un stream interrumpido no autoriza repetir efectos ni cambiar de modelo. Cada nueva solicitud de inferencia, incluso fallida, reserva presupuesto; evitar capas de reintento ocultas en SDK/adaptadores. Conservar resultados y uso conocido al agotar el contador, y esperas entre intentos. No se afirma reproducir el algoritmo interno completo del escritorio.
  - Referencia: [configuración oficial de Codex](https://learn.chatgpt.com/docs/config-file/config-reference), consultada el 2026-10-14. La configuración local del proveedor seleccionado no sobrescribe esos tres campos; no se han verificado posibles ajustes internos del escritorio.

- 2026-10-14 — **Decisión del usuario:** «el orquestador debe decidir qué modelo según la tarea; una tarea sencilla, un modelo básico».
  - Motivo: ajustar la capacidad utilizada al trabajo y evitar modelos innecesariamente exigentes para tareas simples.
  - Consecuencias: configurar perfiles de modelos elegibles por rigor; el orquestador elige un candidato básico suficiente para una tarea sencilla y uno con mayor capacidad cuando los requisitos lo justifiquen. Las etiquetas y preferencias son configurables por aplicación, sin clasificar una marca como superior por defecto ni inventar costes o cuotas. Se conserva la elección explícita cuando el usuario la indique y la excepción de mejora previamente acordada.

- 2026-10-14 — **Decisión del usuario:** «también priorizar los modelos más económicos o free».
  - Motivo: reducir consumo sin emplear capacidad innecesaria para tareas sencillas.
  - Consecuencias: entre candidatos suficientes y autorizados, preferir opciones gratuitas verificadas o de menor coste/consumo conocido según la configuración de la aplicación. Conservar la elección explícita del usuario. No usar gratuidad como sustituto de calidad mínima, inventar cuotas o precios, ni activar facturación o créditos. Gemini mantiene la restricción Free ya aprobada; el uso del plan ChatGPT no se presenta como consumo ilimitado o sin impacto en cuota.

- 2026-10-14 — **Decisión del usuario:** «sí, cada app decide esas cosas», aprobando Gemini Free y ChatGPT OAuth para la prueba y Groq/Ollama desactivados.
  - Motivo: mantener el núcleo reutilizable y la política bajo control de cada aplicación.
  - Consecuencias: cada aplicación configura proveedores, modelos elegibles, destinos de datos, permisos y límites. El orquestador no puede ampliarlos mediante instrucciones ni compartirlos automáticamente entre aplicaciones. Los valores de calibración acordados pertenecen al ejemplo de prueba y no imponen una política universal.

- 2026-10-14 — **Decisión del usuario:** aprueba mantener el modelo durante cada ejecución y elegirlo al iniciar tarea, subtarea o mejora; los reintentos técnicos conservan el mismo modelo.
  - Motivo: mantener continuidad y evitar cambios innecesarios durante un ciclo activo.
  - Consecuencias: queda resuelta la última pregunta de selección. No volver a solicitar confirmación de decisiones ya aprobadas. La definición funcional está acordada; el cierre formal y las tareas de 03 esperan la auditoría y cierre de 02, sin excepción de dependencia autorizada.

## Criterios de aceptación


- **CA-01 — [invariante acumulado | condición de salida]:** tareas de rigor distinto y perfiles configurados → el orquestador elige un candidato básico suficiente para una tarea sencilla y un candidato de mayor capacidad cuando los requisitos lo justifiquen, dentro de modelos elegibles, capacidades y permisos; registra perfil y razón; sin candidato válido falla; no impone jerarquía universal de marcas ni interpreta cuota desconocida como ilimitada; evidencia `conductual` con tareas sencillas/exigentes y perfiles controlados.
- **CA-02 — [invariante acumulado | condición de salida]:** un modelo explícito viola permisos de destino o capacidades → rechazo sin transmisión; evidencia `conductual`.
- **CA-07 — [invariante acumulado | condición de salida]:** con modelo explícito autorizado → se conserva la elección, salvo mejora de calidad con otro candidato autorizada mediante la opción explícita correspondiente, desactivada por defecto; sin modelo explícito → el orquestador evalúa el rigor y elige exclusivamente entre candidatos permitidos, registrando su razón; no amplía permisos ni excede límites para satisfacer su recomendación; evidencia `sistema` con selección fija, opción de mejora activada/desactivada, decisiones controladas del orquestador y rechazos anteriores a la inferencia de la tarea.
- **CA-08 — [invariante acumulado | condición de salida]:** un resultado incumple criterios de calidad o razonamiento → el orquestador registra los criterios y su evaluación antes de proponer otro modelo; si la clasificación es ambigua consulta al usuario y no inicia otro intento sin respuesta; errores técnicos no activan esta recuperación y ninguna mejora repite efectos ejecutados o inciertos; evidencia `sistema` con evaluaciones controladas de calidad, ambigüedad y fallos técnicos.
- **CA-09 — [invariante acumulado | condición de salida]:** una mejora está autorizada → respetar el límite configurable de intentos adicionales, uno por defecto; con cero no mejorar automáticamente y, agotado el límite, devolver resultado y motivos sin nuevas inferencias de mejora; configuración negativa, no entera o no finita rechazada antes de ejecutar; evidencia `sistema` con contador de invocaciones y casos de límite cero, uno y agotamiento.
- **CA-10 — [invariante acumulado | condición de salida]:** tareas que bastan para un agente, subtareas independientes o subtareas dependientes → seleccionar y registrar respectivamente ejecución individual, paralela o encadenada; no crear subagentes por obligación ni iniciar una tarea dependiente antes de disponer del resultado requerido; evidencia `sistema` con decisiones controladas, contadores de agentes y barreras de dependencia.
- **CA-11 — [invariante acumulado | condición de salida]:** ejecución con máximo global de llamadas y plazo global opcional → todas las ramas, planificación, evaluación y mejoras comparten contador y cualquier plazo activo; reservar llamadas antes del transporte y no superar el contador bajo concurrencia; sin plazo global no cortar por duración total, conservando cancelación manual y timeouts operativos; agotado un límite activo, impedir nuevas llamadas, propagar cancelación y devolver estado parcial/fallido con uso disponible y motivo; configuración inválida rechazada antes de inferencia; evidencia `sistema` con carreras mediante barreras, agotamiento por llamadas, plazo global activado/desactivado y cancelación de operaciones bloqueadas. Perfil de prueba: seis llamadas y plazo global desactivado. No se garantiza detener consumo remoto ya iniciado ni se presenta este límite como cuota real del proveedor.
- **CA-12 — [invariante acumulado | condición de salida]:** desconexión HTTP transitoria o stream SSE interrumpido/bloqueado → reintentar de forma acotada con el mismo modelo solo si no se repiten efectos, con valores iniciales configurables de cuatro reintentos HTTP, cinco SSE y 300000 ms de inactividad SSE; nunca exceder el presupuesto global ni reiniciar el contador al cambiar de rama/capa; cuota, autenticación, permisos y cancelación manual no activan estos reintentos; agotado un límite, devolver error y uso disponible sin otro transporte; evidencia `sistema` con fallos inyectados, contador de transportes, reloj controlado para inactividad, cancelación durante espera y casos sin repetición de herramientas.
- **CA-03 — [invariante acumulado | condición de salida]:** dos tareas independientes con dobles controlados y concurrencia configurada en dos → ambas comienzan antes de que finalice cualquiera, sin superar ese límite; con límite uno se serializan; recursos en conflicto no se modifican concurrentemente; evidencia `sistema` mediante barreras de sincronización y eventos.
- **CA-04 — [invariante acumulado | condición de salida]:** falla un subagente → las tareas independientes continúan, las dependientes se detienen y el resultado es parcial/fallido explícito, con resultados y uso individuales conservados y sin repetir efectos inciertos; una cancelación global o límite global detiene todas las ramas; evidencia `sistema`.
- **CA-05 — [invariante acumulado | condición de salida]:** permisos y profundidad configurados → un subagente no obtiene herramientas nuevas por instrucciones ni delega más allá del límite; valores iniciales 2/1, configuración no finita o inválida rechazada antes de ejecutar y límites no ampliables por el modelo; evidencia `conductual`.
- **CA-06 — [condición de salida | invariante acumulado]:** proveedores de 02 disponibles y política configurada → coordinador delega dos subtareas, se generan dos archivos distintos y una síntesis correcta; evidencia `ambiental` en Windows, una ejecución completa con intervalos solapados, logs saneados y archivos verificados. Si el proveedor impide concurrencia, registrar el fallo sin afirmar paralelismo.

## Riesgos y compatibilidad

- Multiplicación del consumo por delegación y contexto repetido.
- Cuotas remotas y traducción de resultados de agentes a herramientas.
- Conflictos de archivos, cancelación tardía y efectos parcialmente ejecutados.

## Bloqueos

- Ninguno: dependencia 02 cerrada tras delta 01 y auditoría pasada 2.

## Preguntas abiertas

- Ninguna pregunta de producto pendiente. La demostración empieza con seis llamadas y sin corte global por duración; si se agotan antes de completar, conservar evidencia y consultar cualquier aumento, sin ampliar automáticamente.

## Criterio para cerrar conciliación

Cumplido el 2026-10-14: decisiones funcionales acordadas mediante respuestas explícitas; sin preguntas de producto pendientes; 01 y 02 cerradas. Usuario autoriza corregir y continuar.
