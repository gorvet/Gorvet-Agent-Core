# Gorvet Agent Core

Núcleo modular para construir aplicaciones de agentes de IA con Node.js y OpenAI Agents SDK. Las aplicaciones definen instrucciones, herramientas y políticas; el núcleo ejecuta tareas y coordina agentes con distintos proveedores de modelos.

**Estado:** etapas 01–03 cerradas tras auditoría: agentes con herramientas, Gemini/ChatGPT OAuth, selección por rigor/economía y delegación individual, paralela o encadenada. Demostración real de dos archivos y síntesis completada con seis llamadas; selección explícita por agente/tarea verificada. Skills y MCP pendientes de conciliación detallada. Groq/Ollama siguen preparados y desactivados; su validación remota está pendiente.

- [Especificación y arquitectura](docs/proyecto/ESPECIFICACION.md)
- [Etapas de desarrollo](docs/proyecto/README.md)
- [Instalación, demo y uso del núcleo](docs/USO.md)
- [Orquestación, modelos y límites](docs/ORQUESTACION.md)

Utiliza JavaScript con ES modules y JSDoc, aprobado en la conciliación de 01. Node.js debe ser 22 o superior; el runtime comprobado dispone de Node.js 24.19.0.

```powershell
npm ci
npm test
npm run demo
```

## Ejemplo del funcionamiento previsto

Una aplicación pide crear dos archivos de texto y resumir su contenido. El núcleo valida la configuración, selecciona modelos mediante una política explícita, ejecuta las dos subtareas independientes en paralelo dentro del directorio permitido y devuelve un resultado conjunto con acciones, errores y consumo disponible.

No existe un proveedor principal o alternativo fijo. Un agente puede usar un modelo diferente del de su coordinador.
