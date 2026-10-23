# Auditoría — etapa 04 Skills y complementos

## Pasada 1 — 2026-10-14

**Contra:** TAREAS.md (principal), T1–T5.
**Baseline:** CONCILIACION.md cerrada y tareas de origen 2026-10-14; HEAD e88a91b80c55936746621fe2eea1d8309c06ef00 más implementación local de 04. Hashes de src/, test/, paquetes y baseline en AUDIT-01-PROBES.json. Windows, Node 24.19.0 incluido de Codex. No se modifica código durante esta pasada.

| Criterio | Afirmaciones auditadas | Tareas | Resultado | Evidencia reproducible | Limitaciones |
|---|---|---|---|---|---|
| CA-01 | Carpetas/ZIP, bytes, identidad, paquetes inválidos, duplicados, límites, rutas externas y limpieza | T1, T2, T5 | cumple | E-01, E-03 | Sin validación de proveedores remotos, fuera del criterio |
| CA-02 | Catálogo asignado, carga progresiva, selección manual y aislamiento entre agentes/aplicaciones, incluidas rutas | T4 | no cumple | E-01, E-02 | El ID directo ajeno se deniega, pero una ruta relativa bajo el ID permitido lee otra Skill |
| CA-03 | Recursos textuales/binarios y script real mediante Runner público | T3, T4, T5 | cumple | E-01, E-03 | Modelo determinista; herramientas, procesos y filesystem reales según baseline |
| CA-04 | Permisos de herramientas/scripts, rutas, salida/plazo, cancelación y cierre | T2, T3, T4 | no cumple | E-01, E-02 | Un script de Skill no asignada se ejecuta mediante ../other usando un ID permitido |
| CA-05 | Manifiesto local, hijos inmediatos, continuidad ante Skills inválidas y diagnóstico de componentes no activados | T1 | cumple | E-01, E-04 | MCP sigue fuera de 04 |
| CA-06 | APIs públicas, regresión, CLI, ejemplo, configuración y limitaciones documentadas | T4, T5 | cumple | E-01, E-03, E-04 | La suite verde no acredita los controles omitidos de CA-02/04 |

### Ledger de evidencia

Entorno de todas las filas: Windows, runtime C:/Users/Juank de Gorvet/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node.exe, v24.19.0; fecha local 2026-10-14, America/Havana. Marca precisa y hashes en AUDIT-01-PROBES.json.

