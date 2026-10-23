# Herramientas MCP

El núcleo usa las APIs públicas `MCPServerStdio`, `MCPServerStreamableHttp` y `mcpToFunctionTool` de OpenAI Agents SDK. La aplicación configura servidores y herramientas; los agentes reciben solo las herramientas asignadas.

```js
const core = await createCore({
  // Conserva aquí tu configuración de proveedor, modelo y filesRoot.
  ...applicationConfig,
  mcp: { servers: {
    local: {
      type: 'stdio', command: process.execPath,
      args: ['/ruta/servidor-mcp.js'],
      allowedTools: ['search'], timeoutMs: 10000,
      env: { SERVICE_TOKEN: process.env.SERVICE_TOKEN },
    },
    remote: {
      type: 'streamable-http', url: 'https://example.com/mcp',
      headers: { Authorization: `Bearer ${process.env.MCP_TOKEN}` },
      allowedTools: ['lookup'], enabled: true,
    },
  } },
});
try {
  const tools = await core.mcp.connect('local');
  const agent = core.createAgent({
    name: 'Consulta', instructions: 'Usa search para consultar.',
    tools: tools.map((item) => item.name),
  });
  const result = await core.runTask(agent, { input: 'Busca el registro.' });
} finally { await core.close(); }
```

`allowedTools` es obligatoria; una lista vacía no concede herramientas. No se conecta nada al crear el núcleo. `connect(id)` descubre herramientas y exige que existan todas las configuradas. Devuelve `{server, tool, name}`: usa el `name` generado para asignarlas, porque incorpora el servidor y un hash para evitar colisiones. Un servidor deshabilitado o ausente se rechaza. La configuración se copia al crear el núcleo.

`listServers()` devuelve estado y transporte; `listTools()` devuelve las herramientas conectadas. No incluyen entorno ni cabeceras. `disconnect(id)` cierra su transporte; las tareas con referencias anteriores fallan explícitamente mientras esté desconectado. Se puede reconectar por decisión de la aplicación. `close()` cierra todos los transportes. Una tarea puede reducir `tools`, nunca ampliar las de su agente.

Los errores MCP, `isError`, argumentos rechazados por el servidor y tiempos agotados producen una tarea fallida. Los esquemas se convierten mediante el SDK; la validación de argumentos JSON Schema corresponde al servidor. No se reintentan llamadas desde el registro del núcleo. La señal de la tarea se pasa al SDK para cancelar la petición. Un servidor externo podría continuar una acción tras la cancelación: la señal no revierte efectos remotos.

Los eventos MCP registran inicio, fin y error, sin argumentos ni respuestas del servidor. La salida final de la tarea conserva la política general del núcleo y puede incluir contenido del correo si el agente lo devuelve. Se redactan los valores configurados en `env`, `headers`, la URL y los secretos explícitos. El stderr del proceso depende del transporte del SDK y del propio servidor; este debe evitar imprimir credenciales. stdio hereda el entorno básico del SDK y las variables explícitas; no hereda automáticamente las claves del proveedor.

Los servidores configurados son de confianza: MCP no es un sandbox. No se importan servidores ni sesiones de Codex. Esta etapa admite herramientas; resources, prompts, SSE y autenticación interactiva HTTP genérica quedan fuera. La compatibilidad multimedia depende del adaptador de modelo; los adaptadores de texto actuales no convierten imágenes MCP en visión nativa.

## Demostración local

Con dependencias de desarrollo instaladas:

```powershell
npm run mcp:demo
```

Usa Runner real, servidor MCP real en otro proceso y un modelo determinista. No consulta un LLM ni consume sus tokens. Las pruebas cubren además Streamable HTTP, permisos, errores y cancelación.

## Conexión en una aplicación consumidora

El flujo previsto es **Conectar Gmail → autorizar la cuenta en el proveedor → volver a la aplicación → Conectado o error accionable**. El usuario no configura Google Cloud, no crea servidores MCP y no descarga ni introduce un JSON OAuth.

El desarrollador o el operador del servicio prepara una integración existente y compatible, el registro OAuth, los permisos y el almacenamiento de la sesión. Un servicio MCP puede estar alojado o venir incluido en la aplicación; su operación no debe trasladarse al usuario final. Que el core soporte MCP no crea automáticamente una integración Gmail ni le da acceso a los conectores privados de Codex.

La configuración de servidores mostrada arriba es API para desarrolladores. Los comandos del [laboratorio Gmail](MCP-LAB-GMAIL.md) son pruebas opcionales del desarrollador, no instrucciones para consumidores.

## Estado comprobado

- Implementados y probados: stdio, Streamable HTTP, descubrimiento, permisos por aplicación/agente/tarea, cancelación, errores y cierre mediante el SDK público.
- El conector Gmail de este chat funciona; no demuestra una conexión Gmail desde el core.
- La sesión del laboratorio local se autorizó. Su consulta falló con Gmail API deshabilitada; se conserva como resultado histórico, no como requisito que el consumidor deba resolver.
- Pendientes: seleccionar y validar un servicio MCP de correo existente para la aplicación, integrar su autorización y retorno, y auditar la etapa 05. No se ha implementado aún una pantalla Conectar Gmail ni una sesión OAuth HTTP genérica en el core.

No hay un endpoint Gmail universal implícito en MCP. El proveedor debe ofrecer un endpoint y un mecanismo de autorización compatibles con la aplicación; se verifican antes de incorporarlo.


## Prioridad actual: core para desarrolladores

Se priorizan las APIs reutilizables del core para aplicaciones propias y de otros desarrolladores. Cada desarrollador aporta la configuración de sus servicios. La experiencia Conectar Gmail para un producto distribuido describe un objetivo posterior, no una entrega de este ciclo. No se requiere contratar Pipedream ni otro intermediario. El laboratorio Gmail conserva sus limitaciones y su validación real pendiente.


Decisión vigente: Gmail es opcional y no condiciona el cierre del core MCP. Las aplicaciones eligen sus integraciones; la validación del core usa servidores MCP genéricos reales. El laboratorio de correo no se declara terminado.


Estado de cierre: etapa 05 auditada, pasada 2 coincide. El registro protege tanto la cabecera Authorization/Proxy-Authorization completa como su token Bearer aislado. Suite de auditoría: 93 aprobadas y una omisión histórica de privilegios Windows. Gmail permanece opcional; no se promete una UI ni OAuth HTTP interactivo genérico.
