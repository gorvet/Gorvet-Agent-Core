# Usar el core en otra aplicación

El paquete 0.2.0 conserva `createCore` y añade `createApplicationContext` y `diagnoseCoreConfig`. No incluye una aplicación de correo, integraciones comerciales ni credenciales.

## Construir e instalar una versión local

Desde el repositorio del core:

```powershell
npm ci
npm run package:build
npm run verify:package
```

El primer comando de empaquetado produce `dist/gorvet-agent-core-0.2.0.tgz`. `private: true` se conserva para evitar publicar el paquete por accidente; no impide instalar el tarball local. No se publica nada en npm.

En la carpeta de tu aplicación:

```powershell
npm init -y
npm install C:/ruta/al/core/dist/gorvet-agent-core-0.2.0.tgz
```

Usa archivos `.mjs` o configura `"type": "module"` en el package.json de tu app. La instalación puede necesitar el registro npm para descargar dependencias de producción. El tarball no incorpora node_modules, ejemplos del laboratorio, tests, archivos de trabajo, logs, sesiones ni .env.

El script `verify:package` realiza un `npm pack`, instala el paquete en un directorio temporal externo con scripts de instalación deshabilitados y sin dependencias de desarrollo, ejecuta la app mínima y comprueba el archivo creado. Esa comprobación usa Runner real y un modelo determinista: no envía información a un proveedor de IA. La carpeta temporal se elimina al terminar.

## Ejemplo mínimo independiente

Copia `examples/minimal-app` a la carpeta de un nuevo proyecto, instala allí el tarball y ejecuta `npm start`. El ejemplo importa `gorvet-agent-core` por nombre y no usa rutas al src del repositorio. Genera un archivo con nombre único y muestra estado, resultado, error y consumo disponible. Su modelo es determinista, no un LLM; las métricas no reportadas por proveedores siguen siendo null.

Para usar un proveedor real, cambia la configuración del ejemplo por uno de los adaptadores públicos del core y proporciona sus credenciales desde tu entorno de aplicación.

## Contexto por aplicación

```js
import { createApplicationContext, createGeminiProvider } from 'gorvet-agent-core';

const app = createApplicationContext({ appId: 'mi-aplicacion' });
const config = {
  model: process.env.GEMINI_MODEL,
  modelProvider: createGeminiProvider({ apiKey: process.env.GEMINI_API_KEY }),
  secrets: [process.env.GEMINI_API_KEY].filter(Boolean),
  skills: {},
};
const diagnostic = app.diagnose(config);
if (!diagnostic.ok) {
  console.error(diagnostic.errors);
} else {
  const core = await app.createCore(config);
  try {
    // Crea tus agentes y ejecuta tareas con las APIs existentes.
  } finally {
    await core.close();
  }
}
```

`appId` es obligatorio: minúsculas, números y guiones, empezando por una letra; se rechazan identificadores peligrosos y nombres reservados de Windows. `dataRoot`, si se indica, debe ser absoluto. El contexto no crea carpetas hasta crear un core válido o abrir un almacén de sesión.

Por defecto, dataRoot es `%LOCALAPPDATA%/GorvetAgentCore/apps` en Windows; sin LOCALAPPDATA se usa `~/.local/share/GorvetAgentCore/apps`. Cada app obtiene su subcarpeta por appId. `app.paths` muestra rutas de archivos, logs, paquetes de Skills, datos de scripts y sesiones. No contiene credenciales.

El contexto administra `filesRoot`, `logPath`, `skills.installRoot` y `skills.dataRoot`: no admite sustituirlos desde la configuración de createCore. Las carpetas de referencia de Skills (`skills.roots`) pueden elegirse explícitamente, incluso para compartir paquetes fuente. Los agentes y políticas de herramientas siguen siendo propios de cada core. Para un diseño avanzado con rutas elegidas manualmente, la API `createCore` original permanece disponible.

Copiar el repositorio separa el código, pero no necesariamente una sesión guardada en una carpeta global del usuario. Usa otro appId para otra aplicación. El mismo appId con la misma dataRoot reabre deliberadamente los datos de la misma app. El ejemplo mínimo usa una dataRoot local a su proyecto, para que dos copias de ese ejemplo también tengan carpetas de datos independientes.

Las credenciales de entrada y los adaptadores pertenecen a quien configura la app. El core no lee automáticamente .env de otro proyecto ni copia cuentas globales. Si el desarrollador pasa expresamente el mismo adaptador o almacén a dos apps, está compartiéndolo de forma explícita; el contexto no puede aislar el estado interno de ese objeto externo.

## Sesiones por aplicación y conexión

```js
const session = await app.createSessionStore('servicio');
await session.locked(async ({ load, save }) => {
  const previous = await load();
  // El código de autorización de tu integración decide qué guardar.
  // await save(credentials);
});
```

El almacén conserva el cifrado Windows DPAPI CurrentUser existente y no hace llamadas de autenticación ni inicia sesión automáticamente. Cada appId y connectionId tiene su propio namespace. Reiniciar el mismo contexto permite recuperar su sesión. En otras plataformas la lectura/escritura cifrada continúa sin estar implementada: no se sustituye por texto plano.

Esto es aislamiento de rutas y estado de aplicación, no un sandbox frente a procesos del mismo usuario del sistema. Se rechazan aliases de directorio conocidos, junctions y archivos de registro enlazados al iniciar. No se promete impedir que otro proceso con los mismos permisos modifique rutas mientras la app se ejecuta. Los scripts y servidores MCP deben tener los permisos previstos por el desarrollador.

## Diagnóstico inicial

```js
import { diagnoseCoreConfig } from 'gorvet-agent-core';
const report = diagnoseCoreConfig(configCompletaParaCreateCore);
// { ok: false, errors: [{ code, field, message }] }
```

La API independiente exige los campos de `createCore`, incluido filesRoot. `app.diagnose(config)` añade las rutas del contexto antes de comprobarlos. Los mensajes no incluyen valores de credenciales. Se acumulan los campos básicos inválidos y se comprueban catálogos de proveedores, políticas de Skills y MCP cuando la estructura básica lo permite.

El diagnóstico es estático: no prueba red, cuotas, disponibilidad de modelos, contraseñas ni permisos de escritura del sistema. `app.createCore(config)` rechaza un diagnóstico inválido con `APP_CONFIG_INVALID` y una lista `issues`, antes de crear sus carpetas. También comprueba fuentes de Skills y rutas existentes antes de preparar el filesystem. Un fallo de proveedor durante una tarea sigue apareciendo mediante el resultado y los eventos habituales.

Las llamadas directas a `createCore` conservan sus validaciones y errores anteriores; puedes invocar el diagnóstico primero si quieres un informe estructurado.
