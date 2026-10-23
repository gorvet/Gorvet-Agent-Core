# Etapa 04 — Skills y complementos

**Estado:** cerrada
**Spec:** [ESPECIFICACION.md](../ESPECIFICACION.md) §§1, 2, 6, 10, 12.

## Resultado observable

Cada aplicación instala desde carpeta o ZIP, descubre, asigna y usa Skills individuales y complementos completos, incluidos scripts y recursos, mediante las APIs públicas del Agents SDK.

## Dependencias

- **DEP-01 — etapa 03:** cerrada tras auditoría pasada 2; punto de control e88a91b.

## Entra

- Agent Skills: SKILL.md con YAML, instrucciones y todos los archivos adicionales, sin restringir el paquete a texto.
- Agent Plugins 1.0.0: plugin.json portable y descubrimiento de skills/; identidad del complemento como espacio de nombres.
- Carga local e instalación de carpetas o ZIP completos, con validación y sin sobrescritura silenciosa.
- Asignación por agente/aplicación; elección automática entre Skills asignadas y selección manual por tarea. Carga progresiva.
- Recursos textuales y binarios, plantillas, ejemplos e imágenes: conservar bytes y permitir acceso desde herramientas/scripts.
- Scripts mediante intérpretes configurables, argumentos sin shell genérico, cancelación, plazo y salida limitados. La aplicación autoriza esta capacidad y configura el entorno; las instrucciones no amplían permisos.
- Integración con Agent, Runner y tool públicos, preservando proveedores, registros, presupuestos y delegación.
- API, CLI de instalación/listado y ejemplo completo reproducible sin inferencia externa obligatoria.

## No entra

- Interfaz, descargas automáticas, instalación automática de dependencias ni copia de complementos del usuario en Codex.
- MCP activo (etapa 05), hooks o extensiones específicas de otros clientes; conservar archivos y señalar capacidades no activadas.
- Garantizar dependencias de scripts arbitrarios ni un sandbox del sistema operativo.

## Aclaraciones

- **Baseline:** 2026-10-14; cierre autorizado por la petición expresa de implementar en este chat.
- Se mantienen origen local, asignación por agente, activación automática y selección manual acordados anteriormente.
- El usuario amplía la incorporación a ZIP y complementos bajo una identidad común; exige estándares sin conversiones exclusivas de Gorvet.
- La exigencia de usar Skills completas, con scripts, ejemplos y cualquier recurso, sustituye la exclusión anterior de scripts/binarios y resuelve Q-04. No se exige convertir recursos en texto.
- «acaba de implementar» autoriza esta etapa y su integración con el núcleo. El usuario exige la API del SDK; se comprueba @openai/agents 0.20.0 instalada.
- Los límites configurables son operativos, no restricciones del formato estándar. La aplicación configura intérpretes, dependencias y permisos.

## Referencias consultadas

- [Agent Skills](https://agentskills.io/specification), consulta 2026-10-14.
- [Agent Plugins 1.0.0](https://agent-plugins.org/specification), consulta 2026-10-14: manifiesto, ubicaciones y fronteras de fallo.
- API pública y tipos de @openai/agents y @openai/agents-core 0.20.0 instaladas: Agent, Runner, tool y getResponse.

## Criterios de aceptación

- **CA-01 — [condición de salida | invariante acumulado]:** carpeta o ZIP válido → instalación íntegra con mismos bytes, catálogo e identidad por complemento; paquete inválido, duplicado, rutas externas o exceso de límites → rechazo sin instalación parcial; evidencia conductual y sistema.
- **CA-02 — [invariante acumulado | condición de salida]:** agente con Skills asignadas → catálogo limitado a ellas, activación automática mediante herramientas SDK o manual y lectura progresiva; otro agente/aplicación no accede a Skills no asignadas; evidencia sistema.
- **CA-03 — [condición de salida | invariante acumulado]:** Skill con script, ejemplo textual y recurso binario → lectura íntegra y script real que usa los recursos y produce resultado mediante Runner; evidencia sistema.
- **CA-04 — [invariante acumulado | condición de salida]:** rutas externas, permisos ausentes, script no autorizado, exceso de salida, bloqueo o cancelación → error explícito y cierre del proceso; allowed-tools no otorga permisos; evidencia conductual y sistema.
- **CA-05 — [condición de salida | invariante acumulado]:** manifiesto Agent Plugins 1.0.0 → validación local sin red, hijos inmediatos y continuidad ante Skills inválidas; componentes no soportados conservados y señalados sin activación; evidencia conductual.
- **CA-06 — [invariante acumulado | condición de salida]:** Agent/Runner/tool públicos y regresión relevante pasan; API/CLI, ejemplo y documentación describen configuración y límites reales; evidencia estructural y sistema.

## Riesgos y compatibilidad

- Scripts con permisos del proceso anfitrión, habilitados por aplicación; no hay sandbox del sistema operativo.
- Binarios disponibles para herramientas/scripts; un proveedor sin soporte de una modalidad no lo adquiere por una Skill.
- Rutas Windows/ZIP y límites finitos; directorios de confianza no modificados concurrentemente por procesos externos.
- MCP se conserva sin activarlo hasta 05. Manifiestos exclusivos de otros clientes no sustituyen el portable.

## Bloqueos

- Ninguno.

## Preguntas abiertas

- Ninguna.

## Criterio para cerrar conciliación

Cumplido: alcance completo y petición expresa de implementar, dependencia cerrada y criterios trazables.
