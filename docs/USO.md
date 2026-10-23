# Uso de Gorvet Agent Core

Para instalar un tarball en otra aplicación y separar sus datos y sesiones, consulta [Reutilización del core](REUTILIZACION.md).

La selección automática, delegación, presupuestos y recuperación de conexión de 03 se describen en [Orquestación](ORQUESTACION.md). Las llamadas directas de esta guía conservan el comportamiento de 01/02, sin reintentos automáticos.

## Preparación

Requiere Node.js 22 o superior. Instala las versiones fijadas en el lockfile:

```powershell
npm ci
npm test
npm run check
```

## Demo sin inferencia

```powershell
npm run demo
```

El ejemplo usa un modelo determinista de prueba con el Runner real del Agents SDK. Crea un archivo con nombre único y lo lee mediante las herramientas. No valida el servicio de Gemini ni consume tokens. Los tokens no reportados se muestran como `null`.

## Gemini real

```powershell
Copy-Item .env.example .env
```

Edita `.env` localmente para añadir `GEMINI_API_KEY` y `GEMINI_MODEL`. No compartas la clave en el chat. El archivo está excluido de Git. El modelo debe estar disponible en tu cuenta y admitir herramientas.

El archivo local `.env` ya está preparado para editarlo. `npm run example` lo carga automáticamente. Las variables ya definidas en el entorno tienen prioridad sobre el archivo.

```powershell
npm run example
```

Se generan archivos en `workspaces/text-agent` y eventos JSONL en `logs/text-agent.jsonl`, salvo que configures otras rutas. El proceso devuelve código 1 si la tarea falla, si no ejecuta ambas herramientas o si la salida no coincide con el texto leído. Cada ejecución usa un archivo distinto para respetar la prohibición de sobrescritura.

Este ejemplo envía instrucciones y resultados de herramientas a Gemini. Una aplicación debe elegir su carpeta de trabajo y qué herramientas concede a cada agente.

## Consumir el núcleo desde una aplicación

```javascript
import { createCore } from 'gorvet-agent-core';

const core = await createCore({
  model: process.env.GEMINI_MODEL,
  apiKey: process.env.GEMINI_API_KEY,
  filesRoot: './mi-aplicacion/archivos',
  logPath: './mi-aplicacion/eventos.jsonl',
  maxTurns: 8,
  timeoutMs: 60000,
});

try {
  const agent = core.createAgent({
    name: 'Documentos',
    instructions: 'Crea y lee archivos únicamente con las herramientas asignadas.',
    tools: ['create_text_file', 'read_text_file'],
  });
  const result = await core.runTask(agent, {
    input: 'Crea saludo.txt con el texto Hola y después léelo.',
  });
  console.log(result.status, result.output ?? result.error);
} finally {
  await core.close();
}
```

El paquete todavía es privado y local; el import por nombre funciona dentro de este proyecto o tras instalarlo desde su ruta local. Publicar en npm no pertenece a esta etapa.

Cada `createCore` conserva sus propios agentes, configuración y eventos. Un agente de otra instancia se rechaza. Las aplicaciones deben asignar raíces distintas: apuntar deliberadamente dos instancias a la misma carpeta permite compartir esos archivos. No existe comunicación ni memoria compartida automática entre aplicaciones.

## Contrato disponible

- `createCore(config)` inicializa la carpeta, el proveedor y el destino de eventos.
- `createAgent({ name, instructions, tools, selection, modelSettings })` devuelve un identificador de agente de esa instancia. La lista de herramientas empieza vacía.
- `runTask(agent, { input, signal, selection })` devuelve `completed` o `failed`, resultado/error, acciones y consumo reportado. La selección de tarea puede sustituir la del agente. Errores de configuración o agente ajeno se lanzan antes de la ejecución.
- `listProviders()` devuelve habilitación, modelos/capacidades declarados y estado de validación. El estado es informativo: una declaración no demuestra compatibilidad real.
- `close()` cancela tareas activas y espera a que se escriban los eventos.
- `createGeminiProvider({ apiKey, client })` implementa `ModelProvider`; el cliente inyectable permite pruebas del adaptador sin red.

