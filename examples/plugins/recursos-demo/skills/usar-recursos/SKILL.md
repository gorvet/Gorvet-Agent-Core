---
name: usar-recursos
description: Procesa los recursos de ejemplo mediante el script incluido. Usar para comprobar una Skill completa con archivos de varios tipos.
compatibility: Requires Node.js 22 or later
---

# Usar los recursos del complemento

1. Lee `references/ejemplo.txt` y enumera los recursos si necesitas comprobarlos.
2. Ejecuta `scripts/procesar.mjs` con `run_skill_script`, sin argumentos.
3. El script lee el ejemplo y la imagen de `assets/` y escribe un resultado en `PLUGIN_DATA`.
4. Devuelve el resultado del script sin inventar contenido de la imagen.
