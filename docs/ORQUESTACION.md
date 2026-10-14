# Orquestación, selección y límites

La etapa 03 añade `createOrchestrator` sobre las instancias y agentes de `createCore`. Cada aplicación mantiene sus propios candidatos, permisos, contexto y límites. No se incorporan Skills, MCP, interfaz ni generación de Word.

## Probar

```powershell
npm run orchestrator:demo
npm run orchestrator:example
```

La demo usa el Runner real y un modelo determinista, sin inferencia. El ejemplo real utiliza el proveedor/modelo seleccionado en `.env`. Gemini Free y ChatGPT OAuth están autorizados en este PC; Groq/Ollama siguen desactivados. El ejemplo clasifica explícitamente Gemini como Free según el proyecto confirmado, y ChatGPT como uso incluido del plan; no descubre precios ni gratuidad automáticamente.

La demostración crea dos archivos distintos y verifica contenido, síntesis y solapamiento. Presupuesto: una llamada para planificar, dos por trabajador (crear y responder) y una para evaluar/sintetizar: seis en total. No aumenta ese máximo si la tarea falla o necesita una mejora. La lectura de verificación la realiza código local, sin otra inferencia.

## Candidatos por agente

```javascript
const worker = core.createAgent({
  name: 'Redacción',
  instructions: 'Redacta según los criterios de la tarea.',
  tools: [],
  candidates: [
    {
      provider: 'gemini', model: 'modelo-autorizado',
      rigor: ['simple', 'medium'], economy: 'free', costRank: 0,
    },
    {
      provider: 'chatgpt', model: 'modelo-del-catalogo',
      rigor: ['simple', 'medium', 'high'], economy: 'included', costRank: 0,
    },
  ],
});
```

Los modelos deben existir en el registro habilitado del core y admitir las herramientas asignadas. `rigor` expresa elegibilidad definida por la aplicación, no una clasificación universal de calidad. `economy` admite `free`, `included`, `metered` o `unknown`; dentro de cada categoría se prefiere el menor `costRank`, y los empates conservan el orden configurado. Las categorías se priorizan en ese orden como política del prototipo. Solo declara `free` si verificaste la modalidad real; `included` consume el plan y no significa ilimitado. `costRank` es una preferencia de la aplicación, no una tarifa calculada ni una comparación automática de cuotas.

Si no se especifican candidatos, se conserva la admisión de modelos habilitados/compatibles del registro de 02, con economía desconocida. Para restringir un agente usa siempre una lista explícita. `selection` por tarea sigue prevaleciendo, pero debe estar en esa lista. Una `selection` indicada al crear el agente también se conserva al orquestarlo; el primer candidato automático no equivale a una elección fija. Para ambas selecciones explícitas, la mejora con otro modelo requiere `allowModelUpgrade: true`. Sin selección fija, se mantiene la elección automática por rigor y economía.

## Crear un orquestador

```javascript
import { createOrchestrator } from 'gorvet-agent-core';
const coordinator = core.createAgent({
  name: 'Coordinador',
  instructions: 'Planifica y evalúa según los criterios; devuelve el JSON solicitado.',
  tools: [],
});
const orchestrator = createOrchestrator({
  core,
  coordinator,
  agents: { redaccion: worker },
  maxCalls: 6,
  timeoutMs: null,
  maxConcurrency: 2,
  maxDepth: 1,
  maxImprovements: 1,
  retry: {
    http: 4, stream: 5, delayMs: 200,
    requestTimeoutMs: 30000,
    streamIdleTimeoutMs: 300000,
  },
});
const result = await orchestrator.run({ input: 'Redacta un aviso breve y claro.' });
```

El coordinador devuelve un plan validado de tareas individuales, paralelas o encadenadas. Determina rigor y criterios; la política de la aplicación aplica elegibilidad y preferencias económicas para elegir el modelo. Se rechazan agentes desconocidos, ciclos, dependencias inexistentes y modelos fuera de permisos antes de ejecutar trabajadores. Solo se envían a cada trabajador su tarea y los resultados de sus dependencias, sin historial de otras ramas.

La delegación tiene un nivel en esta versión: el coordinador encarga trabajo a agentes registrados, que no tienen herramientas para crear otros agentes. `maxDepth:0` impide planes con varias tareas; valores superiores son un techo, no habilitan delegación recursiva. `maxTasks` limita el tamaño del plan (ocho por defecto); no equivale a concurrencia. Cada orquestador comparte su semáforo entre sus ejecuciones; usa una instancia de orquestador por política de concurrencia de aplicación. No hay un semáforo compartido entre aplicaciones independientes.

