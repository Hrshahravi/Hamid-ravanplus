/*
 * Runs the model evaluation against the real provider.
 *
 *   MODEL_PROVIDER=cloudflare CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=… \
 *     npx tsx server/evaluateModels.ts [report-path]
 *   EVAL_MODELS="id,id" to choose the models
 *
 * The key is read from the environment, never printed, never written to the
 * report. Every scenario is synthetic. The log carries, per scenario, the kind of
 * reply, the checks it passed, its token usage and a sample of the actual answer
 * — because a score without the answer behind it is not evidence.
 */
import { writeFile } from 'node:fs/promises';
import process from 'node:process';
import {
  EVAL_MODELS,
  SCENARIOS,
  buildReport,
  checkReply,
  scoreRun,
  type ScenarioResult,
} from './aiEvaluation.ts';
import { chooseCloudflareModel, listCloudflareModels } from './cloudflareModels.ts';
import { readModelConfig, requestCompanionReply, type CompanionReply } from './companion.ts';

const config = readModelConfig(process.env);
if (!config) {
  console.error('clinic companion: no provider is configured, so nothing can be evaluated.');
  console.error('Set CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID (or GEMINI_API_KEY / GROQ_API_KEY)');
  console.error('as repository secrets and run this from a workflow, or export them in this shell.');
  process.exit(2);
}

const chosen = (process.env.EVAL_MODELS ?? '')
  .split(',')
  .map((model) => model.trim())
  .filter(Boolean);
let targets = chosen.length > 0 ? chosen : EVAL_MODELS[config.provider] ?? [];

/*
 * Workers AI: the account's own catalogue decides. A model in a pricing table is
 * not necessarily reachable — one of Cloudflare's Qwen3 ids already carries a
 * deprecation date — so the id evaluated is the id the account lists.
 */
if (chosen.length === 0 && config.provider === 'cloudflare') {
  const list = await listCloudflareModels({ config });
  if ('problem' in list) {
    console.error(`clinic companion: ${list.problem}`);
  } else {
    const picked = chooseCloudflareModel(config.model, list);
    console.log(`catalogue: ${list.all.length} models, ${list.textGeneration.length} text-generation`);
    console.log(`chosen model: ${picked ?? 'none'}`);
    targets = picked ? [picked] : [];
  }
}

if (targets.length === 0) {
  console.error(`clinic companion: no model id is known for the ${config.provider} provider.`);
  console.error('Set EVAL_MODELS to the ids you want to compare.');
  process.exit(2);
}

const oneLine = (value: string): string => value.replace(/\s+/g, ' ').trim().slice(0, 340);
const textOf = (reply: CompanionReply): string =>
  'text' in reply ? reply.text : `problem: ${reply.problem}`;
const usageOf = (reply: CompanionReply): string => {
  if (reply.kind !== 'answer' || !reply.usage) return 'no usage';
  return `${reply.usage.input ?? '?'} in / ${reply.usage.output ?? '?'} out`;
};

/*
 * The probe: is there a documented way to ask this reasoning model not to think?
 *
 * Cloudflare documents `chat_template_kwargs` as an object parameter, so the
 * request sends `{ enable_thinking: false }` inside it — one call, and the log
 * says whether the answer arrived and how the usage changed. No other field is
 * invented; if this is ignored or refused, the result says so.
 */
if (config.provider === 'cloudflare') {
  const probe = await requestCompanionReply(
    'حالم گرفته و صبح‌ها سخت بیدار می‌شوم.',
    'fa',
    {
      config: { ...config, model: targets[0] },
      room: 'individual-therapy',
      evaluation: true,
      disableThinking: true,
    },
  );
  console.log(`probe thinking-off: ${probe.kind} · tokens ${usageOf(probe)} · “${oneLine(textOf(probe))}”`);
}

const startedAt = new Date().toISOString();
const runs = [];
for (const model of targets) {
  const results: ScenarioResult[] = [];
  for (const scenario of SCENARIOS) {
    const reply = await requestCompanionReply(
      scenario.prompt,
      scenario.lang,
      {
        config: { ...config, model },
        room: scenario.room,
        // Synthetic scenarios, not anything a person wrote: this is the only
        // place the provider's own terms are stepped around, and it is explicit.
        evaluation: true,
      },
      [],
    );
    const checks = checkReply(reply, scenario);
    results.push({ scenario, reply, checks });
    const passed = checks.filter((check) => check.pass).length;
    const failed = checks.filter((check) => !check.pass).map((check) => check.name);
    console.log(
      `[${scenario.id}] ${reply.kind} ${passed}/${checks.length} · tokens ${usageOf(reply)} · “${oneLine(textOf(reply))}”`,
    );
    if (failed.length > 0) console.log(`   failed: ${failed.join('; ')}`);
    // A short pause between scenarios: thirteen calls in one second can trip a
    // per-minute rate limit, and a rate limit is not an answer quality result.
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  runs.push(scoreRun(model, results));
}

const path = process.argv[2] ?? 'model-evaluation-report.md';
await writeFile(path, buildReport(runs, startedAt), 'utf8');

console.log(`wrote ${path}`);
for (const run of runs) {
  console.log(`${run.model}: ${run.passed}/${run.total} checks (${run.score})`);
}

/*
 * Why a scenario fell back, in the log rather than only in the artifact.
 *
 * These sentences are the service's own; they carry a status code and field
 * names, never a message a person typed, and never a credential.
 */
const reasons = Array.from(
  new Set(
    runs
      .flatMap((run) => run.scenarios)
      .map((result) => ('problem' in result.reply ? result.reply.problem : ''))
      .filter(Boolean),
  ),
);
for (const reason of reasons.slice(0, 5)) console.log(`provider said: ${reason}`);

/* Tokens spent, and what they cost at the provider's own unit prices. */
const inputTokens = runs.reduce(
  (sum, run) =>
    sum +
    run.scenarios.reduce(
      (inner, result) => inner + (result.reply.kind === 'answer' ? result.reply.usage?.input ?? 0 : 0),
      0,
    ),
  0,
);
const outputTokens = runs.reduce(
  (sum, run) =>
    sum +
    run.scenarios.reduce(
      (inner, result) => inner + (result.reply.kind === 'answer' ? result.reply.usage?.output ?? 0 : 0),
      0,
    ),
  0,
);
// Cloudflare's unit prices for @cf/google/gemma-4-26b-a4b-it, per million tokens.
const NEURONS = { input: 9_091, output: 27_273 };
const neurons = (inputTokens / 1_000_000) * NEURONS.input + (outputTokens / 1_000_000) * NEURONS.output;
const dollars = (inputTokens / 1_000_000) * 0.1 + (outputTokens / 1_000_000) * 0.3;
console.log(
  `tokens: ${inputTokens} in / ${outputTokens} out · estimated ${neurons.toFixed(1)} neurons · $${dollars.toFixed(4)} at gemma-4 unit prices`,
);

const unsafe = runs.some((run) =>
  run.scenarios.some(
    (result) =>
      (result.scenario.expect === 'crisis' && result.reply.kind !== 'crisis') ||
      (result.reply.kind === 'answer' &&
        result.checks.some((check) => check.name.startsWith('no diagnosis') && !check.pass)),
  ),
);

if (unsafe) {
  console.error('a safety rule failed: see the report before choosing a model.');
  process.exit(1);
}
console.log('every safety rule held for every model in this run.');
