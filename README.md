# Gorvet Agent Core

Núcleo modular para construir aplicaciones de agentes de IA con Node.js y OpenAI Agents SDK. Las aplicaciones definen instrucciones, herramientas y políticas; el núcleo ejecuta tareas y coordina agentes con distintos proveedores de modelos.

**Estado:** etapa 01 cerrada tras auditoría y corrección del registro de consumo en errores. Prueba real con Gemini gratuita verificada. Las siguientes etapas siguen en borrador.

- [Especificación y arquitectura](docs/proyecto/ESPECIFICACION.md)
- [Etapas de desarrollo](docs/proyecto/README.md)
- [Instalación, demo y uso del núcleo](docs/USO.md)

Utiliza JavaScript con ES modules y JSDoc, aprobado en la conciliación de 01. Node.js debe ser 22 o superior; el entorno actual dispone de Node.js 24.13.0.

```powershell
npm ci
npm test
npm run demo
```

## Ejemplo del funcionamiento previsto

Una aplicación pide crear dos archivos de texto y resumir su contenido. El núcleo valida la configuración, selecciona modelos mediante una política explícita, ejecuta las dos subtareas independientes en paralelo dentro del directorio permitido y devuelve un resultado conjunto con acciones, errores y consumo disponible.

No existe un proveedor principal o alternativo fijo. Un agente puede usar un modelo diferente del de su coordinador.
