# Skills y complementos

Gorvet usa [Agent Skills](https://agentskills.io/specification) y [Agent Plugins 1.0.0](https://agent-plugins.org/specification). Los paquetes se usan directamente; no hay un formato exclusivo de Gorvet. La implementación utiliza `Agent`, `Runner` y `tool` públicos de `@openai/agents` 0.20.0.

Una Skill contiene `SKILL.md` con metadatos YAML y todos los archivos que necesite. Un complemento portable contiene `plugin.json` en la raíz y sus Skills en `skills/<nombre>/SKILL.md`:

```text
mi-complemento/
  plugin.json
  skills/
    procesar/
      SKILL.md
      scripts/
      references/
      assets/
```

```json
{
  "$schema": "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
  "name": "mi-complemento",
  "version": "1.0.0"
}
```

## Instalación y carga

```powershell
npm run skills:install -- ./workspaces/paquetes ./mi-complemento.zip
npm run skills:list -- ./workspaces/paquetes
npm run skills:demo
```

El origen de instalación puede ser una carpeta o ZIP. El ZIP puede contener el paquete en la raíz o una única carpeta que lo envuelva. Se copian todos los archivos, incluidos scripts, ejemplos, imágenes y plantillas, conservando sus bytes. No se sobrescriben paquetes existentes. Un error de validación/extracción elimina la instalación temporal. Los enlaces se rechazan al instalar; la carga desde carpetas permite rutas resueltas dentro del paquete, nunca fuera.

También se pueden añadir paquetes manualmente en `installRoot/skills/<nombre>` y `installRoot/plugins/<nombre>` y llamar a `refresh()`. `roots` acepta carpetas de paquetes individuales o carpetas que contienen paquetes como hijos inmediatos. La carga no ejecuta ningún archivo del paquete.

```js
const core = await createCore({
  // Mantén la configuración habitual de proveedor/modelo y filesRoot.
  ...configuracionDeAplicacion,
  skills: {
    roots: ['./mis-skills', './mis-complementos'],
    installRoot: './workspaces/paquetes',
    scripts: {
      enabled: true,
      interpreters: { '.py': ['python'], '.ps1': ['pwsh', '-NoProfile', '-File'] },
      env: { MI_CONFIGURACION: 'valor' },
    },
  },
});

await core.skills.install('./paquete.zip');
console.log(core.skills.list(), core.skills.diagnostics());

const agente = core.createAgent({
  name: 'Procesador',
  instructions: 'Usa las Skills pertinentes para resolver la tarea.',
  plugins: ['mi-complemento'],
  skills: [], // También acepta Skills individuales o IDs complemento:skill.
  tools: ['run_skill_script'],
});

// Elección automática entre las Skills asignadas.
await core.runTask(agente, { input: 'Procesa los recursos.' });
// Selección explícita; carga las instrucciones antes de la primera inferencia.
await core.runTask(agente, { input: 'Procesa los recursos.', skills: ['mi-complemento:procesar'] });
await core.close();
```

`createSkillStore()` permite usar instalación, catálogo y recursos sin crear un agente. Métodos: `install`, `refresh`, `list`, `listPackages`, `diagnostics`, `describe`, `expand`, `activate`, `listResources`, `readResource` y `runScript`. Cada instancia mantiene su catálogo; no existe un registro global compartido.

## Uso de recursos y scripts

Al asignar Skills se añaden las herramientas SDK `activate_skill`, `list_skill_resources` y `read_skill_resource`. El modelo recibe inicialmente nombre/descripción y carga las instrucciones y recursos cuando los necesita. Cada llamada verifica la asignación del agente/tarea. `allowed-tools` del YAML se conserva, pero no concede permisos.

Los recursos se devuelven como UTF-8 o base64, junto con su ruta local. Se pueden leer recursos compartidos dentro del complemento mediante rutas relativas como `../../assets/plantilla.docx`. No se decodifican ni pierden los bytes originales. Los scripts pueden abrirlos con las librerías que necesiten. Los adaptadores de modelos actuales siguen siendo de texto: devolver una imagen en base64 no equivale a que el modelo la vea. El script puede procesarla; la visión del proveedor requiere un adaptador que soporte esa modalidad.

Las Skills pueden colaborar: al asignar el complemento completo se asignan todas sus Skills. Una ruta hacia archivos o scripts de otra Skill requiere que esta también esté asignada a la tarea. La comprobación usa el destino resuelto, incluidos alias mediante enlaces. Los recursos comunes de la raíz del complemento siguen disponibles. En llamadas directas al almacén, `readResource` y `runScript` usan por defecto solo la Skill indicada; el parámetro opcional `authorizedSkills` permite que la aplicación indique explícitamente otras Skills del mismo paquete. Esta política limita las herramientas de Gorvet y no convierte los scripts ejecutados en procesos aislados.

Para ejecutar scripts, la aplicación habilita `scripts.enabled` y asigna `run_skill_script` al agente. Intérpretes predeterminados: Node para `.js`, `.mjs`, `.cjs`; `python` para `.py`; `bash` para `.sh`; `pwsh -NoProfile -File` para `.ps1`. Se pueden configurar extensiones y ejecutables adicionales. Las dependencias e intérpretes deben estar instalados por la aplicación. No se instala nada automáticamente.

El proceso usa el directorio de la Skill como `cwd`. Recibe `SKILL_ROOT`, `PLUGIN_ROOT` y `PLUGIN_DATA`; este último apunta a datos persistentes de su paquete, separados del código instalado. Por defecto se conservan únicamente variables esenciales del sistema y búsqueda de ejecutables; las credenciales del proveedor no se heredan. `scripts.env` permite añadir las variables que autorice la aplicación. Los argumentos se pasan como una lista, con `shell: false`. Los scripts de una instancia se serializan para evitar escritura concurrente accidental. Cancelación, timeout y cierre del núcleo terminan los procesos activos.

Un script es código local con los permisos del proceso anfitrión: estas comprobaciones no constituyen un sandbox del sistema operativo. Las rutas y argumentos que procese el propio script dependen de su código. Para aislamiento del sistema operativo, la aplicación debe aportar un contenedor o entorno restringido.

## Límites y compatibilidad

Todos los límites se configuran mediante `skills.limits`. Son valores operativos de Gorvet, no restricciones adicionales del formato del estándar.

| Opción | Valor inicial |
|---|---|
| maxResourceBytes | 4 MiB por lectura |
| maxPackageBytes | 256 MiB extraídos/copiados |
| maxArchiveBytes | 64 MiB de ZIP |
| maxFiles | 10 000 entradas |
| scriptTimeoutMs | 60 000 ms |
| maxOutputBytes | 1 MiB de stdout + stderr |

La validación del manifiesto es local, sin descargar esquemas. Se ignoran campos desconocidos con diagnóstico, se aíslan las Skills inválidas de un complemento y solo se descubren hijos inmediatos de `skills/`. La validación de un paquete no ejecuta sus scripts. Paquetes que requieren versiones no soportadas se rechazan con error.

Se conservan los componentes MCP y extensiones de otros clientes; sus capacidades no se activan. MCP en ejecución pertenece a la etapa 05. No se interpreta `.codex-plugin/plugin.json` o `.claude-plugin/plugin.json` como sustituto del manifiesto portable `plugin.json`.

Las pruebas usan filesystem y procesos Node reales y el Runner real con un modelo determinista. No se presenta esa prueba como inferencia real de Gemini/ChatGPT ni como compatibilidad con todos los intérpretes externos.
