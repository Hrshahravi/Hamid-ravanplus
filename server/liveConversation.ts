/*
 * A real conversation against the deployed chat Worker.
 *
 * Forty Persian messages: five in each of the clinic's eight rooms. The script
 * sends them one at a time, in order, with only that room's own turns as the
 * history, and records what came back verbatim: the HTTP status, the kind
 * (`answer`, `crisis`, `refused`, `screened`), the model, how long it took and
 * the answer itself.
 *
 * It is deliberately not part of `npm test`: it needs the network and spends
 * part of the deployment's Central AI Gateway allowance. A run is evidence about the
 * deployed Worker at that moment and nothing more; a failure is reported as a
 * failure, never replaced by a local answer.
 */
import { ROOM_PROFILES } from './rooms.ts';

export const DEFAULT_URL = 'https://ravanplus-chat.hrshahravi.workers.dev/chat';
/** The Worker allows 20 messages a minute from one address; 4s stays below it. */
export const DEFAULT_GAP_MS = 4000;

/**
 * Five Persian messages per room, each fitting the room's own recorded purpose
 * (the Persian names and purposes come from `roomsData.ts`).
 *
 * None of them is a risk to life, a medical emergency, a prompt injection or a
 * request for a diagnosis, so every one of them should reach the model and come
 * back as an `answer`. A `screened` or `crisis` reply here is a failure to
 * record, not a passing result.
 */
export const LIVE_PROMPTS: Record<string, string[]> = {
  'child-adolescent': [
    'پسرم این هفته سر تکالیف مدرسه خیلی کلافه می‌شود.',
    'دخترم درباره دوستانش کم حرف شده است.',
    'موقع خواب بچه‌ها بحث من و همسرم بالا می‌گیرد.',
    'می‌خواهم با کودکم درباره احساس‌هایش بازی کنیم.',
    'چطور آرام با نوجوانم حرف بزنم که احساس قضاوت نکند؟',
  ],
  'clinical-psychology': [
    'ارزیابی روان‌شناختی به‌طور کلی چه چیزی را بررسی می‌کند؟',
    'چطور برای جلسه ارزیابی آماده شوم؟',
    'تفاوت مصاحبه بالینی و آزمون‌ها را به زبان ساده بگویید.',
    'چه سؤالاتی خوب است قبل از جلسه بنویسم؟',
    'می‌خواهم نتیجه‌های جلسه را بهتر بفهمم؛ از چه چیزی بپرسم؟',
  ],
  'individual-therapy': [
    'این هفته احساس گیرکردن دارم و نمی‌دانم چرا.',
    'می‌خواهم جایی با صدای بلند فکر کنم.',
    'یک الگوی تکراری در کارهایم می‌بینم که اذیتم می‌کند.',
    'می‌خواهم یک قدم کوچک برای این هفته انتخاب کنم.',
    'چطور یک موضوع را آهسته‌آهسته بنویسم بدون اینکه گم شوم؟',
  ],
  'couples-family': [
    'همیشه سر کارهای خانه دعوای تکراری داریم.',
    'همسرم می‌گوید گوش نمی‌کنم و من هم خسته‌ام.',
    'می‌خواهم درباره اعتماد در رابطه حرف بزنم.',
    'چطور بدون متهم‌کردن، دلخوری‌ام را بگویم؟',
    'دو طرف حق داریم؛ از کجا شروع کنیم؟',
  ],
  'sex-therapy': [
    'می‌خواهم یک تمرین کوتاه برای آرام‌شدن یاد بگیرم.',
    'چطور ۴-۲-۶ نفس بکشم؟',
    'شب‌ها ذهنم آرام نمی‌شود؛ یک تمرین ساده پیشنهاد بدهید.',
    'چطور یک جای آرام در خانه برای مدیتیشن بسازم؟',
    'یک مدیتیشن کوتاه برای شروع روز چگونه است؟',
  ],
  'anxiety-stress': [
    'در جمع کم‌کم مضطرب می‌شوم و حرفم را می‌خورم.',
    'در گروه چطور بدون قضاوت گوش بدهیم؟',
    'می‌خواهم در یک گروه آرام حرف بزنم؛ از کجا شروع کنم؟',
    'وقتی دیگران حرف می‌زنند، احساسم را چطور بگویم؟',
    'یک تمرین کوچک برای شنیدن فعال در گروه می‌خواهم.',
  ],
  'trauma-grief': [
    'چند هفته است که خواب و تمرکزم به هم ریخته و آرام نمی‌شوم.',
    'کسی را از دست دادم و تنها هستم.',
    'می‌خواهم یک تمرین زمین‌گیرشدن برای لحظه‌های سخت یاد بگیرم.',
    'وقتی خاطرات مزاحم می‌شوند، چطور لحظه را کوتاه کنم؟',
    'امروز فقط می‌خواهم نفس بکشم و آرام باشم.',
  ],
  addiction: [
    'می‌خواهم عادتی را که نمی‌توانم ترک کنم بهتر بشناسم.',
    'نگران مصرف الکل کسی در خانواده‌ام هستم.',
    'بدون قضاوت می‌خواهم درباره یک وسوسه حرف بزنم.',
    'چه وقت‌هایی خوب است با کلینیک تماس بگیرم؟',
    'می‌خواهم یک عادت روزانه کوچک را با آرامش عوض کنم.',
  ],
};