El consumo público conserva campos desconocidos como `null`. El SDK necesita valores numéricos internamente y normaliza algunos a cero; esos valores no se presentan como medición del proveedor. No se calculan importes monetarios.

Cuando Gemini devuelve una respuesta que resulta incompleta, bloqueada o inválida, la tarea falla y conserva las métricas que el proveedor haya reportado. Si faltan, siguen siendo `null`. Las solicitudes contabilizadas corresponden a respuestas recibidas, incluidas esas respuestas fallidas; un fallo de transporte sin respuesta no demuestra consumo y no se estima.

## Seguridad y límites

Solo archivos `.txt` UTF-8, máximo 64 KiB y creación exclusiva. Los subdirectorios deben existir. Se rechazan rutas que escapan, nombres reservados de Windows, alternate data streams, enlaces y archivos especiales. Se comprueban junctions y hardlinks. No se conceden shell ni ejecución de código generado.

La carpeta debe estar bajo control de la aplicación. Esta protección no es un sandbox del sistema operativo y no cubre modificaciones hostiles de rutas realizadas simultáneamente por procesos externos. Una escritura interrumpida puede dejar un archivo parcial; nunca se reintenta automáticamente.

Los logs incluyen resultados limitados a 2048 caracteres por cadena y redactan credenciales conocidas y campos sensibles. Evita conceder acceso a archivos confidenciales si no quieres transmitirlos al proveedor. Puedes usar `secrets` para indicar valores adicionales que deben redactarse y `onEvent` para recibir eventos saneados.

Las solicitudes no se reintentan automáticamente. La cancelación se transmite al transporte y las herramientas; un proveedor externo que ignore señales puede seguir consumiendo recursos después del timeout. Los eventos pueden faltar si falla el disco o el callback de registro: el error del destino se propaga.

## Compatibilidad comprobada y pendiente

Versiones iniciales: `@openai/agents` 0.20.0, `@google/genai` 2.29.1 y Zod 4.6.7. El lockfile fija las dependencias. Se usa proveedor personalizado por Runner, sin inferencia ni exportación de trazas a OpenAI.

El adaptador Gemini admite texto, instrucciones, funciones locales, `temperature`, `topP`, `maxTokens` y `toolChoice`. Conserva los turnos nativos y sus firmas en los metadatos del historial, sin registrarlas. Rechaza salida estructurada, contenido multimedia, handoffs, herramientas hospedadas, estado remoto y opciones no admitidas. Una respuesta bloqueada o incompleta es un fallo explícito.

Las pruebas con fixtures y Runner verifican la traducción, pero no prueban compatibilidad real con todos los modelos Gemini. El 2026-10-14 se verificó `gemini-3.5-flash-lite` con la cuenta gratuita confirmada por el usuario. En la regresión de 02, tres solicitudes completaron creación y lectura, con salida exacta y 1285 tokens totales reportados. Otros modelos y capacidades siguen sin verificar. Subagentes, selección automática, Skills, MCP e interfaz pertenecen a etapas posteriores.

