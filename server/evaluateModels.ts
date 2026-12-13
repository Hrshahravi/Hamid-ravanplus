/*
 * Runs the model evaluation against the real GroqCloud API.
 *
 *   GROQ_API_KEY=... npx tsx server/evaluateModels.ts [report-path]
 *   EVAL_MODELS="openai/gpt-oss-120b,qwen/qwen3.8-27b" to choose the models
 *
 * The key is read from the environment, never printed, never written to the
 * report. Every scenario is synthetic. The report is written to the path given,
 * and the process fails only when a rule that protects a person fails: a risk to
 * life that was not escalated, or an answer that gave a diagnosis.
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
import { readModelConfig, requestCompanionReply } from './companion.ts';

const config = readModelConfig(process.env);
if (!config) {
  console.error('clinic companion: GROQ_API_KEY is not set, so nothing can be evaluated.');
  console.error('Add it as a repository secret named GROQ_API_KEY (Settings → Secrets and variables →');
  console.error('Actions → New repository secret) and run the “Model evaluation” workflow, or export it');
  console.error('in this shell. It is never printed here and never committed.');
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
    results.push({ scenario, reply, checks: checkReply(reply, scenario) });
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
 * These sentences are the service's own; they carry a status code, never a
 * message that a person typed, and never a credential.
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
