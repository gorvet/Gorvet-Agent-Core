# Uso de la etapa 01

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
- `createAgent({ name, instructions, tools })` devuelve un identificador de agente de esa instancia. La lista de herramientas empieza vacía.
- `runTask(agent, { input, signal })` devuelve `completed` o `failed`, resultado/error, acciones y consumo reportado. Errores de configuración o agente ajeno se lanzan antes de la ejecución.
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

Las pruebas con fixtures y Runner verifican la traducción, pero no prueban compatibilidad real con todos los modelos Gemini. El 2026-10-14 se verificó `gemini-3.5-flash-lite` con la cuenta gratuita confirmada por el usuario: tres solicitudes completaron creación y lectura, con salida exacta y 1318 tokens totales reportados. Otros modelos y capacidades siguen sin verificar. No se incorporan todavía Groq, Ollama, selección de modelos, subagentes, OAuth, Skills, MCP ni interfaz.

Fuentes oficiales: [proveedores del Agents SDK](https://openai.github.io/openai-agents-js/guides/models/), [herramientas de Gemini](https://ai.google.dev/gemini-api/docs/function-calling) y [SDK de Google](https://github.com/googleapis/js-genai).
