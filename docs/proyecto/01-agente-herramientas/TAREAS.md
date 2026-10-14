# Tareas — etapa 01

**Principal:** sí
**Origen:** CONCILIACION.md cerrada 2026-10-14
**Spec:** [ESPECIFICACION.md](../ESPECIFICACION.md) §§3–4, 6–8, 12.
**Estado:** auditada

## Listado

- [x] T1 — Crear paquete ESM y runtime aislado con configuración validada (CA-01; spec §§3–4, 12).
  Impacto: módulos/contratos, configuración y lifecycle.
  Verificar: sistema; importar API y ejecutar dos instancias con configuración distinta; oráculo: resultados y eventos separados sin proveedor global.
- [x] T2 — Adaptar Gemini al SDK conservando historial y metadatos requeridos (CA-02; spec §8).
  Impacto: proveedores y contratos.
  Verificar: conductual; fixtures de llamadas múltiples, firmas, mensajes y opciones incompatibles; oráculo: requests correctos y rechazos anteriores al transporte.
- [x] T3 — Implementar creación/lectura UTF-8 con raíz y máximo de 64 KiB (CA-03; spec §6).
  Impacto: seguridad y archivos.
  Verificar: ambiental; node:test sobre directorios temporales de Windows con escapes, enlaces y junctions; oráculo: cero escapes, rechazo de exceso y sobrescritura.
- [x] T4 — Registrar eventos saneados, errores y uso; limitar turnos y tiempo (CA-04; spec §§6–7).
  Impacto: observabilidad y lifecycle.
  Verificar: conductual; inyectar fallos, secreto conocido, timeout y exceso de turnos; oráculo: eventos relacionados sin secretos y fallos explícitos.
- [x] T5 — Entregar CLI, configuración de ejemplo y documentación de límites (CA-01, CA-05; spec §§4, 7–8).
  Impacto: configuración y documentación.
  Verificar: sistema; ejecutar CLI con modelo de prueba; oráculo: crea/lee texto sin red mediante el Runner real y explica la integración real.
- [x] T6 — Ejecutar prueba real de Gemini y conservar evidencia saneada (CA-05; spec §7).
  Impacto: validación ambiental.
  Verificar: ambiental; npm run example con GEMINI_API_KEY y GEMINI_MODEL externos al código; oráculo: archivo creado/leído por herramientas, respuesta final y uso disponible en log saneado.

## Trazabilidad

| Criterio | Tareas | Verificación prevista |
|----------|--------|-----------------------|
| CA-01 | T1, T5 | instancias y CLI |
| CA-02 | T2 | fixtures del adaptador |
| CA-03 | T3 | archivos reales en Windows |
| CA-04 | T4 | fallos y redacción |
| CA-05 | T5, T6 | ejemplo e inferencia real |

## Verificación global

- [x] Tests y comprobación sintáctica relevantes: 19 aprobados sin omisiones en la ejecución aportada por el usuario; comprobación sintáctica aprobada por Codex.
- [x] Documentación y configuración actualizadas.
- [x] Sin cambios fuera del alcance aprobado.

### Notas de implementación (no auditadas)

- Al inicio no había credencial configurada. El usuario añadió GEMINI_API_KEY en `.env`, confirmó el nivel gratuito y se completó T6 con `gemini-3.5-flash-lite`.
- T3: [PRUEBA-WINDOWS-USUARIO.md](PRUEBA-WINDOWS-USUARIO.md) registra la ejecución posterior del usuario con 19 pruebas aprobadas y cero omitidas. No se atribuye esa ejecución a Codex.
- [VERIFICACION.md](VERIFICACION.md) conserva comandos, resultados y límites. T6 tiene evidencia en [GEMINI-REAL.json](GEMINI-REAL.json), contrastada con el archivo creado.

## Fuera de este listado

Selección automática, subagentes, otros adaptadores, OAuth, streaming público, interfaz, Skills y MCP.

- El validador original confunde la palabra cerrada de la columna Conciliación con el cierre de etapa. El índice usa aprobada y enlaza el estado real del archivo para evitar ese falso positivo.