Fuentes oficiales: [proveedores del Agents SDK](https://openai.github.io/openai-agents-js/guides/models/), [herramientas de Gemini](https://ai.google.dev/gemini-api/docs/function-calling) y [SDK de Google](https://github.com/googleapis/js-genai).

## Selección explícita entre proveedores

La configuración anterior sigue funcionando. Para varios proveedores se usa un registro por aplicación:

```javascript
import { createCore, createGeminiProvider } from 'gorvet-agent-core';
const core = await createCore({
  providers: {
    gemini: {
      enabled: true,
      adapter: createGeminiProvider({ apiKey: process.env.GEMINI_API_KEY }),
      models: { [process.env.GEMINI_MODEL]: { text: true, tools: true } },
      validation: 'pending',
    },
    groq: { enabled: false, validation: 'simulated' },
    ollama: { enabled: false, validation: 'simulated' },
  },
  defaultModel: { provider: 'gemini', model: process.env.GEMINI_MODEL },
  filesRoot: './mi-app/archivos',
  secrets: [process.env.GEMINI_API_KEY],
});
try {
  const agent = core.createAgent({ name: 'Redacción', instructions: 'Responde en español.' });
  const result = await core.runTask(agent, {
    input: 'Redacta un saludo.',
    selection: { provider: 'gemini', model: process.env.GEMINI_MODEL },
  });
  console.log(result.output ?? result.error);
} finally { await core.close(); }
```

Solo se aceptan modelos inscritos con las capacidades requeridas. Desconocidos, desactivados y capacidades insuficientes se rechazan antes de contactar al proveedor. No hay fallback, rotación ni elección automática. Usa `secrets` para las credenciales de adaptadores inyectados. Un modelo inscrito no garantiza cuota ni precio gratuito.

El ejemplo usa `GORVET_PROVIDER` y el modelo de ese proveedor (`GEMINI_MODEL`, `CHATGPT_MODEL`, `GROQ_MODEL` u `OLLAMA_MODEL`). `GORVET_MODEL` puede seleccionar otro modelo de la lista autorizada. Las listas opcionales `GEMINI_MODELS`, `CHATGPT_MODELS`, `GROQ_MODELS` y `OLLAMA_MODELS` admiten nombres separados por comas; si no existen, se autoriza solo el modelo individual.

`npm run gemini:models` consulta el catálogo con la clave local. La cuota gratuita depende del proyecto y modelo; se comprueba en Google AI Studio y en la [tabla de precios oficial](https://ai.google.dev/gemini-api/docs/pricing). No activa facturación ni registra automáticamente candidatos nuevos.

## ChatGPT mediante OAuth oficial

Disponible para una aplicación personal en Windows. No usa una API key de OpenAI ni sesiones de Codex. El inicio de sesión abre el navegador del sistema y necesita aprobación humana:

```powershell
npm run chatgpt:login
npm run chatgpt:status
npm run chatgpt:models
```

Elige un `model` del catálogo devuelto y configura `.env`:

```dotenv
CHATGPT_ENABLED=true
CHATGPT_MODEL=slug-del-catalogo
CHATGPT_REASONING_EFFORT=low
GORVET_PROVIDER=chatgpt
```

Después ejecuta `npm run example`. La cuenta debe conceder `resource.invoke` y `chatgpt.tokens.use.direct`. Se aceptan cuentas Free o Plus según sus permisos efectivos; la identidad sola no autoriza inferencia. La disponibilidad, cuota y modelos dependen de la cuenta y de las restricciones vigentes. Los límites de uso pueden llegar después de empezar el stream y se consideran fallo. No se compra uso adicional automáticamente.

En este PC ya quedó configurada la sesión y `CHATGPT_MODEL=gpt-6-luna`. El ejemplo conserva Gemini como selección inicial. Para probar ChatGPT sin editar la clave ni el archivo:

```powershell
$env:GORVET_PROVIDER='chatgpt'
npm run example
Remove-Item Env:GORVET_PROVIDER
```

Las tareas usan cuota del plan autorizado. No se presume uso ilimitado ni un contador separado de Codex/Work: la documentación consultada no identifica inequívocamente ese reparto. Consulta [Gestionar uso](https://chatgpt.com/settings/usage) para los límites efectivos de la cuenta y la aplicación.

La sesión se cifra con DPAPI CurrentUser en `%LOCALAPPDATA%\GorvetAgentCore\gorvet-text-agent\session.dpapi`, fuera del repositorio. `GORVET_APP_ID` separa sesiones de distintas aplicaciones. Conserva un host ID estable; el refresh rotatorio se serializa mediante un bloqueo de archivo entre procesos. DPAPI protege el archivo frente a otras cuentas de Windows y lectura en disco; un proceso malicioso bajo tu misma cuenta puede acceder a sus credenciales. No es una protección frente al compromiso de tu usuario.

```powershell
npm run chatgpt:logout
```

La desconexión retira tokens locales e intenta revocarlos oficialmente. Si no puede confirmar la revocación remota, lo informa y debes revisar las aplicaciones conectadas en ChatGPT. Conserva el registro de cliente y host para reautorización. Para cambiar de cuenta, primero desconecta y luego ejecuta `npm run chatgpt:login -- --new-account`. Solo hay una cuenta activa por aplicación.

Si un proceso termina abruptamente y deja `session.lock`, verifica que el PID registrado ya no esté ejecutándose antes de retirar ese archivo. No borres `session.dpapi` ni el bloqueo de un proceso activo. El bloqueo falla explícitamente tras 30 segundos; no se fuerza su retirada.

El adaptador consume SSE internamente y entrega una respuesta final al Runner. Usa exclusivamente `https://api.openai.com/v1/responses`, OAuth Bearer, `store:false`, `stream:true`, historial explícito y funciones bajo el namespace `gorvet`. Solo `response.completed` acredita éxito. Admite `modelSettings: { reasoning: { effort: 'low' } }` explícito; si se omite, decide el valor predeterminado del modelo. El ejemplo lo obtiene de `CHATGPT_REASONING_EFFORT=low`. Otras opciones de razonamiento se rechazan en esta etapa. No expone todavía streaming público. Rechaza `temperature`, `topP`, `maxTokens`, estado remoto, herramientas hospedadas, multimedia y opciones ajenas al contrato.

En la validación real, el transporte omitió `Content-Type` y el evento terminal no repitió los elementos de salida. El parser admite una cabecera ausente si el cuerpo contiene framing SSE válido; conserva los elementos `response.output_item.done` y exige igualmente `response.completed`. Una cabecera incompatible, deltas aislados o un stream cortado fallan. La ejecución final de `gpt-6-luna` completó tres solicitudes y reportó 1075 tokens; los intentos de diagnóstico anteriores se conservan en la evidencia y no están incluidos en esa cifra.

Fuentes oficiales consultadas el 2026-10-14: [registro e inicio de sesión](https://developers.openai.com/siwc/token-sharing-open-source/sign-in), [sesiones y revocación](https://developers.openai.com/siwc/token-sharing-open-source/profiles-and-sessions), [modelos e inferencia](https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference) y [limitaciones](https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations).

## Groq y Ollama preparados

Permanecen desactivados mientras `GROQ_ENABLED=false` y `OLLAMA_ENABLED=false`. No se inicializan sus adaptadores ni se contactan sus servicios desde el ejemplo. Solo actívalos cuando tengas acceso y hayas elegido un modelo que admita herramientas.

Groq requiere `GROQ_API_KEY`, `GROQ_MODEL` y activación explícita. El adaptador usa su endpoint fijo de Chat Completions con texto y funciones. Admite `temperature`, `topP`, `maxTokens` y `toolChoice`, sujeto al modelo y a las [limitaciones de Groq](https://console.groq.com/docs/tool-use/overview).

Ollama requiere `OLLAMA_BASE_URL`, `OLLAMA_MODEL` y activación explícita; `OLLAMA_API_KEY` es opcional según el servidor. Usa el contrato nativo `/api/chat`. Exige HTTPS para servidores remotos; admite HTTP solo en loopback. Admite texto, herramientas y opciones de muestreo básicas; rechaza `toolChoice` y no presupone soporte de herramientas en todos los modelos. Véase [contrato oficial de Ollama](https://docs.ollama.com/api/chat).

Ambos completan las pruebas de contrato con servidores locales, pero siguen **pendientes de validación contra servicios reales**. Esto no demuestra cuotas gratuitas, autenticación de un servidor remoto ni compatibilidad con cualquier modelo o versión.

El usuario solicitó candidatos Luna o Sol con razonamiento bajo. [GPT-6.1-Sol admite low](https://developers.openai.com/api/docs/models/gpt-6.1-sol); el soporte se verificó con fixtures. La prueba real registrada de Luna se ejecutó con su razonamiento predeterminado. No se equiparan precios API con cuotas del plan ni se afirma qué modelo consume menos cuota sin datos de la cuenta.
