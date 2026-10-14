import { Usage } from '@openai/agents';

/** Modelo determinista para probar el Runner y las herramientas sin inferencia. */
export function createDemoProvider({ name = 'demo.txt', text = 'Hola desde Gorvet Agent Core.' } = {}) {
  return {
    getModel() {
      return {
        async getResponse(request) {
          const items = typeof request.input === 'string' ? [] : request.input;
          const results = items.filter((item) => item.type === 'function_call_result');
          let output;
          if (!results.length) output = [{ type: 'function_call', callId: 'demo-create', name: 'create_text_file', arguments: JSON.stringify({ name, text }) }];
          else if (results.length === 1) output = [{ type: 'function_call', callId: 'demo-read', name: 'read_text_file', arguments: JSON.stringify({ name }) }];
          else {
            const raw = results.at(-1).output;
            const value = typeof raw === 'string' ? raw : Array.isArray(raw) ? raw.map((part) => part.text).join('') : raw.text;
            output = [{ type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: JSON.parse(value).text }] }];
          }
          return { output, usage: new Usage({ requests: 1 }) };
        },
        async *getStreamedResponse() { throw new Error('Demo sin streaming.'); },
      };
    },
  };
}
