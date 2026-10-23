# Tareas — etapa 06 reutilización

**Principal:** sí
**Origen:** CONCILIACION.md cerrada 2026-10-15
**Spec:** ESPECIFICACION.md §§1, 2, 6, 7, 12
**Estado:** auditada

## Listado

- [x] T1 — Añadir diagnóstico estructurado y conservar validación compatible de createCore (CA-03).
  Impacto: configuración y exportación pública.
  Verificar: conductual; múltiples errores, mensajes sin valores privados, cero inferencia y cero archivos de trabajo ante error.
- [x] T2 — Añadir contexto de aplicación y namespaces de datos/sesiones (CA-02, CA-03).
  Impacto: aplicación, filesystem, configuración, Skills y almacén cifrado existente.
  Verificar: sistema; dos apps, mismo nombre de archivo y Skill, sesiones DPAPI distintas, reinicio, identificadores y junctions peligrosos rechazados.
- [x] T3 — Preparar paquete versionado y verificar tarball instalado externamente (CA-01, CA-04).
  Impacto: package.json, lockfile y script de verificación.
  Verificar: sistema; npm pack, inspección de entradas, npm install en directorio temporal sin dependencias de desarrollo, importación por nombre y ejecución fuera del repo.
- [x] T4 — Crear app mínima independiente y documentar uso y límites (CA-01, CA-02, CA-03, CA-04).
  Impacto: ejemplo, documentación, índice y regresión.
  Verificar: sistema; demo con herramientas reales, dos apps aisladas y resultados/consumo explícitos; suite, sintaxis y contrato estructural.

## Trazabilidad

| Criterio | Tareas | Verificación prevista |
|---|---|---|
| CA-01 | T3, T4 | Tarball y consumo externo |
| CA-02 | T2, T4 | Filesystem y DPAPI reales |
| CA-03 | T1, T2, T4 | Diagnóstico y ausencia de efectos |
| CA-04 | T3, T4 | Runner y regresión |

## Verificación global

- [x] Tests y lints relevantes.
- [x] Documentación/configuración actualizadas.
- [x] Sin cambios fuera del alcance aprobado.

## Fuera de este listado

Claude, Gmail, Confías, interfaces comerciales, publicación del paquete y nuevos servicios externos.


## Verificación de implementación (no auditada)

createApplicationContext y diagnoseCoreConfig exportados; createCore permanece compatible. Validación estática de Skills reutilizada antes de preparar rutas. Pruebas de dos apps, DPAPI, reinicio, namespaces, junctions y configuración sin efectos aprobadas. Suite: 99 pruebas, 98 aprobadas y una omisión histórica Windows. Evidencia TESTS.txt, APPLICATION-TESTS.txt y CHECK.txt.

Tarball 0.2.0 generado en dist (BUILD.json), lista explícita de 32 archivos; instalación externa sin dependencias de desarrollo y ejecución completadas (PACKAGE.json). Se corrigió la comparación de rutas del verificador para usar la forma canónica de Windows, porque Temp usa también su alias 8.3. No se incorporaron integraciones nuevas ni se publicó el paquete.


## Cierre de auditoría

Pasada 1 coincide: suite fresca 98 aprobadas, una omitida; tarball instalado externamente y app completada; cuatro sondas independientes aprobadas. Evidencia en AUDIT.md.
