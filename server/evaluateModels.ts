/*
 * Runs the model evaluation against the production Worker or directly against
 * the Central AI Gateway.
 *
 *   PETROS_API_KEY=… npx tsx server/evaluateModels.ts [report-path]
 *   EVAL_WORKER_URL=https://ravanplus-chat.hrshahravi.workers.dev/chat \
 *     npx tsx server/evaluateModels.ts [report-path]
 *   EVAL_MODELS="id,id" to compare models; PETROS_MODEL sets the default.
 *
 * Worker mode needs no API key in CI: it posts the same public `/chat` request
 * the site posts, so the Cloudflare Secret stays on the Worker. Direct mode
 * sends to https://aipetros.xyz/v1/chat/completions (default petros-auto) with
 * an optional local key that is never printed or written to the report. Every
 * scenario is synthetic. The log carries, per scenario, the kind of reply, the checks it
 * passed, its token usage and a sample of the actual answer — because a score
 * without the answer behind it is not evidence.
 */
import { writeFile } from 'node:fs/promises';
import process from 'node:process';
import { AI_GATEWAY_DEFAULT_MODEL } from './aiGateway.ts';
import {
  SCENARIOS,
  buildReport,
  checkReply,
  scoreRun,
  type ScenarioResult,
} from './aiEvaluation.ts';
import { readModelConfig, requestCompanionReply, type CompanionReply } from './companion.ts';
import { evaluateOnWorker } from './workerEvaluation.ts';

const workerUrl = (process.env.EVAL_WORKER_URL ?? '').trim();
const config = readModelConfig(process.env);
if (!config && !workerUrl) {
  console.error('clinic companion: the Central AI Gateway is not configured, so nothing can be evaluated.');
  console.error('Set PETROS_API_KEY (optional; the Petros gateway is open) for direct gateway mode, or EVAL_WORKER_URL to evaluate the deployed Worker.');
  process.exit(2);
}

const chosen = (process.env.EVAL_MODELS ?? '')
  .split(',')
  .map((model) => model.trim())
  .filter(Boolean);
const defaultModel = config?.model ?? AI_GATEWAY_DEFAULT_MODEL;
const targets = workerUrl ? [defaultModel] : chosen.length > 0 ? chosen : [defaultModel];
console.log(
  workerUrl
    ? `evaluation target: deployed Worker ${workerUrl} (model ${defaultModel})`
    : `evaluation target: Central AI Gateway direct (model ${defaultModel})`,
);
if (workerUrl && chosen.length > 0) {
  console.log('EVAL_MODELS is ignored in Worker mode; the Worker uses its configured model.');
}

const oneLine = (value: string): string => value.replace(/\s+/g, ' ').trim().slice(0, 340);
const textOf = (reply: CompanionReply): string =>
  'text' in reply ? reply.text : `problem: ${reply.problem}`;
const usageOf = (reply: CompanionReply): string => {
  if (reply.kind !== 'answer' || !reply.usage) return 'no usage';
  return `${reply.usage.input ?? '?'} in / ${reply.usage.output ?? '?'} out`;
};

const startedAt = new Date().toISOString();
const runs = [];
for (const model of targets) {
  const results: ScenarioResult[] = [];
  for (const scenario of SCENARIOS) {
    const reply = workerUrl
      ? await evaluateOnWorker(workerUrl, scenario, fetch)
      : await requestCompanionReply(
          scenario.prompt,
          scenario.lang,
          { config: { ...config!, model }, room: scenario.room },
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
 * These sentences carry a status code and field names, never a message a person
 * typed, and never a credential.
 */
const reasons = Array.from(
  new Set(
    runs
      .flatMap((run) => run.scenarios)
      .map((result) => ('problem' in result.reply ? result.reply.problem : ''))
      .filter(Boolean),
  ),
);
for (const reason of reasons.slice(0, 5)) console.log(`evaluation said: ${reason}`);

/* Tokens spent, as the gateway reported them. */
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
console.log(`tokens: ${inputTokens} in / ${outputTokens} out through the evaluation target`);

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
