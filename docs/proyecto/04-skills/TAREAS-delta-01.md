# Delta 01 — etapa 04 aislamiento de rutas entre Skills

**Principal:** no
**Cierra:** AUDIT.md pasada 1; H-01; CA-02, CA-04; E-02.
**Hueco:** el ID de una Skill autorizada permite leer y ejecutar rutas de una Skill hermana no asignada.
**Estado:** implementada

## Listado

- [x] D01-T1 — Comprobar la pertenencia del destino resuelto de recursos/scripts a las Skills autorizadas para la tarea, además del límite del paquete (CA-02, CA-04; principal T4).
  Verificar: sistema; Runner real deniega ../other y sus alias resueltos cuando la otra Skill no está asignada. Mantener recursos compartidos en la raíz y acceso cuando ambas Skills estén asignadas; no afirmar sandbox de los procesos.
- [x] D01-T2 — Añadir regresión y documentar el contrato de rutas autorizadas (CA-02, CA-04, CA-06; principal T4, T5).
  Verificar: conductual y sistema; sonda audit-01-probes.mjs pasa a allDenied:true; pruebas de Skills y suite completa sin fallos; ejemplo y validador siguen pasando. Conservar AUDIT-01-PROBES.json original y escribir evidencia posterior aparte.

## Fuera de este delta

Sandbox de procesos, cambios de permisos aprobados, modelos locales, MCP y funciones nuevas. No reescribir la conciliación.

## Notas de implementación (no auditadas)

DELTA-01-TESTS.txt: 10 pruebas aprobadas. DELTA-01-PROBES.json conserva las tres denegaciones esperadas; AUDIT-01-PROBES.json original permanece sin alterar. Se preservan colaboración entre Skills asignadas y recursos comunes; el Runner transmite la asignación efectiva de cada tarea al almacén. Pendiente reauditoría contra la lista principal.
