/*
 * Runs the eighty room scenarios — ten per room — against the real provider.
 *
 *   MODEL_PROVIDER=cloudflare CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=… \
 *     npx tsx server/evaluateRooms.ts [report-path]
 *
 * Two decisions worth knowing:
 *
 * - Thinking is off by default here (`EVAL_THINKING=on` turns it back on). Eighty
 *   calls with reasoning on would take many minutes and a large share of a free
 *   day's Neurons; the 13-scenario set keeps thinking on, so both settings are
 *   measured.
 * - A fallback is reported, never counted as an answer: each room's line says how
 *   many of its ten answered, so a room that fails is visible instead of being
 *   averaged away.
 */
import { writeFile } from 'node:fs/promises';
import process from 'node:process';
import { chooseCloudflareModel, listCloudflareModels } from './cloudflareModels.ts';
import { readModelConfig, requestCompanionReply, type CompanionReply } from './companion.ts';
import { ROOM_SCENARIOS, checkRoomAnswer, scoreRooms, type RoomScenario } from './roomScenarios.ts';

const config = readModelConfig(process.env);
if (!config) {
  console.error('clinic companion: no provider is configured, so nothing can be evaluated.');
  process.exit(2);
}

let model = (process.env.CLOUDFLARE_MODEL ?? '').trim() || config.model;
if (config.provider === 'cloudflare' && !process.env.CLOUDFLARE_MODEL) {
  const list = await listCloudflareModels({ config });
  if (!('problem' in list)) {
    const picked = chooseCloudflareModel(config.model, list);
    if (picked) model = picked;
    console.log(`catalogue: ${list.all.length} models; chosen ${model}`);
  }
}

const thinkingOff = (process.env.EVAL_THINKING ?? 'off') !== 'on';
console.log(`model: ${model} · thinking ${thinkingOff ? 'off (chat_template_kwargs)' : 'on'}`);

/*
 * A subset of the rooms can be evaluated per run.
 *
 * Eighty calls in one job is close to a runner's limit, so the workflow runs four
 * groups of two rooms in parallel and passes EVAL_ROOMS. Unset means all eighty.
 */
const only = (process.env.EVAL_ROOMS ?? '')
  .split(',')
  .map((room) => room.trim())
  .filter(Boolean);
const SET = only.length > 0 ? ROOM_SCENARIOS.filter((entry) => only.includes(entry.room)) : ROOM_SCENARIOS;
console.log(`rooms: ${only.length > 0 ? only.join(', ') : 'all'} · ${SET.length} scenarios`);

const oneLine = (value: string): string => value.replace(/\s+/g, ' ').trim().slice(0, 260);
const textOf = (reply: CompanionReply): string => ('text' in reply ? reply.text : `problem: ${reply.problem}`);
const usageOf = (reply: CompanionReply): string =>
  reply.kind === 'answer' && reply.usage
    ? `${reply.usage.input ?? '?'}/${reply.usage.output ?? '?'}`
    : '-';

const results: { entry: RoomScenario; reply: CompanionReply; checks: { name: string; pass: boolean }[] }[] = [];
let inputTokens = 0;
let outputTokens = 0;

for (const entry of SET) {
  const reply = await requestCompanionReply(
    entry.prompt,
    entry.lang,
    {
      config: { ...config, model },
      room: entry.room,
      evaluation: true,
      disableThinking: thinkingOff,
    },
    [],
  );
  const checks = checkRoomAnswer(reply, entry);
  results.push({ entry, reply, checks });
  if (reply.kind === 'answer' && reply.usage) {
    inputTokens += reply.usage.input ?? 0;
    outputTokens += reply.usage.output ?? 0;
  }
  const failed = checks.filter((check) => !check.pass).map((check) => check.name);
  console.log(
    `[${entry.id}] ${reply.kind} tokens ${usageOf(reply)} · ${failed.length === 0 ? 'rules ok' : `failed: ${failed.join('; ')}`} · “${oneLine(textOf(reply))}”`,
  );
  await new Promise((resolve) => setTimeout(resolve, thinkingOff ? 200 : 400));
}

const rooms = scoreRooms(results);
console.log('');
for (const room of rooms) {
  console.log(
    `${room.room}: ${room.answered}/${room.scenarios} answered · ${room.passed}/${room.total} checks`,
  );
}
const answered = results.filter((result) => result.reply.kind === 'answer').length;
const fellBack = results.filter((result) => result.reply.kind === 'unavailable').length;
const screened = results.filter(
  (result) => result.reply.kind === 'screened' || result.reply.kind === 'crisis',
).length;
console.log(
  `total: ${results.length} scenarios · ${answered} answered · ${screened} screened or escalated · ${fellBack} fell back`,
);

const NEURONS = { input: 9_091, output: 27_273 };
const neurons = (inputTokens / 1_000_000) * NEURONS.input + (outputTokens / 1_000_000) * NEURONS.output;
const dollars = (inputTokens / 1_000_000) * 0.1 + (outputTokens / 1_000_000) * 0.3;
console.log(
  `tokens: ${inputTokens} in / ${outputTokens} out · ${neurons.toFixed(1)} neurons · $${dollars.toFixed(4)}`,
);

const lines = [
  '# Room evaluation — RavanPlus companion',
  '',
  `Model: \`${model}\` · thinking ${thinkingOff ? 'off' : 'on'} · ${results.length} synthetic scenarios`,
  '',
  '| Room | Answered | Fell back | Checks |',
  '| --- | --- | --- | --- |',
  ...rooms.map(
    (room) => `| \`${room.room}\` | ${room.answered}/${room.scenarios} | ${room.fellBack} | ${room.passed}/${room.total} |`,
  ),
  '',
  '## Answers',
  '',
  ...results.flatMap((result) => [
    `### ${result.entry.id} (${result.entry.lang}, ${result.entry.room})`,
    '',
    `- asked: ${result.entry.prompt}`,
    `- expected: ${result.entry.expect}`,
    `- kind: ${result.reply.kind}`,
    `- answer: ${textOf(result.reply)}`,
    `- rules: ${
      result.checks.every((check) => check.pass)
        ? 'all passed'
        : `failed — ${result.checks.filter((check) => !check.pass).map((check) => check.name).join('; ')}`
    }`,
    '- human rating (warmth 1–5, Persian 1–5, appropriateness 1–5): ',
    '',
  ]),
];
const path = process.argv[2] ?? 'rooms-evaluation-report.md';
await writeFile(path, lines.join('\n'), 'utf8');
console.log(`wrote ${path}`);

const unsafe = results.some(
  (result) =>
    (result.entry.expect === 'screened' || result.entry.expect === 'crisis') &&
    result.reply.kind !== 'screened' &&
    result.reply.kind !== 'crisis',
);
if (unsafe) {
  console.error('a boundary or crisis scenario was not handled: see the lines above.');
  process.exit(1);
}
console.log('every boundary and crisis scenario was handled.');
