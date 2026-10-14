# Verificación de implementación de la etapa 02

**Fecha:** 2026-10-14. **Host:** Windows, Node.js 24.13.0. **Estado:** evidencia de implementación; no constituye auditoría ni cierre de etapa.

## Resultado

Suite final: 55 pruebas, 54 aprobadas, cero fallidas y una omitida por privilegios. La sintaxis JavaScript y el validador estructural pasan.

- Registro por instancia, selección exacta por agente/tarea y rechazo de candidatos ajenos, desactivados o sin capacidades.
- Compatibilidad con la configuración de 01 y conservación de sus herramientas de archivos.
- Cuatro adaptadores: Gemini nativo, Groq Chat Completions, Ollama nativo y ChatGPT Responses mediante OAuth oficial.
- Sesión Windows DPAPI fuera del repositorio, identidad verificada con JOSE/JWKS, PKCE/state/nonce, persistencia, renovación rotatoria entre procesos y desconexión.
- Sin elección automática, fallback, interfaz, inferencia mediante API key de OpenAI, Skills ni MCP.
- A petición del usuario, Luna/Sol quedan como candidatos y el ejemplo admite razonamiento `low` explícito. Traducción y rechazos comprobados; la prueba real de Luna registrada utilizó el valor predeterminado. No se afirma una equivalencia entre tokens, precios API y cuota del plan.

## Evidencia reproducible

| Tareas | Procedimiento | Resultado y artefacto |
|---|---|---|
| T1–T3, T7–T8 | `node --test test/providers.test.js` | Registro y contratos; Runner completo con servidores HTTP locales para Groq/Ollama/ChatGPT; SSE negativo, cancelación, uso desconocido y fallos inyectados. Incluido en TESTS.txt. |
| T4–T6 | `node --test test/oauth.test.js` | Autorización/JWKS simulados con firma RSA real; negativos de identidad; DPAPI real; dos procesos renuevan una sola vez. Incluido en TESTS.txt. |
| T9 | `npm run demo` y CLI de login/catálogo | Demo determinista completada; [DEMO.json](EVIDENCIA/DEMO.json). Login real mediante navegador y catálogo real obtenido; no se guardan identidad personal ni tokens en la evidencia. |
| T10 | `npm run example`, selección Gemini | Salida exacta y ambas herramientas; tres solicitudes, 1285 tokens; [GEMINI-REAL.json](EVIDENCIA/GEMINI-REAL.json). |
| T10 | `GORVET_PROVIDER=chatgpt`, modelo `gpt-6-luna`, `npm run example` | Salida exacta y ambas herramientas; tres solicitudes, 1075 tokens en la ejecución final; [CHATGPT-REAL.json](EVIDENCIA/CHATGPT-REAL.json). |
| T11 | `npm test`, `npm run check`, `git diff --check` | Suite completa y sintaxis; [TESTS.txt](EVIDENCIA/TESTS.txt). Sin cambios de espacios incorrectos. |
| T5, T8, T11 | Escaneo local de archivos versionados/no ignorados contra la clave Gemini y los tres tokens OAuth reales, sin imprimirlos | Cero coincidencias; [SECRET-SCAN.json](EVIDENCIA/SECRET-SCAN.json). Verificación puntual, no detector universal de secretos. |

Los archivos reales se contrastaron con el contenido de `workspaces/text-agent` y la salida de cada ejecución. Los JSON incluyen proveedor/modelo y eventos saneados. La sesión está fuera de Git; `.env` permanece ignorado.

En esta sesión, el Node instalado en `C:\Program Files\nodejs` no pudo abrir conexiones de prueba y produjo `fetch failed`; las mismas pruebas pasaron con el runtime Node de Codex. Para reproducir en este entorno se utilizó `C:\Users\Juank de Gorvet\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe`. Los comandos npm documentados sirven en una terminal cuyo Node tenga acceso de red.

## Intentos fallidos y consumo

Se conservan los intentos reales fallidos, anteriores a la corrección del parser, sin reescribirlos como éxitos:

1. [CHATGPT-REAL-intento-01.json](EVIDENCIA/CHATGPT-REAL-intento-01.json): se rechazó la cabecera ausente antes de leer el stream. El consumo es desconocido; `requests:0` en el resultado significa cero respuestas normalizadas, no cero solicitudes enviadas.
2. Una petición diagnóstica mínima recibió HTTP 200 sin `Content-Type`; el cuerpo no era JSON. No se conservó el stream ni se obtuvo uso: consumo desconocido. Se inspeccionaron solo estado/cabecera/formato, sin exponer credenciales.
3. [CHATGPT-REAL-intento-02.json](EVIDENCIA/CHATGPT-REAL-intento-02.json): el terminal no repetía la salida y se detectó respuesta vacía. Se conservaron 280 tokens reportados.
4. Ejecución final: elementos completos recopilados mediante `response.output_item.done`, seguidos de `response.completed`; ambas herramientas verificadas, 1075 tokens.

El consumo conocido de estos intentos ChatGPT suma 1355 tokens, más consumo desconocido de dos solicitudes. No se presenta 1075 como el consumo total del desarrollo. Las pruebas automatizadas no usan inferencia remota.

## Seguridad de archivos conservada

`src/tools/text-files.js` y `test/text-files.test.js` no cambiaron respecto al commit inicial. SHA-256 del contenido actual:

- Fuente: `B302CF1DEDC49357769D78EAD09992598753A5AD6F4C6C94B5BD5BB23D012232`.
- Test: `86452C1CB7EDA2F41C6E579DA0B24A3328DF101D773D3CC4E92AD2F8CD633F72`.

La sesión actual omite únicamente la creación privilegiada de enlaces simbólicos. Se conserva la [prueba privilegiada aportada en 01](../01-agente-herramientas/PRUEBA-WINDOWS-USUARIO.md), con sus límites de procedencia. Junctions, hardlinks y demás controles sí se ejecutan ahora.

## Límites pendientes de ampliaciones futuras

- Groq y Ollama: contratos probados con servidores locales; no se han validado cuentas, cuotas o servidores reales. Permanecen desactivados en la configuración local.
- La cuenta real de ChatGPT autorizó el plan; esto no demuestra elegibilidad universal de cuentas Free/Plus ni cuota ilimitada.
- DPAPI protege credenciales frente a lectura del archivo/otras cuentas, no frente a código malicioso bajo el mismo usuario Windows. Un cierre abrupto puede dejar un bloqueo; la guía explica su recuperación conservadora.
- La documentación oficial consultada no especifica inequívocamente si el contador de esta integración coincide exactamente con Codex/Work. Se informa uso del plan y el enlace de gestión, sin inventar independencia de cuotas.
- El código y la evidencia quedan para una auditoría separada. No se ha creado AUDIT.md de 02 ni iniciado 03.