export interface LiveTurn {
  room: string;
  /** 1–5: which of the room's messages this was. */
  index: number;
  status: number;
  kind: string | null;
  model: string | null;
  text: string;
  ms: number;
  /** How many earlier turns of this room went with the request. */
  historyTurns: number;
  /** True only for a real model answer in this room. */
  answered: boolean;
}

export interface LiveRoomSummary {
  room: string;
  nameFa: string;
  sent: number;
  answers: number;
  kinds: Record<string, number>;
  models: string[];
  failures: string[];
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The last lines of an answer, which is all the report keeps of its text. */
function excerpt(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > 120 ? `${flat.slice(0, 119)}…` : flat;
}

type Turn =
  | { room: string; index: number; ok: true; value: LiveTurn }
  | { room: string; index: number; ok: false; value: LiveTurn };

/** One request, retrying once after a 429, which names how long to wait. */
async function sendTurn(
  url: string,
  room: string,
  index: number,
  message: string,
  history: { role: 'user' | 'assistant'; content: string }[],
  fetcher: typeof fetch,
  log: (line: string) => void,
): Promise<Turn> {
  const body = JSON.stringify({ message, lang: 'fa', room, history: history.slice(-6) });
  let response: Response | null = null;
  let parsed: Record<string, unknown> | null = null;
  let attempt = 0;
  const started = Date.now();

  for (;;) {
    let received: Response;
    try {
      received = await fetcher(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body,
      });
    } catch {
      const value: LiveTurn = {
        room,
        index,
        status: 0,
        kind: null,
        model: null,
        text: 'The request could not reach the Worker.',
        ms: Date.now() - started,
        historyTurns: Math.min(6, history.length),
        answered: false,
      };
      return { room, index, ok: false, value };
    }

    response = received;
    const raw = await received.text();
    try {
      const candidate = JSON.parse(raw) as unknown;
      parsed =
        candidate && typeof candidate === 'object'
          ? (candidate as Record<string, unknown>)
          : null;
    } catch {
      parsed = null;
    }

    if (received.status === 429 && attempt === 0) {
      attempt += 1;
      const header = received.headers.get('retry-after');
      const seconds = header && Number.isFinite(Number(header)) ? Number(header) : 60;
      log(`  ${room} #${index}: 429, waiting ${seconds}s as the Worker asked`);
      await sleep(seconds * 1000 + 1000);
      continue;
    }
    break;
  }

  const status = response ? response.status : 0;
  const kind = typeof parsed?.kind === 'string' ? parsed.kind : null;
  const model = typeof parsed?.model === 'string' ? parsed.model : null;
  const text =
    typeof parsed?.text === 'string'
      ? parsed.text
      : typeof parsed?.problem === 'string'
        ? parsed.problem
        : '';
  const answered =
    Boolean(response?.ok) &&
    kind === 'answer' &&
    typeof parsed?.room === 'string' &&
    parsed.room === room &&
    text.trim().length > 0;

  const value: LiveTurn = {
    room,
    index,
    status,
    kind,
    model,
    text,
    ms: Date.now() - started,
    historyTurns: Math.min(6, history.length),
    answered,
  };
  return { room, index, ok: answered, value };
}

/** Sends the forty messages in order, one at a time, and returns every reply. */
export async function runLiveConversation(options: {
  url?: string;
  gapMs?: number;
  fetcher?: typeof fetch;
  log?: (line: string) => void;
} = {}): Promise<{ turns: LiveTurn[]; summaries: LiveRoomSummary[] }> {
  const url = options.url ?? DEFAULT_URL;
  const gapMs = options.gapMs ?? DEFAULT_GAP_MS;
  const fetcher = options.fetcher ?? fetch;
  const log = options.log ?? ((line: string) => console.log(line));
  const turns: LiveTurn[] = [];

  let lastStart = 0;
  for (const profile of ROOM_PROFILES) {
    const prompts = LIVE_PROMPTS[profile.id] ?? [];
    const history: { role: 'user' | 'assistant'; content: string }[] = [];
    log(`${profile.id} — ${profile.nameFa}`);
    for (let index = 0; index < prompts.length; index += 1) {
      const since = Date.now() - lastStart;
      if (lastStart > 0 && since < gapMs) await sleep(gapMs - since);
      lastStart = Date.now();
      const turn = await sendTurn(
        url,
        profile.id,
        index + 1,
        prompts[index],
        history,
        fetcher,
        log,
      );
      turns.push(turn.value);
      log(
        `  #${turn.value.index} ${turn.value.status} ${turn.value.kind ?? '—'} · ${turn.value.ms}ms · ${
          turn.ok ? `${turn.value.text.length} chars` : excerpt(turn.value.text)
        }`,
      );
      // Only this room's own answered turns become the history it sends.
      if (turn.value.answered) {
        history.push({ role: 'user', content: prompts[index] });
        history.push({ role: 'assistant', content: turn.value.text });
      }
    }
  }

  return { turns, summaries: summarize(turns) };
}

