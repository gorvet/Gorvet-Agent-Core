import { createGeminiProvider, createGroqProvider, createOllamaProvider, createChatGPTProvider, createChatGPTAuth } from '../src/index.js';

export const authOptions = (env = process.env) => ({ appId: env.GORVET_APP_ID ?? 'gorvet-text-agent', appName: 'Gorvet Agent Core' });
const models = (value) => Object.fromEntries((value ?? '').split(',').map((name) => name.trim()).filter(Boolean).map((name) => [name, { text: true, tools: true }]));
function enabled(value, fallback = false) {
  if (value === undefined) return fallback;
  if (!['true', 'false'].includes(value)) throw new Error('Las opciones ENABLED deben ser true o false.');
  return value === 'true';
}

/** Solo inicializa los adaptadores habilitados; no inicia sesión automáticamente. */
export async function providerConfig(env = process.env) {
  const flags = { gemini: enabled(env.GEMINI_ENABLED, Boolean(env.GEMINI_API_KEY)), chatgpt: enabled(env.CHATGPT_ENABLED), groq: enabled(env.GROQ_ENABLED), ollama: enabled(env.OLLAMA_ENABLED) };
  const providers = {
    gemini: { enabled: flags.gemini, models: models(env.GEMINI_MODELS ?? env.GEMINI_MODEL), validation: 'pending' },
    chatgpt: { enabled: flags.chatgpt, models: models(env.CHATGPT_MODELS ?? env.CHATGPT_MODEL), validation: 'pending' },
    groq: { enabled: flags.groq, models: models(env.GROQ_MODELS ?? env.GROQ_MODEL), validation: 'simulated' },
    ollama: { enabled: flags.ollama, models: models(env.OLLAMA_MODELS ?? env.OLLAMA_MODEL), validation: 'simulated' },
  };
  if (flags.gemini) providers.gemini.adapter = createGeminiProvider({ apiKey: env.GEMINI_API_KEY });
  if (flags.chatgpt) providers.chatgpt.adapter = createChatGPTProvider({ auth: await createChatGPTAuth(authOptions(env)) });
  if (flags.groq) providers.groq.adapter = createGroqProvider({ apiKey: env.GROQ_API_KEY });
  if (flags.ollama) providers.ollama.adapter = createOllamaProvider({ baseUrl: env.OLLAMA_BASE_URL, apiKey: env.OLLAMA_API_KEY });
  const provider = env.GORVET_PROVIDER ?? 'gemini';
  const model = env.GORVET_MODEL ?? env[`${provider.toUpperCase()}_MODEL`];
  return { providers, defaultModel: { provider, model }, secrets: [env.GEMINI_API_KEY, env.GROQ_API_KEY, env.OLLAMA_API_KEY].filter(Boolean) };
}
