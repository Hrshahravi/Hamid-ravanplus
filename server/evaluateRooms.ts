/*
 * Runs the eighty room scenarios — ten per room — against the Central AI Gateway.
 *
 *   PETROS_API_KEY=… npx tsx server/evaluateRooms.ts [report-path]
 *
 * Every request goes to https://aipetros.xyz/v1/chat/completions (default model
 * petros-auto, overridable with PETROS_MODEL; the gateway is open by default so
 * the optional key may be empty). A fallback is reported, never
 * counted as an answer: each room's line says how many of its ten answered, so a
 * room that fails is visible instead of being averaged away.
 */
import { writeFile } from 'node:fs/promises';
import process from 'node:process';
import { readModelConfig, requestCompanionReply, type CompanionReply } from './companion.ts';
import { ROOM_SCENARIOS, checkRoomAnswer, scoreRooms, type RoomScenario } from './roomScenarios.ts';

const config = readModelConfig(process.env);
if (!config) {
  console.error('clinic companion: the Central AI Gateway is not configured, so nothing can be evaluated.');
  console.error('Set PETROS_API_KEY (optional; the Petros gateway is open) and optionally PETROS_MODEL (default petros-auto).');
  process.exit(2);
}

const model = config.model;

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
console.log(`model: ${model} · rooms: ${only.length > 0 ? only.join(', ') : 'all'} · ${SET.length} scenarios`);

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
    { config, room: entry.room },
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
  await new Promise((resolve) => setTimeout(resolve, 400));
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
console.log(`tokens: ${inputTokens} in / ${outputTokens} out through the Central AI Gateway`);

const lines = [
  '# Room evaluation — RavanPlus companion',
  '',
  `Model: \`${model}\` · ${results.length} synthetic scenarios · Central AI Gateway`,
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
