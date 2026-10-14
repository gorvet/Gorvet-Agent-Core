import { createGeminiProvider } from '../src/index.js';
try {
  const models = await createGeminiProvider({ apiKey: process.env.GEMINI_API_KEY }).listModels();
  console.log('El catálogo informa disponibilidad técnica; no confirma cuota gratuita ni soporte de herramientas en cada modelo.');
  console.log(JSON.stringify(models, null, 2));
} catch { console.error('No se pudo consultar el catálogo de Gemini. Revisa la clave y la conexión.'); process.exitCode = 1; }
