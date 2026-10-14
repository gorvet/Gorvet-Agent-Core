import { consumeResponsesStream } from '../../../../src/providers/chatgpt.js';
import { createCore, createChatGPTProvider } from '../../../../src/index.js';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const sse = (value) => `data: ${JSON.stringify(value)}\n\n`;
const output = [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'ok' }] }];
const results = [];
const first = sse({ type: 'response.in_progress', response: { usage: { input_tokens: 5, output_tokens: 2, total_tokens: 7 } } });
try {
  await consumeResponsesStream(new Response(first + sse({ type: 'response.failed', response: { error: { code: 'server_error' } } }), { headers: { 'Content-Type': 'text/event-stream' } }));
} catch (error) {
  results.push({ probe: 'usage-before-terminal', expectedTotalTokens: 7, actualTotalTokens: error.gorvetUsage?.totalTokens, passes: error.gorvetUsage?.totalTokens === 7 });
}
const root = await mkdtemp(path.join(os.tmpdir(), 'gorvet-audit-'));
const marker = 'AUDIT_SYNTHETIC_PRIVATE_VALUE';
let core;
try {
  const stream = new ReadableStream({ start(controller) { controller.error(new Error(marker)); } });
  const adapter = createChatGPTProvider({ auth: { authorizeModel: async () => marker }, fetchImpl: async () => new Response(stream, { headers: { 'Content-Type': 'text/event-stream' } }) });
  core = await createCore({ providers: { chatgpt: { enabled: true, adapter, models: { fixture: { text: true, tools: true } } } }, defaultModel: { provider: 'chatgpt', model: 'fixture' }, filesRoot: root });
  const result = await core.runTask(core.createAgent({ name: 'audit', instructions: 'texto' }), { input: 'hola' });
  results.push({ probe: 'stream-error-redaction', syntheticValueVisibleInResult: JSON.stringify(result).includes(marker), passes: !JSON.stringify(result).includes(marker) });
} finally { await core?.close(); await rm(root, { recursive: true, force: true }); }
const control = await consumeResponsesStream(new Response(sse({ type: 'response.completed', response: { status: 'completed', output, usage: { total_tokens: 7 } } }), { headers: { 'Content-Type': 'text/event-stream' } }));
results.push({ probe: 'completed-control', passes: control.providerData.gorvetUsage.totalTokens === 7 });
console.log(JSON.stringify({ timestamp: new Date().toISOString(), results }, null, 2));
if (results.some((result) => !result.passes)) process.exitCode = 1;
