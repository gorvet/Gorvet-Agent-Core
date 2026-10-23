# Verificación de implementación — etapa 04

Fecha de trabajo: 2026-10-14, America/Havana. Estado: implementación verificada, pendiente de auditoría separada contra la lista principal. Este archivo no declara cierre de auditoría.

## Resultado

- Instalación de Skill individual y complemento portable desde carpeta o ZIP, conservando archivos y bytes.
- Validación YAML y Agent Plugins 1.0.0 local, catálogo por aplicación y nombres de Skill bajo su complemento.
- Herramientas públicas del SDK para activación progresiva, recursos UTF-8/binarios y ejecución de scripts, con comprobación de asignación y política de aplicación.
- Node real ejecuta scripts con recursos textuales y binarios; procesos terminan ante exceso de salida, plazo, cancelación y cierre del núcleo.
- API, CLI de instalación/listado y ejemplo funcional documentados en docs/SKILLS.md.

## Evidencia reproducible

| Comando | Resultado | Archivo |
|---|---|---|
| Runtime incluido de Codex: node --test test/*.test.js | 82 pruebas: 81 aprobadas, 0 fallidas, 1 omitida por privilegio de enlace simbólico de archivo en Windows | TESTS-BUNDLED.txt |
| node --test test/skills.test.js, tras últimos ajustes | 9 aprobadas, 0 fallidas; filesystem, ZIP/CRC, scripts, CLI, permisos, rutas y procesos reales | TESTS-SKILLS.txt |
| Runtime incluido: node --test test/runtime.test.js test/orchestrator.test.js, tras últimos ajustes | 29 aprobadas, 0 fallidas; SDK, selección, delegación, cancelación y presupuestos | TESTS-RUNTIME.txt |
| node examples/skills-agent.js | completed; complemento instalado, Skill activada y script con imagen/ejemplo ejecutado mediante Runner | DEMO.json |
| node scripts/check.js | Sintaxis JavaScript válida | salida de ejecución |
| validate_stage.py docs/proyecto/04-skills --strict | Contrato estructural válido | salida de ejecución |
| git diff --check | Sin errores de whitespace | salida de ejecución |

La suite completa se ejecuta con C:/Users/Juank de Gorvet/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node.exe (Node 24.19.0). La primera pasada con C:/Program Files/nodejs/node.exe (24.13.0) produjo 73 aprobadas, 8 fallidas de transporte local y 1 omitida; se conserva en TESTS.txt. El mismo ejecutable del sistema no pudo descargar dependencias por EACCES. Cambiar al runtime incluido resolvió las pruebas de transporte sin modificar proveedores ni OAuth. Tras los dos últimos ajustes de rutas y validación de herramientas se repitieron las 9 pruebas de Skills y las 29 de runtime/orquestación, todas aprobadas.

## Sensibilidad de las pruebas

Las verificaciones inyectan ZIP con escape de ruta, unidad Windows, nombres duplicados, CRC incorrecto y truncado; manifiesto inválido y Skill inválida entre válidas; junction externa; permisos ausentes; salida excesiva; script fallido, bloqueado y cancelado. Se comprueba que los procesos ya no existen y que no queda instalación parcial. Runner es el real; solo se sustituye el modelo por un proveedor determinista, evitando consumo de cuentas.

## Límites declarados

- Scripts con permisos del proceso anfitrión, sin sandbox del sistema operativo; intérpretes y dependencias externos corresponden a cada aplicación.
- Los adaptadores actuales son de texto: los recursos binarios se conservan, leen y procesan desde scripts; no se afirma visión nativa del modelo.
- MCP y extensiones ajenas conservados sin activarlos. MCP pertenece a 05.
- No se hicieron inferencias remotas ni se copiaron complementos de Codex del usuario.
- La columna de conciliación del índice dice «aprobada; ver archivo» porque el validador heredado interpreta cualquier aparición de «cerrada» en la fila como cierre de auditoría. CONCILIACION.md mantiene **Estado: cerrada**, y el estado de trabajo del índice será **auditando**. No se cambia el validador global ni se fabrica AUDIT.md.
