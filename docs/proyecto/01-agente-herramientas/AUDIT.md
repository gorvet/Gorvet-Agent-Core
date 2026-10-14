# Auditoría — etapa 01

## Pasada 1 — 2026-10-14

**Contra:** TAREAS.md (principal).
**Baseline:** conciliación cerrada 2026-10-14; origen de tareas 2026-10-14.
**Snapshot:** directorio sin Git; hashes del código, tests, ejemplos, scripts y configuración pública en [snapshot-pasada-01.csv](EVIDENCIA/snapshot-pasada-01.csv). `.env` se excluye del snapshot y de la evidencia.
**Entorno:** Windows, Node.js 24.13.0, npm 11.6.2, zona America/Havana. Revisión aproximadamente 13:58–14:05, UTC−04:00. Las evidencias JSON conservan timestamp UTC.
**Independencia:** se inspeccionó y ejecutó el código sin repararlo en esta pasada. Solo se añadieron documentos y sondas de auditoría. La suite se volvió a ejecutar; no se heredó su resultado anterior como prueba suficiente.

| Criterio | Afirmaciones auditadas | Tareas | Resultado | Evidencia reproducible | Limitaciones |
|----------|-------------------------|--------|-----------|-------------------------|--------------|
| CA-01 | Importación pública, instancias con modelos y raíces distintas, agentes ajenos rechazados, sin interfaz ni selección global; la demo no realiza solicitudes de red | T1, T5 | cumple | E-01, E-03, E-05 | No prueba aplicaciones Electron, fuera de alcance |
| CA-02 | Texto, instrucciones, esquemas y resultados; preservación de argumentos, IDs y firmas; dos llamadas nativas sin duplicar historial; opciones incompatibles rechazadas antes del transporte | T2 | cumple | E-01, E-04, E-05 | La prueba real cubre gemini-3.5-flash-lite; otros modelos no se declaran compatibles por inferencia |
| CA-03 | UTF-8 y límite por bytes, archivos normales, escapes de rutas/ADS, enlaces, junctions y hardlinks, sin sobrescritura | T3 | cumple | E-01, E-02, E-05 | Enlace simbólico: evidencia directa aportada por el usuario; la sesión de Codex no dispone del permiso. Modificación hostil simultánea por otros procesos excluida en el baseline |
| CA-04 | Eventos relacionados, timestamps, duración, redacción, errores y límites; métricas desconocidas como null; consumo disponible en respuestas fallidas | T4 | no cumple | E-01, E-03, E-04 | Se pierden métricas existentes cuando Gemini responde MAX_TOKENS; se informa requests=0 aunque hubo respuesta del proveedor |
| CA-05 | Node.js compatible, credencial externa, ejemplo real crea y lee el mismo archivo mediante herramientas, salida exacta y consumo saneado | T5, T6 | cumple | E-04, E-05 | Cuota Free confirmada por el usuario; la ejecución no demuestra acceso a todas las modalidades/modelos |

### Ledger de evidencia

