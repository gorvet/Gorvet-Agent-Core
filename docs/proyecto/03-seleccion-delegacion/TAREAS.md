# Tareas — etapa 03 orquestación y delegación

**Principal:** sí
**Origen:** CONCILIACION.md cerrada 2026-10-14; decisiones expresas del chat y dependencia 02 cerrada en pasada 2.
**Spec:** [ESPECIFICACION.md](../ESPECIFICACION.md) §§4–7.
**Estado:** auditada

## Listado

- [x] T1 — Incorporar perfiles y candidatos permitidos por agente, con selección explícita o decisión del orquestador según rigor y economía conocida (CA-01, CA-02, CA-07).
  Impacto: routing, configuración y API pública.
  Verificar: sistema; modelos espía y planificador controlado con candidatos simples/exigentes, gratuitos/desconocidos, selección fija y prohibidos; oráculo: selección suficiente y autorizada, razón registrada, rechazo antes de inferencia del trabajador y sin jerarquía fija de marcas.
- [x] T2 — Ejecutar planes individuales, paralelos o encadenados con agentes y contextos propios de la aplicación (CA-03, CA-05, CA-10).
  Impacto: orquestador, plan validado y concurrencia/recursos.
  Verificar: sistema; barreras de sincronización, planes con/sin dependencias, conflictos de archivos y agentes ajenos; oráculo: trabajo simple sin subagentes innecesarios, tareas independientes solapadas, dependientes tras resultado y máximo configurado respetado; límites inválidos rechazados.
- [x] T3 — Compartir presupuesto de llamadas, plazo opcional y cancelación entre planificación, subagentes, evaluación y mejoras (CA-04, CA-11).
  Impacto: runtime, límites y lifecycle.
  Verificar: sistema; carreras de reserva, límite seis/cero, plazo activado/desactivado y cancelación durante espera; oráculo: cada intento reserva antes del transporte, no excede el máximo ni corta por tiempo global omitido; resultado parcial y uso disponible conservados.
- [x] T4 — Recuperar conexión/stream con el mismo modelo, límites técnicos y espera cancelable, sin duplicar efectos (CA-04, CA-12).
  Impacto: proveedores y runtime; sin reintentos SDK ocultos.
  Verificar: sistema; transporte con fallos inyectados, SSE bloqueado con timeout corto y contadores de herramientas; oráculo: HTTP cuatro/SSE cinco reintentos máximos configurables, sujetos al presupuesto global, sin retry por cuota/permisos/cancelación ni repetición de efectos.
- [x] T5 — Evaluar calidad contra criterios, consultar ambigüedad y permitir mejoras acotadas con otro candidato autorizado (CA-07, CA-08, CA-09).
  Impacto: orquestador, evaluación y resultado pendiente de revisión.
  Verificar: sistema; evaluaciones controladas suficientes/insuficientes/ambiguas, modelo fijo con permiso activado/desactivado e intentos cero/uno; oráculo: consulta sin respuesta no activa mejora, un intento adicional por defecto, sin repetir efectos ni cambiar por fallo técnico.
- [x] T6 — Gestionar fallos parciales, dependencias, uso y eventos padre/hijo sin mezcla entre aplicaciones (CA-04, CA-05, CA-10, CA-11).
  Impacto: observabilidad y aislamiento.
  Verificar: sistema; una rama falla y otra sigue, rama dependiente bloqueada y cancelación global; oráculo: resultados parciales explícitos, uso individual/agregado sin duplicación, contexto mínimo y permisos sin escalada.
- [x] T7 — Entregar ejemplo CLI y demostración real de dos archivos y síntesis con el perfil de seis llamadas (CA-06, CA-11).
  Impacto: ejemplos y evidencia ambiental.
  Verificar: ambiental; Windows con Gemini Free/ChatGPT OAuth autorizados, una ejecución completa con dos trabajadores independientes; oráculo: intervalos solapados, dos archivos distintos verificados y síntesis correcta sin superar seis llamadas. Si no alcanza el presupuesto, guardar evidencia y consultar cualquier aumento sin excederlo.
- [x] T8 — Ejecutar regresión y documentar API, perfiles, límites, reintentos y restricciones (CA-01–CA-12).
  Impacto: documentación, configuración y evidencia.
  Verificar: sistema; suite, sintaxis, validador y escaneo local privado; oráculo: sin regresiones en 01/02 ni secretos en artefactos; código/test de archivos intactos para reutilizar evidencia privilegiada.

## Trazabilidad

| Criterio | Tareas | Verificación prevista |
|---|---|---|
| CA-01 | T1, T8 | candidatos por rigor/economía |
| CA-02 | T1, T8 | candidatos prohibidos sin transporte |
| CA-03 | T2, T8 | barreras y concurrencia |
| CA-04 | T3, T4, T6, T8 | fallos parciales y cancelación |
| CA-05 | T2, T6, T8 | aislamiento y límites |
| CA-06 | T7, T8 | prueba real con archivos y síntesis |
| CA-07 | T1, T5, T8 | selección explícita y mejoras |
| CA-08 | T5, T8 | evaluación y consulta |
| CA-09 | T5, T8 | agotamiento de mejoras |
| CA-10 | T2, T6, T8 | individual/paralelo/encadenado |
| CA-11 | T3, T6, T7, T8 | contador compartido y plazo opcional |
| CA-12 | T4, T8 | reintentos y stream bloqueado |

## Verificación global

- [x] Pruebas, sintaxis y verificación proporcional de riesgos.
- [x] Documentación, configuración y evidencia sin secretos.
- [x] Sin ampliaciones fuera del alcance acordado.

## Fuera de este listado

Entrenamiento de clasificadores, cambio de modelo dentro del ciclo activo, memoria persistente, Skills, MCP, GUI y generador DOCX. No activar Groq/Ollama, facturación ni créditos. No auditar ni cerrar 03 en la pasada de implementación.

## Notas de implementación (no auditadas)

72 pruebas: 71 aprobadas, cero fallidas y una omitida por privilegios. Fuente/test de archivos intactos respecto a 01. Demo y prueba Gemini Free reales completadas con seis llamadas, dos archivos verificados, solapamiento y síntesis; 2542 tokens reportados. Evidencia: [VERIFICACION.md](VERIFICACION.md). Sin AUDIT.md de 03 ni cierre en esta pasada.

## Cierre de auditoría

Pasada 2 coincide el 2026-10-14, tras delta 01. Suite habitual 73 pruebas: 72 aprobadas, cero fallidas y una omitida por privilegios. Sonda original aprobada y demostración ChatGPT OAuth de dos archivos/síntesis con seis llamadas y 2354 tokens reportados, contrastada con archivos y JSONL. Detalle y límites en AUDIT.md; historial de implementación anterior conservado.
