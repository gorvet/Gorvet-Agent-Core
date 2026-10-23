# Delta 01 — etapa 05 MCP

**Principal:** no
**Cierra:** AUDIT.md pasada 1; CA-03; E-04; hallazgo H-01
**Hueco:** el token aislado de una cabecera Authorization Bearer configurada no queda redactado en los registros.
**Estado:** implementada

## Listado

- [x] D01-T1 — Incluir el token Bearer aislado entre los valores protegidos sin exponer credenciales ni alterar permisos MCP (CA-03).
  Impacto: recopilación de secretos MCP y prueba de regresión.
  Verificar: conductual y sistema; sonda original pasa, cabecera completa y token aislado se redactan, variables de entorno siguen protegidas y contenido ordinario se conserva.
- [x] D01-T2 — Repetir la sonda independiente, pruebas MCP, suite relevante y sintaxis; preparar evidencia para una nueva auditoría (CA-01, CA-02, CA-03).
  Verificar: sistema; resultado de redacción true, conexiones/permisos/ciclo de vida sin regresión, sin sustituir ni borrar la evidencia fallida.

## Fuera de este delta

Construir un servicio de correo, contratar proveedores, crear una interfaz, modificar las credenciales reales y cerrar T4 sin su evidencia o una revisión de alcance aprobada.


## Aclaración de alcance — revisión 3

Gmail deja de ser requisito de T4 por decisión explícita del usuario. Este delta sigue cerrando únicamente H-01 y su regresión; no incorpora correo ni cambia la evidencia fallida de la pasada 1.


## Implementación verificada (pendiente de auditoría)

mcpSecrets conserva los valores completos y añade el token aislado de Authorization y Proxy-Authorization Bearer, con nombres/esquema sin distinguir mayúsculas y separadores de espacio/tabulador. No cambian permisos ni transporte. Regresión red/green en DELTA-01-RED.txt y DELTA-01-GREEN.txt; JSONL y onEvent sin tokens; texto ordinario intacto. Sonda original en DELTA-01-PROBES.json: seis comprobaciones true. Suite: 94 pruebas, 93 aprobadas, una omitida; sintaxis válida. Artefactos DELTA-01-TESTS.txt y DELTA-01-CHECK.txt. No se alteró evidencia de pasada 1.