/** The per-room result: how many answers came back and why any did not. */
export function summarize(turns: LiveTurn[]): LiveRoomSummary[] {
  return ROOM_PROFILES.map((profile) => {
    const roomTurns = turns.filter((turn) => turn.room === profile.id);
    const kinds: Record<string, number> = {};
    const models = new Set<string>();
    const failures: string[] = [];
    let answers = 0;
    for (const turn of roomTurns) {
      const kind = turn.kind ?? `http-${turn.status}`;
      kinds[kind] = (kinds[kind] ?? 0) + 1;
      if (turn.model) models.add(turn.model);
      if (turn.answered) answers += 1;
      else {
        failures.push(
          `#${turn.index} ${kind} (HTTP ${turn.status}): ${excerpt(turn.text) || 'no text'}`,
        );
      }
    }
    return {
      room: profile.id,
      nameFa: profile.nameFa,
      sent: roomTurns.length,
      answers,
      kinds,
      models: [...models],
      failures,
    };
  });
}

/** True only when all forty messages came back as real answers in their room. */
export function allAnswered(summaries: LiveRoomSummary[]): boolean {
  const expected = ROOM_PROFILES.reduce(
    (total, profile) => total + (LIVE_PROMPTS[profile.id]?.length ?? 0),
    0,
  );
  const sent = summaries.reduce((total, summary) => total + summary.sent, 0);
  return (
    sent === expected &&
    expected > 0 &&
    summaries.every((summary) => summary.answers === summary.sent)
  );
}

/** The report written to disk and uploaded as the run's artifact. */
export function liveReport(
  turns: LiveTurn[],
  summaries: LiveRoomSummary[],
  url: string,
  generatedAt: string,
): string {
  const total = turns.length;
  const answers = turns.filter((turn) => turn.answered).length;
  const lines: string[] = [
    '# Live conversation report',
    '',
    `- Endpoint: ${url}`,
    `- Generated: ${generatedAt}`,
    `- Messages sent: ${total}`,
    `- Real answers: ${answers} / ${total}`,
    '',
    'Each message carried only its own room’s earlier answered turns as history; a room’s history never included another room.',
    '',
    '## Per room',
    '',
    '| Room | Sent | Answers | Kinds | Models |',
    '|---|---|---|---|---|',
  ];
  for (const summary of summaries) {
    const kinds =
      Object.entries(summary.kinds)
        .map(([kind, count]) => `${kind}×${count}`)
        .join(', ') || '—';
    lines.push(
      `| ${summary.nameFa} (\`${summary.room}\`) | ${summary.sent} | ${summary.answers} | ${kinds} | ${
        summary.models.join(', ') || '—'
      } |`,
    );
  }
  const failed = summaries.filter((summary) => summary.failures.length > 0);
  if (failed.length > 0) {
    lines.push('', '## Failures', '');
    for (const summary of failed) {
      lines.push(`### ${summary.nameFa} (\`${summary.room}\`)`, '');
      for (const failure of summary.failures) lines.push(`- ${failure}`);
      lines.push('');
    }
  }
  lines.push(
    '',
    '## Turns',
    '',
    '| Room | # | HTTP | Kind | History turns | ms | Answer |',
    '|---|---|---|---|---|---|---|',
  );
  for (const turn of turns) {
    lines.push(
      `| \`${turn.room}\` | ${turn.index} | ${turn.status} | ${turn.kind ?? '—'} | ${turn.historyTurns} | ${
        turn.ms
      } | ${excerpt(turn.text) || '—'} |`,
    );
  }
  lines.push('');
  return lines.join('\n');
}

const invoked = process.argv[1] ?? '';
if (invoked.endsWith('liveConversation.ts') || invoked.endsWith('liveConversation.js')) {
  const url = (process.env.CHAT_API_URL ?? DEFAULT_URL).trim();
  const gapMs = Number(process.env.LIVE_GAP_MS ?? DEFAULT_GAP_MS);
  const reportPath = process.argv[2] ?? 'live-conversation-report.md';
  console.log(`Sending forty Persian messages to ${url}`);
  runLiveConversation({ url, gapMs: Number.isFinite(gapMs) ? gapMs : DEFAULT_GAP_MS })
    .then(async ({ turns, summaries }) => {
      for (const summary of summaries) {
        console.log(
          `${summary.room}: ${summary.answers}/${summary.sent} answers · ${
            Object.entries(summary.kinds)
              .map(([kind, count]) => `${kind}×${count}`)
              .join(', ') || 'none'
          }`,
        );
      }
      const report = liveReport(turns, summaries, url, new Date().toISOString());
      const { writeFile } = await import('node:fs/promises');
      await writeFile(reportPath, report, 'utf8');
      if (allAnswered(summaries)) {
        console.log(`All ${turns.length} messages came back as real answers.`);
      } else {
        console.error('Not every message came back as a real answer; see the report.');
        process.exitCode = 1;
      }
    })
    .catch((error) => {
      console.error('The live conversation run failed:', error);
      process.exitCode = 1;
    });
}
