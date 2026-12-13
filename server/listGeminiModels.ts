/*
 * Prints the Gemini models this key can actually use.
 *
 *   GEMINI_API_KEY=... npx tsx server/listGeminiModels.ts
 *
 * The default model is `gemini-2.5-flash`. If the account cannot reach it, this
 * prints the Flash models it can, and `chooseGeminiModel` picks one of them
 * instead of the code silently asking for a model that does not exist.
 *
 * Nothing here prints the key, and nothing writes it anywhere.
 */
import process from 'node:process';
import { GEMINI_BASE_URL, GEMINI_MODEL, readModelConfig } from './companion.ts';
import { chooseGeminiModel, listGeminiModels } from './geminiModels.ts';

const config = readModelConfig({ ...process.env, MODEL_PROVIDER: 'gemini' });
if (!config || config.provider !== 'gemini') {
  console.error('clinic companion: GEMINI_API_KEY is not set, so no model can be listed.');
  console.error('Add it as a repository secret named GEMINI_API_KEY (Settings → Secrets and variables');
  console.error('→ Actions → New repository secret) and run the “Gemini models” workflow, or export it');
  console.error('in this shell. It is never printed here and never committed.');
  process.exit(2);
}

console.log(`endpoint: ${GEMINI_BASE_URL}`);
const list = await listGeminiModels({ config });
if ('problem' in list) {
  console.error(`clinic companion: ${list.problem}`);
  process.exit(1);
}

console.log(`default model: ${GEMINI_MODEL}`);
console.log(`models reachable with this key: ${list.all.length}`);
for (const id of list.all) console.log(`  ${id}`);
console.log(`flash models: ${list.flash.length === 0 ? 'none' : list.flash.join(', ')}`);

const chosen = chooseGeminiModel(GEMINI_MODEL, list);
if (!chosen) {
  console.error('clinic companion: this key reaches no Flash model, so the local engine must answer.');
  process.exit(1);
}
console.log(`model to set in GEMINI_MODEL: ${chosen}`);
