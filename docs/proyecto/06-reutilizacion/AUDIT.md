# Auditoría — etapa 06 reutilización

## Pasada 1 — 2026-10-15

**Contra:** TAREAS.md (principal implementada).
**Baseline:** CONCILIACION.md cerrada 2026-10-15, origen de tareas 2026-10-15. Working tree sobre e88a91b80c55936746621fe2eea1d8309c06ef00, versión 0.2.0; snapshot en AUDIT-01-SNAPSHOT.json. Windows, Node.js 24.19.0 del runtime de Codex, npm mediante su CLI local. No se modificó la implementación durante esta pasada.

| Criterio | Afirmaciones auditadas | Tareas | Resultado | Evidencia reproducible | Limitaciones |
|---|---|---|---|---|---|
| CA-01 | Tarball versionado, lista explícita de archivos, instalación externa por nombre, sin usar src del checkout ni archivos privados | T3, T4 | cumple | E-01, E-02, E-05 | Instalación local, no publicación npm. Dependencias de producción se obtienen del registro/cache npm. |
| CA-02 | Dos appId separan configuración, archivos, Skills, logs y sesiones; reinicio persiste; rutas e identidades peligrosas rechazadas | T2, T4 | cumple | E-01, E-03, E-04 | Namespace de aplicación, no sandbox frente a procesos del mismo usuario. DPAPI se verifica en Windows. |
| CA-03 | Errores estructurados sin valores privados ni inferencia; configuración inválida rechazada antes de crear carpetas de trabajo | T1, T2, T4 | cumple | E-01, E-03, E-04 | El diagnóstico estático no verifica red, cuotas, validez de credenciales ni permisos futuros. Fuentes de Skills y rutas existentes se comprueban en createCore. |
| CA-04 | Aplicación independiente ejecuta Runner/herramientas reales, devuelve resultado y consumo disponible; regresión sin fallos | T3, T4 | cumple | E-01, E-02, E-05 | Modelo determinista. Métricas no reportadas permanecen null; no se valida inferencia remota. |

### Ledger de evidencia

NODE = C:/Users/Juank de Gorvet/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node.exe. NPMCLI = C:/Program Files/nodejs/node_modules/npm/bin/npm-cli.js. Todos los comandos desde la raíz del repositorio salvo los procesos de instalación y ejecución que el verificador sitúa en un directorio temporal externo.

| ID | CA | Procedimiento/comando | Esperado | Observado/exit | Entorno y timestamp | Artefacto/log | Limitación |
|---|---|---|---|---|---|---|---|
| E-01 | CA-01–04 | NODE --test test/*.test.js | Sin regresiones, aislamiento y diagnóstico correctos | 99 pruebas: 98 aprobadas, 0 fallidas, 1 omitida; exit 0 | Windows, Node 24.19.0; 2026-10-15 | AUDIT-01-TESTS.txt | Omisión histórica del symlink de archivo por privilegios de Windows. Junctions y hardlinks se ejecutan. |
| E-02 | CA-01, CA-04 | NODE scripts/verify-package.js NPMCLI | Empaquetar, instalar sin dependencias de desarrollo en otro proyecto y ejecutar su app importando el paquete por nombre | status:passed, versión 0.2.0, 32 archivos, externalInstallation:true, consumer.status:completed; exit 0 | Mismo entorno; 2026-10-15 | AUDIT-01-PACKAGE.json | Node_modules se instala realmente; se impide usar un enlace al checkout y se comprueba el contenido del archivo creado. El directorio temporal se elimina. |
| E-03 | CA-02, CA-03 | Pruebas application.test.js incluidas en E-01 | Dos modelos y apps distintos; mismo nombre de archivo sin cruce; Skill instalada solo en una; sesiones distintas por app/conexión, persistencia y cifrado | Cinco pruebas nuevas aprobadas | Mismo entorno; 2026-10-15 | AUDIT-01-TESTS.txt; APPLICATION-TESTS.txt conserva la comprobación de implementación | Sesiones con datos sintéticos; no se reutilizan cuentas reales. |
| E-04 | CA-02, CA-03 | NODE docs/proyecto/06-reutilizacion/audit-01-probes.mjs | Rechazar registro hardlinked sin escribir, fuente ausente sin crear namespace, diagnóstico sin inferencia/valores privados, ciphertext copiado a otra app ilegible | Cuatro sondas true; exit 0 | Mismo entorno; timestamp en JSON | AUDIT-01-PROBES.json, AUDIT-01-PROBES.txt | Pruebas de fallo independientes con filesystem/DPAPI reales. No hay aislamiento criptográfico frente a código del mismo usuario que conozca el contexto original. |
| E-05 | CA-01, CA-04 | NODE scripts/check.js; validate_stage.py docs/proyecto/06-reutilizacion --strict; git diff --check; inspección de exports y allowlist files | Sintaxis y contratos válidos; solo código público/documentación prevista en el paquete | exit 0 en los controles; pack y lockfile en 0.2.0; exportaciones correctas | Mismo entorno; 2026-10-15 | AUDIT-01-CHECK.txt, BUILD.json, PACKAGE.json, package.json, package-lock.json | La estructura no sustituye E-02; se usa como evidencia complementaria. |

**Veredicto:** coincide

### Verificación global

- Se reejecutaron suite completa, instalación externa y sintaxis después de la verificación de implementación. La auditoría añade sondas independientes de enlaces, efectos de configuración inválida y ciphertext entre apps.
- Trazabilidad inversa revisada: contexto y almacenes corresponden a T2; diagnóstico y validación estática de Skills a T1; allowlist, versión, tarball y scripts a T3; ejemplo independiente y documentación a T4.
- createCore y sus APIs previas se mantienen. El diagnóstico nuevo es optativo para llamadas directas; createApplicationContext lo exige antes de preparar su namespace.
- La validación de opciones Skills se separó de los efectos filesystem y se reutiliza; no se cambia el formato de Skills ni el protocolo MCP.
- El paquete de producción no incluye laboratorios Gmail, ejemplos Confías, configuración Claude, secretos ni dependencias de desarrollo instaladas como parte del consumo externo.
- El verificador adapta las comparaciones a rutas canónicas de Windows, donde Temp puede presentarse también mediante un alias 8.3. La comprobación sigue rechazando usar el checkout como dependencia enlazada.

### Desviaciones y cierre

No se identifican desviaciones bloqueantes. Conservadas las limitaciones de Windows DPAPI y de symlink privilegiado; no se promete un sandbox entre procesos. No se consultó un LLM ni se inició una conexión de cuenta, no se publicó el paquete y no se creó un commit. Etapa 06 cerrada; tarball local disponible en dist/gorvet-agent-core-0.2.0.tgz.