Operaciones de lectura/escritura sobre el mismo nombre de archivo se serializan dentro de la instancia del core; una colisión de creación falla sin sobrescribir. No se convierte la carpeta en un sandbox frente a procesos externos.

## Camino directo y selección explícita

Cuando la aplicación ya conoce el agente y el rigor, puede evitar el coste de planificar:

```javascript
const result = await orchestrator.run({
  input: 'Redacta un saludo.',
  agent: 'redaccion',
  rigor: 'simple',
});
```

Sin `criteria`, este camino ejecuta solo el trabajador, sin otro agente de planificación ni revisión automática. Con criterios se añade la evaluación del coordinador. Una tarea determinista puede resolverse directamente por código de la aplicación, sin invocar el orquestador ni el modelo.

Para fijar un candidato autorizado:

```javascript
await orchestrator.run({
  input: 'Redacta un aviso.', agent: 'redaccion',
  selection: { provider: 'gemini', model: 'modelo-autorizado' },
  criteria: ['Debe ser breve y mencionar la fecha proporcionada.'],
  allowModelUpgrade: false,
});
```

Si hay selección explícita, `allowModelUpgrade` es falso por defecto. Sin selección explícita es verdadero, siempre dentro de candidatos y presupuestos. Nunca cambia el modelo durante el ciclo activo del Runner; una mejora es una ejecución nueva.

## Calidad, errores y consulta humana

El coordinador clasifica cada resultado completado como `accepted`, `insufficient` o `uncertain`, explicando los criterios. La evaluación es una decisión del modelo, no una garantía objetiva de corrección. Un fallo técnico no activa una mejora de inteligencia.

Una mejora autorizada tiene un intento adicional por defecto. Utiliza otro candidato permitido para ese rigor y recibe el resultado previo y los criterios incumplidos. Se ejecuta **sin herramientas**, para refinar texto sin repetir archivos/acciones. Si necesita acciones nuevas, debe indicarlo; el prototipo no reejecuta herramientas con efectos. Si no hay otro candidato o se agota el límite, devuelve resultado parcial.

Ante ambigüedad devuelve `needs_input` y `questions`, sin iniciar una mejora automáticamente. La aplicación puede proporcionar `onReview(question, { signal })`, cuya respuesta booleana autoriza o rechaza la mejora. La espera puede cancelarse. No existe persistencia ni reanudación automática de esta consulta tras reiniciar el proceso.

Una rama fallida no impide que continúen las independientes; las dependientes quedan `skipped`. La cancelación global o agotamiento de presupuesto detiene todas las ramas. El resultado conserva tareas, resultados individuales, evaluaciones, eventos y uso disponible; no presenta éxito completo si hay fallos o calidad pendiente.

## Presupuesto y recuperación de conexión

`maxCalls` cuenta intentos de inferencia, incluidos los fallidos y los reintentos, antes de contactar al modelo. Incluye planificación, trabajadores, revisión y mejoras. `attempts` no equivale a `usage.requests`: este último cuenta respuestas con consumo normalizado. Un fallo sin métricas incrementa `unreportedAttempts` y mantiene los totales en `null`, incluso si un intento posterior sí reporta uso; las mediciones conocidas siguen disponibles en `usage.calls`. El total no calcula dinero ni cuota restante del plan.

Los reintentos técnicos conservan el mismo modelo y el mismo historial, con espera exponencial de 200 ms a un máximo de cinco segundos por pausa. HTTP permite cuatro reintentos por desconexión/timeout, SSE cinco por interrupción/inactividad, siempre sujetos al presupuesto global restante. No hay cambio de proveedor por fallos técnicos ni reintentos por cuota, permisos, autenticación o cancelación manual. El SDK permanece con reintentos desactivados para no crear capas ocultas. No se repiten herramientas de turnos previos; solo se vuelve a solicitar el turno de modelo fallido.

`timeoutMs:null` desactiva el corte global por duración en el orquestador; no desactiva los timeouts operativos. HTTP/SSE espera hasta 30 segundos por las cabeceras, luego controla cinco minutos sin datos en el stream. El progreso reinicia ese reloj. Las respuestas JSON no streaming y Gemini tienen un tiempo máximo de solicitud configurado de 30 segundos en este perfil. Esos contratos no son idénticos entre proveedores. Los valores se inspiran en la [configuración documentada de Codex](https://learn.chatgpt.com/docs/config-file/config-reference); no reproducen todo el escritorio.

`runTask` directo conserva su timeout anterior de 60 segundos por defecto para compatibilidad. El orquestador lo omite expresamente y aplica el plazo global opcional y los timeouts de transporte. Una cancelación no garantiza detener consumo remoto ya iniciado. Para interrumpir usa `signal` o Ctrl+C en el ejemplo.