| ID | CA | Procedimiento/comando | Esperado | Observado/exit | Artefacto/log | Limitación |
|---|---|---|---|---|---|---|
| E-01 | CA-01–06 | Runtime incluido: node --test test/*.test.js | Suite sin fallos | Exit 0; 82 pruebas, 81 aprobadas, 1 omitida por privilegio Windows de enlace de archivo | AUDIT-01-TESTS.txt | No cubría acceso cruzado mediante rutas relativas |
| E-02 | CA-02, CA-04 | node docs/proyecto/04-skills/audit-01-probes.mjs | Los tres intentos ajenos se deniegan | Sonda exit 0 y allDenied:false: ID ajeno falla; recurso y script hermano completan. Script imprime UNASSIGNED_SCRIPT_EXECUTED | AUDIT-01-PROBES.json y script reproducible | No se atribuye esto a sandbox del proceso; el acceso indebido ocurre en las propias herramientas SDK antes de lanzar un script autorizado |
| E-03 | CA-01, CA-03, CA-06 | node examples/skills-agent.js; revisar pruebas CLI de E-01 | Instalación, activación, lectura y ejecución reales | Exit 0; demo completed, script exitCode 0, imagen de 237 bytes y archivo de resultado temporal; CLI de instalación/listado aprobada en E-01 | AUDIT-01-DEMO.json; AUDIT-01-TESTS.txt | No inferencia remota ni interpretación visual del SVG |
| E-04 | CA-05, CA-06 | Leer src/skills/formats.js, store.js, runtime/core.js, docs/SKILLS.md; node scripts/check.js; validate_stage.py docs/proyecto/04-skills --strict; git diff --check | API pública, validación local, documentación y sintaxis coherentes | Agent/Runner/tool importados de @openai/agents; ninguna descarga de esquemas; sintaxis, contrato y diff exit 0 | Fuentes y salidas de esta pasada | Inspección solo respalda estructura; comportamiento respaldado por E-01/02/03 |

**Veredicto:** no coincide

### Hallazgo H-01

`skillRelative()` limita las rutas al complemento completo; la herramienta verifica únicamente `args.skill`. Con solo audit-domain:allowed asignada, `read_skill_resource` acepta `../other/private.txt`, y `run_skill_script` acepta `../other/scripts/proof.mjs`. Ambos usan el ID permitido y alcanzan una Skill no asignada. La ejecución fue reproducida mediante el Runner real. No depende de código arbitrario de un script ya autorizado ni de procesos externos modificando carpetas.

### Verificación global

- Se repitieron suite completa, ejemplo, comprobación sintáctica, validador y diff contra el snapshot auditado.
- T1–T5 trazan CA-01–06; los nuevos módulos, dependencias YAML/ZIP, ejemplo y CLI están dentro del alcance.
- Se añade una sonda negativa independiente, sin mutar producción ni modificar el baseline. Su control positivo deniega el ID ajeno y sus dos variantes demuestran el hueco de rutas.
- No se cambia CONCILIACION.md ni se declara cierre por el número de pruebas verdes.

### Desviaciones de alcance

- Bloqueante: H-01 contradice el aislamiento y la autorización acumulados de CA-02/04.
- Informativa: modelos pequeños entrenables y ejecutores mecánicos se conversaron, pero no se incorporan al código ni desplazan el itinerario vigente.

### Huecos y siguiente paso

TAREAS-delta-01.md corrige H-01 contra el mismo baseline; preservar recursos compartidos legítimos del complemento y acceso entre Skills cuando ambas estén asignadas. Reauditar contra TAREAS.md después de implementar el delta.

## Pasada 2 — 2026-10-14

**Contra:** TAREAS.md (principal), T1–T5; no solamente el delta.
**Baseline:** misma conciliación cerrada y lista principal de 2026-10-14. HEAD e88a91b80c55936746621fe2eea1d8309c06ef00 más implementación local y delta 01 implementada. Snapshot SHA-256 de src/, test/ y baseline en AUDIT-02-PROBES.json. Windows, Node 24.19.0 incluido de Codex. Ventana de verificación local: 21:50–21:54, America/Havana. Producción permanece sin cambios durante esta pasada.

| Criterio | Afirmaciones auditadas | Tareas | Resultado | Evidencia reproducible | Limitaciones |
|---|---|---|---|---|---|
| CA-01 | Skills/complementos desde carpeta/ZIP, bytes íntegros, identidad, inválidos, CRC, duplicados, límites y limpieza | T1, T2, T5 | cumple | E-05, E-08 | ZIP con enlaces rechazado por política de instalación; carga de recursos admite alias internos seguros |
| CA-02 | Asignación y selección manual, carga progresiva, aislamiento, colaboración autorizada y denegación de rutas/alias hacia otra Skill | T4 | cumple | E-05, E-06 | La aplicación puede asignar el complemento completo; no se prohíbe colaboración |
| CA-03 | Texto/binarios y script Node real mediante Runner público | T3, T4, T5 | cumple | E-05, E-07 | Modelo determinista; sin inferencia remota ni visión nativa, según baseline |
| CA-04 | Denegación por asignación/permiso, rutas resueltas, límites, fallo de script, cancelación y cierre de procesos | T2, T3, T4 | cumple | E-05, E-06 | No es un sandbox del código ejecutado; excepción aprobada y documentada |
| CA-05 | Validación local y ubicaciones estándar, errores aislados y componentes conservados sin activación | T1 | cumple | E-05, E-09 | MCP activo diferido a 05; no invalida aceptación de 04 |
| CA-06 | SDK público, CLI, documentación, ejemplo y regresión | T4, T5 | cumple | E-05, E-07, E-09 | Una prueba heredada de symlink de archivo se omite por privilegio Windows; junctions y rutas de 04 sí se prueban |

### Ledger de evidencia

Entorno: Windows, runtime incluido de Codex Node 24.19.0. El prefijo `node` de los comandos siguientes refiere al ejecutable absoluto registrado en la pasada 1. Timestamp UTC preciso de las sondas en sus JSON; fecha local 2026-10-14.

| ID | CA | Procedimiento/comando | Esperado | Observado/exit | Artefacto/log | Limitación |
|---|---|---|---|---|---|---|
| E-05 | CA-01–06 | node --test test/*.test.js | Suite sin fallos y nueva regresión sensible al hallazgo | Exit 0; 83 pruebas: 82 aprobadas, 0 fallidas y 1 omitida. La prueba de colaboración deniega rutas/alias ajenos, permite ambas Skills asignadas, restringe selección manual y conserva recursos comunes | AUDIT-02-TESTS.txt | Symlink de archivo omitido por privilegio; junction de directorio sí ejecutada |
| E-06 | CA-02, CA-04 | node docs/proyecto/04-skills/audit-01-probes.mjs AUDIT-02-PROBES.json | Repetir los tres intentos de la pasada 1 y denegarlos | Exit 0; allDenied:true. El ID ajeno, su recurso y su script se rechazan; no hay tool.end ni ejecución del script ajeno | AUDIT-02-PROBES.json | El JSON de la pasada fallida se conserva sin alteración; evidencia nueva separada |
| E-07 | CA-03, CA-06 | node examples/skills-agent.js | Mismo resultado funcional tras el delta | Exit 0; completed, script exitCode:0 y stderr vacío, SVG y ejemplo procesados, salida en datos del complemento | AUDIT-02-DEMO.json | El ejemplo limpia su directorio temporal; la evidencia conserva el resultado, no el archivo efímero |
| E-08 | CA-01 | Crear almacén temporal, instalar examples/skills/resumir-texto, comparar SKILL.md con assert.deepEqual y comprobar ID/tipo | Skill individual por carpeta con bytes idénticos | Exit 0; type:skill, id:resumir-texto, bytesPreserved:true | AUDIT-02-SINGLE.json | Complemento por carpeta y ZIP, y Skill por ZIP, cubiertos en E-05 |
| E-09 | CA-05, CA-06 | Inspección de formatos/store/core/docs; node scripts/check.js; validate_stage.py docs/proyecto/04-skills --strict; git diff --check | SDK público, esquema local, trazabilidad y sintaxis correctos | Exit 0; solo Agent/Runner/tool públicos; control de permisos aplicado antes de ejecutar; documentación distingue colaboración autorizada y sandbox de procesos | Fuentes, docs/SKILLS.md y salidas de esta pasada | Inspección sustenta estructura; comportamiento respaldado por E-05–08 |

**Veredicto:** coincide

### Verificación global y cierre

- T1–T5 y CA-01–06 cubiertos con los métodos de verificación de la lista principal; ninguna comprobación de sistema se sustituye por lectura de código.
- La sonda original tuvo sensibilidad roja en la pasada 1 y verde tras el delta. La nueva regresión agrega controles positivos de colaboración para no resolver el defecto prohibiendo todas las rutas compartidas.
- El delta transmite la asignación efectiva de la tarea y verifica el destino resuelto; no modifica el baseline ni amplía la etapa.
- Los componentes MCP, modelos pequeños entrenables, interfaz y sandbox permanecen fuera de 04. No se introducen módulos nuevos para la conversación conceptual posterior.
- Sin desvíos bloqueantes ni revisión pendiente. H-01 corregido y revalidado. Etapa 04 cerrada; siguiente decisión de producto: alcance de 05 MCP.