| ID | CA | Procedimiento/comando | Esperado | Observado/exit | Entorno y timestamp | Artefacto/log | Limitación |
|----|----|------------------------|----------|----------------|---------------------|---------------|------------|
| E-01 | CA-01–04 | `npm test` y `npm run check` | Tests pertinentes aprobados; sintaxis correcta | Test exit 0: 18 pass, 0 fail, 1 skip; sintaxis exit 0 | Windows/Node 24.13.0; 2026-10-14 aproximadamente 13:58 UTC−04:00 | Salida del comando en este chat; suite en test/ | El caso symlink de archivo necesita E-02, no se da por aprobado con el skip |
| E-02 | CA-03 | Usuario ejecuta `npm test` después de instrucciones de elevación y pega la salida | 19 pass, 0 fail, 0 skip, incluido symlink | 19/0/0; duración 3311.0572 ms | Windows del usuario; recibido 2026-10-14; sin hora, versión ni exit explícitos en la salida | [PRUEBA-WINDOWS-USUARIO.md](PRUEBA-WINDOWS-USUARIO.md) | Aportada por el usuario; no se atribuye a Codex. No hubo cambios en src/test después de esa ejecución |
| E-03 | CA-01, CA-04 | `node docs/proyecto/01-agente-herramientas/EVIDENCIA/probes.mjs` | Dos modelos aislados sin red; respuesta incompleta conserva 10/2/12 tokens y una solicitud | Sonda exit 1: aislamiento pasa; consumo incompleto falla (requests=0, métricas=null) | Windows/Node 24.13.0; 2026-10-14T17:59:45.201Z | [probes-pasada-01.json](EVIDENCIA/probes-pasada-01.json) y [sonda](EVIDENCIA/probes.mjs) | Cliente Gemini simulado, suficiente para el contrato de error y sin consumir cuota |
| E-04 | CA-02, CA-04, CA-05 | `npm run example`, con Node del runtime integrado en PATH y `.env` local | Crea/lee texto, salida exacta y estado completed con uso del proveedor | Exit 0, verified=true; tres solicitudes; 1168 entrada, 139 salida, 1307 total | Windows/Node 24.13.0; 2026-10-14 aproximadamente 14:00 UTC−04:00; modelo gemini-3.5-flash-lite | [gemini-pasada-01.txt](EVIDENCIA/gemini-pasada-01.txt) | Una tarea real; no se activó facturación ni se cambió de modelo |
| E-05 | Todos | Inspección de spec, conciliación, tareas, src, tests, ejemplos, lockfile, gitignore y guía; validador estructural `--strict` | Trazabilidad y alcance; sin credenciales en código/evidencia; contratos válidos | Inspección completada; validador exit 0 antes de la pasada | Windows; 2026-10-14 aproximadamente 14:00 UTC−04:00 | [snapshot](EVIDENCIA/snapshot-pasada-01.csv), docs/USO.md | Estructura no sustituye pruebas conductuales/ambientales |

**Veredicto:** no coincide

### Verificación global

- Suite y comprobación sintáctica ejecutadas de nuevo. La suite normal pasa pero no cubría consumo en error de conversión; la sonda independiente sí detecta la pérdida.
- Los archivos de trabajo, logs, node_modules y `.env` están excluidos en `.gitignore`. No hay todavía repositorio Git, remoto ni commit.
- No se añadieron inferencia OpenAI, interfaz, OAuth, subagentes, selección automática, Skills ni MCP.
- La demo y las sondas usan el mismo Runner; los dobles no se presentan como inferencia real.
- Los métodos de T1–T6 se revisaron; T4 no satisface íntegramente CA-04. Las casillas previas de implementación no sustituyen este veredicto.

### Desviaciones de alcance

- **informativa:** el índice indica «aprobada; ver archivo» en la columna Conciliación porque el validador suministrado interpreta cualquier «cerrada» de esa fila como cierre de etapa. El archivo de conciliación mantiene su estado real y no se creó una auditoría ficticia para evitar el falso positivo.
- **informativa:** `.env.example` conserva valores vacíos; el modelo concreto se eligió después de consultar el catálogo y las tarifas, conforme al requisito de uso gratuito. `.env` contiene la configuración privada y no se inspecciona ni copia en la auditoría.

### Huecos

- **H-01 / CA-04 / E-03:** `fromGeminiResponse` rechaza respuestas incompletas/bloqueadas antes de conservar `usageMetadata`. El runtime solo acumula uso de respuestas retornadas correctamente, por lo que se pierden tokens reportados en esas respuestas de error. Reproducción sin red y determinista.
- Se crea [TAREAS-delta-01.md](TAREAS-delta-01.md). La etapa no se cierra. El código auditado queda sin reparar durante esta pasada.

## Pasada 2 — 2026-10-14

**Contra:** TAREAS.md (principal), después de TAREAS-delta-01.md implementada con autorización del usuario.
**Baseline:** misma conciliación y criterios cerrados el 2026-10-14; no se alteró la aceptación para acomodar el código.
**Snapshot:** [snapshot-pasada-02.csv](EVIDENCIA/snapshot-pasada-02.csv); Windows, Node.js 24.13.0, npm 11.6.2; aproximadamente 14:07–14:10 UTC−04:00. Repositorio Git aún no inicializado en el momento de esta verificación.
**Independencia:** la corrección se terminó antes de esta pasada; se volvió a ejecutar suite, comprobación sintáctica, sonda y ejemplo real sobre el snapshot corregido. La pasada 1 y su evidencia fallida permanecen intactas.

