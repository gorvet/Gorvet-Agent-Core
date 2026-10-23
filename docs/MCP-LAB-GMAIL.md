# Laboratorio de desarrollo: servidor Gmail propio

Este ejemplo es opcional y exclusivo del desarrollador. No es el procedimiento de conexión de los usuarios, no es un requisito de instalación y no se necesita para usar servidores MCP existentes. Se conserva para investigar el contrato del servidor y OAuth; no es la integración de correo del producto.



El ejemplo incluye un servidor MCP con `get_profile`, `search_emails` y `read_email`. La lectura devuelve metadatos, cabeceras y fragmento; no descarga adjuntos ni cambia el estado leído. No ofrece herramientas de envío o modificación.

1. Habilita Gmail API en tu proyecto de Google Cloud y configura el consentimiento OAuth.
2. Crea un cliente OAuth de tipo **aplicación de escritorio** y descarga su JSON fuera del repositorio. Si la aplicación está en pruebas, autoriza tu cuenta como usuario de prueba.
3. Ejecuta:

```powershell
npm run dev:gmail:login -- C:/ruta/externa/credentials.json
npm run dev:gmail:demo
```

El inicio de sesión usa `google-auth-library`, PKCE S256, `state` aleatorio y callback en `127.0.0.1`. Solicita únicamente `https://www.googleapis.com/auth/gmail.readonly`. En Windows guarda el refresh token cifrado con DPAPI CurrentUser, fuera del repositorio, en `%LOCALAPPDATA%/GorvetAgentCore/gorvet-gmail-readonly/session.dpapi`. El ejemplo está limitado a Windows por ese almacén. No pegues el JSON ni tokens en el chat. Puedes revocar el acceso desde las conexiones de tu cuenta Google.

`dev:gmail:demo` usa un modelo determinista y consulta realmente el perfil y hasta tres identificadores de la bandeja mediante el servidor MCP. Solo imprime estado y número de llamadas. Los tests con transporte en memoria comprueban el contrato del servidor y el callback OAuth; no demuestran acceso a tu cuenta.

La conexión Gmail de Codex y esta aplicación tienen autorizaciones independientes. Reconectar Gmail en Codex permite probar el conector del chat; ejecutar el ejemplo local requiere su propio cliente OAuth y consentimiento.

Fuentes oficiales: [inicio rápido Gmail con Node.js](https://developers.google.com/workspace/gmail/api/quickstart/nodejs), [OAuth para aplicaciones de escritorio](https://developers.google.com/identity/protocols/oauth2/native-app).