| Criterio | Afirmaciones auditadas | Tareas | Resultado | Evidencia reproducible | Limitaciones |
|----------|-------------------------|--------|-----------|-------------------------|--------------|
| CA-01 | Instancias, raíces y modelos independientes; agente ajeno rechazado; sin interfaz, proveedor global ni solicitudes de red en la demo | T1, T5 | cumple | E-06, E-07 | Aplicaciones Electron y coordinación entre aplicaciones fuera del alcance |
| CA-02 | Traducción de texto y herramientas, argumentos/IDs/firmas, rechazo de incompatibilidades y respuesta real | T2 | cumple | E-06, E-09 | Solo se declara verificado el modelo real usado |
| CA-03 | Creación/lectura restringida, límite, escapes, junctions, hardlinks y symlinks | T3 | cumple | E-02, E-06, E-08 | El symlink privilegiado conserva evidencia del usuario del mismo código; no se afirma que Codex lo ejecutó con privilegios |
| CA-04 | Eventos y redacción, fallos y límites; métricas ausentes como null; consumo disponible conservado una sola vez incluso si se rechaza la respuesta | T4, D01-T1, D01-T2 | cumple | E-06, E-07, E-09 | Un error de transporte sin respuesta no permite medir tokens, según contrato documentado |
| CA-05 | Ejemplo real con herramientas, archivo creado/leído, salida exacta, uso reportado y credencial externa | T5, T6 | cumple | E-09 | Una tarea Gemini; modalidades adicionales fuera del alcance |

### Ledger de evidencia

| ID | CA | Procedimiento/comando | Esperado | Observado/exit | Entorno y timestamp | Artefacto/log | Limitación |
|----|----|------------------------|----------|----------------|---------------------|---------------|------------|
| E-06 | CA-01–04 | `npm test` y `npm run check` | Regresiones de la etapa y del delta; sintaxis válida | Test exit 0: 27 tests, 26 pass, 0 fail, 1 skip; sintaxis exit 0 | Windows/Node 24.13.0; 2026-10-14 aproximadamente 14:08 UTC−04:00 | [tests-pasada-02.txt](EVIDENCIA/tests-pasada-02.txt) | Symlink cubierto por E-02 más identidad del código E-08 |
| E-07 | CA-01, CA-04 | `node docs/proyecto/01-agente-herramientas/EVIDENCIA/probes.mjs` | Aislamiento sin red y conservación de métricas incompletas | Exit 0; ambas sondas pasan; tarea fallida conserva 1 request y 10/2/12 tokens | Windows/Node 24.13.0; timestamp UTC dentro del artefacto | [probes-pasada-02.json](EVIDENCIA/probes-pasada-02.json) | Sonda determinista sin inferencia; prueba el contrato de error |
| E-08 | CA-03 | Comparar SHA256 de `src/tools/text-files.js` y `test/text-files.test.js` con snapshot de pasada 1 | Código de seguridad sin cambios tras la ejecución privilegiada del usuario | Ambos hashes idénticos | Windows; 2026-10-14T14:08:41−04:00 | [snapshots](EVIDENCIA/snapshot-pasada-02.csv), E-02 | La evidencia privilegiada continúa siendo aportada por el usuario, no una nueva ejecución de Codex |
| E-09 | CA-02, CA-04, CA-05 | `npm run example` con Node integrado en PATH y `.env` local | Herramientas reales, salida exacta, éxito y consumo | Exit 0; verified=true; completed; 1296 tokens totales, tres solicitudes | Windows/Node 24.13.0; 2026-10-14 aproximadamente 14:08 UTC−04:00; gemini-3.5-flash-lite | [gemini-pasada-02.txt](EVIDENCIA/gemini-pasada-02.txt) | Cuenta Free confirmada; no acredita todos los modelos |

**Veredicto:** coincide

### Verificación global

- Tests, comprobación sintáctica y sonda ejecutados de nuevo; todos los casos ejecutables en esta sesión pasan. El caso ambiental privilegiado se respalda con la salida del usuario y código de seguridad sin cambios.
- Los nuevos tests cubren respuestas incompletas, bloqueadas, vacías, inválidas y sin métricas, así como cancelación posterior a inferencia y fallo de herramienta sin duplicación.
- Los errores conservan solo uso normalizado, no respuesta cruda ni firmas. Se documenta la diferencia entre respuesta recibida y error de transporte sin consumo conocido.
- Todas las tareas principal/delta se trazan a los criterios. Sin cambios de alcance, nuevos proveedores ni funciones de otras etapas.
- H-01 queda resuelto en esta pasada. La pasada fallida anterior no se borra. No se identifican huecos pendientes de esta etapa.

### Desviaciones de alcance

- Ninguna nueva. Se mantiene la nota informativa de pasada 1 sobre el formato del índice y el validador.
