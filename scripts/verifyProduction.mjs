import assert from 'node:assert/strict';
import { appendFileSync } from 'node:fs';
import process from 'node:process';

/*
 * Live production verification for RavanPlus.
 *
 * Checks the deployed Worker's real responses, not mocks:
 *   - health, deep Petros health and model discovery;
 *   - Noor identity and all eight room answers;
 *   - SSE streaming;
 *   - when D1 is bound: anonymous session, profile, conversation recovery,
 *     case summary through Petros, therapist share/revoke and account deletion.
 *
 * Exit code is non-zero on any failure, including a production Worker with
 * db:false. Run from GitHub Actions with `node scripts/verifyProduction.mjs`
 * (or locally with a network connection).
 */
const base = (process.env.PRODUCTION_WORKER_URL ?? 'https://ravanplus-chat.hrshahravi.workers.dev').replace(/\/+$/, '');
const ROOMS = [
  'child-adolescent',
  'clinical-psychology',
  'individual-therapy',
  'couples-family',
  'sex-therapy',
  'anxiety-stress',
  'trauma-grief',
  'addiction',
];
const results = [];

function record(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}

async function request(path, init = {}) {
  const response = await fetch(`${base}${path}`, init);
  const text = await response.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }
  return { status: response.status, headers: response.headers, text, body };
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function healthWhenReady() {
  let last = null;
  for (let attempt = 1; attempt <= 20; attempt += 1) {
    last = await request('/health');
    if (last.status === 200 && last.body?.db === true) return last;
    if (attempt === 1) {
      console.log('Waiting for the newly deployed Worker to report db:true (up to 60s)…');
    }
    await wait(3000);
  }
  return last;
}

function cookieFrom(response) {
  const raw = response.headers.get('set-cookie') ?? '';
  const match = /rp_session=[a-f0-9]{64}/.exec(raw);
  return match ? match[0] : '';
}

async function main() {
  const health = await healthWhenReady();
  assert.equal(health.status, 200);
  assert.equal(health.body?.ok, true);
  const aiOk =
    health.body?.ai === true &&
    health.body?.gateway === true &&
    health.body?.provider === 'petros' &&
    health.body?.model === 'petros-auto';
  record('health / Petros gateway', aiOk, JSON.stringify(health.body));

  const deep = await request('/health?deep=1');
  const deepOk =
    deep.status === 200 &&
    deep.body?.upstream?.ok === true &&
    deep.body?.models?.configuredAvailable === true;
  record('deep health / Petros upstream and model discovery', deepOk, JSON.stringify(deep.body));

  const models = await request('/models');
  const modelsOk =
    models.status === 200 && Array.isArray(models.body?.models) && models.body.models.includes('petros-auto');
  record('GET /models', modelsOk, JSON.stringify(models.body));

  const authStatus = await request('/auth/status');
  const authStatusOk =
    authStatus.status === 200 &&
    authStatus.body?.ok === true &&
    authStatus.body?.configured === (health.body?.google === true) &&
    authStatus.body?.signedIn === false;
  record('GET /auth/status matches /health google flag', authStatusOk, JSON.stringify(authStatus.body));

  const googleStart = await request('/auth/google', { redirect: 'manual' });
  const csp = googleStart.headers.get('content-security-policy') ?? '';
  const frame = googleStart.headers.get('x-frame-options') ?? '';
  const frameOk = frame === 'DENY';
  if (health.body?.google === true) {
    const location = googleStart.headers.get('location') ?? '';
    let target = null;
    try {
      target = new URL(location);
    } catch {
      target = null;
    }
    const pkceOk =
      googleStart.status === 302 &&
      target?.origin === 'https://accounts.google.com' &&
      target.searchParams.get('code_challenge_method') === 'S256' &&
      /^[A-Za-z0-9_-]{43}$/.test(target.searchParams.get('code_challenge') ?? '') &&
      Boolean(target.searchParams.get('state'));
    record('Google OAuth start with PKCE', pkceOk && frameOk, `HTTP ${googleStart.status}, frame=${frameOk}`);
  } else {
    const honest = googleStart.status === 503 && googleStart.text.includes('تنظیم نشده');
    record(
      'Google OAuth start honest when unconfigured',
      honest && frameOk && csp.includes("default-src 'none'"),
      `HTTP ${googleStart.status}, CSP=${Boolean(csp)}`,
    );
  }

  const foreign = await request('/session', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://evil.example' },
    body: '{}',
  });
  record('foreign-origin POST /session is refused', foreign.status === 403, `HTTP ${foreign.status}`);

  const identity = await request('/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ message: 'کی هستی؟', lang: 'fa' }),
  });
  const identityOk =
    identity.status === 200 &&
    identity.body?.kind === 'identity' &&
    typeof identity.body?.text === 'string' &&
    identity.body.text.includes('نور') &&
    !identity.body.text.includes('aipetros');
  record('Noor identity', identityOk, `${identity.status} ${String(identity.body?.text ?? '').slice(0, 80)}`);

  for (const room of ROOMS) {
    let response = null;
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      response = await request('/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          message: 'یک تمرین کوتاه و آرام برای امروز پیشنهاد بده.',
          lang: 'fa',
          room,
        }),
      });
      const passed =
        response.status === 200 &&
        response.body?.kind === 'answer' &&
        response.body?.room === room &&
        response.body?.model === 'petros-auto' &&
        typeof response.body?.text === 'string' &&
        response.body.text.trim().length > 0;
      if (passed || attempt === 2) break;
      await wait(1500);
    }
    const ok =
      response?.status === 200 &&
      response.body?.kind === 'answer' &&
      response.body?.room === room &&
      response.body?.model === 'petros-auto' &&
      typeof response.body?.text === 'string' &&
      response.body.text.trim().length > 0;
    record(`room ${room}`, ok, `${response?.status} kind=${response?.body?.kind ?? 'none'}`);
  }

  let streamOk = false;
  let streamStatus = 0;
  let streamHasDelta = false;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const stream = await fetch(`${base}/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message: 'یک نفس آرام پیشنهاد بده.', lang: 'fa', stream: true }),
    });
    streamStatus = stream.status;
    const streamText = stream.ok ? await stream.text() : '';
    streamHasDelta = /"type":"delta"/.test(streamText);
    streamOk =
      stream.status === 200 &&
      (stream.headers.get('content-type') ?? '').includes('text/event-stream') &&
      streamHasDelta &&
      streamText.includes('data: [DONE]');
    if (streamOk || attempt === 2) break;
    await wait(1500);
  }
  record('SSE streaming /chat', streamOk, `HTTP ${streamStatus}, has delta=${streamHasDelta}`);

  if (health.body?.db !== true) {
    record(
      'production persistence',
      false,
      'BLOCKED: Worker reports db:false (D1 binding missing / Account D1 Edit permission required)',
    );
  } else {
    const session = await request('/session', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    const cookie = cookieFrom(session);
    const sessionOk = session.status === 200 && Boolean(cookie);
    record('POST /session', sessionOk, `HTTP ${session.status}`);
    if (sessionOk) {
      let cleanup = false;
      try {
        const profileSave = await request('/me/profile', {
          method: 'PATCH',
          headers: { cookie, 'content-type': 'application/json' },
          body: JSON.stringify({ nickname: 'آزمون', goals: 'بررسی پایداری' }),
        });
        const profileRead = await request('/me/profile', { headers: { cookie } });
        const profileOk =
          profileSave.status === 200 &&
          profileRead.status === 200 &&
          profileRead.body?.profile?.nickname === 'آزمون';
        record('profile persistence', profileOk, `${profileSave.status}/${profileRead.status}`);

        const chat = await request('/chat', {
          method: 'POST',
          headers: { cookie, 'content-type': 'application/json' },
          body: JSON.stringify({
            message: 'برای بررسی پایداری: امروز کمی نگران خوابم هستم.',
            lang: 'fa',
            room: 'individual-therapy',
          }),
        });
        const conversationId = chat.body?.conversationId ?? '';
        const chatOk = chat.status === 200 && typeof conversationId === 'string' && conversationId.startsWith('conv_');
        record('conversation save', chatOk, `${chat.status} id=${conversationId}`);

        const listed = await request('/me/conversations', { headers: { cookie } });
        const messages = conversationId
          ? await request(`/me/conversations/${conversationId}/messages`, { headers: { cookie } })
          : { status: 0, body: null };
        const recoveryOk =
          listed.status === 200 &&
          (listed.body?.conversations ?? []).some((item) => item.id === conversationId) &&
          messages.status === 200 &&
          (messages.body?.messages ?? []).length >= 2;
        record('conversation recovery', recoveryOk, `${listed.status}/${messages.status}`);

        const summary = await request('/me/case/summary', {
          method: 'POST',
          headers: { cookie, 'content-type': 'application/json' },
          body: '{}',
        });
        const summaryId = summary.body?.record?.id ?? '';
        const summaryOk = summary.status === 200 && typeof summaryId === 'string' && summaryId.startsWith('case_');
        record('case summary via Petros', summaryOk, `${summary.status} id=${summaryId}`);

        if (summaryOk) {
          const share = await request('/me/shares', {
            method: 'POST',
            headers: { cookie, 'content-type': 'application/json' },
            body: JSON.stringify({
              therapistId: 'hatami',
              summaryId,
              consent: true,
            }),
          });
          const shareId = share.body?.id ?? '';
          const shareOk = share.status === 200 && typeof shareId === 'string';
          record('therapist consent share', shareOk, `${share.status} id=${shareId}`);
          if (shareOk) {
            const revoke = await request(`/me/shares/${shareId}`, { method: 'DELETE', headers: { cookie } });
            record('therapist revoke', revoke.status === 200, `HTTP ${revoke.status}`);
          }
        }

        const exportResult = await request('/me/export', { headers: { cookie } });
        const exportOk =
          exportResult.status === 200 &&
          exportResult.body?.profile?.nickname === 'آزمون' &&
          Array.isArray(exportResult.body?.messages) &&
          exportResult.body.messages.length >= 2;
        record('account export', exportOk, `HTTP ${exportResult.status}`);

        const remove = await request('/me/account', {
          method: 'DELETE',
          headers: { cookie, origin: 'https://hrshahravi.github.io' },
        });
        cleanup = remove.status === 200;
        record('account deletion cleanup (allowed origin)', cleanup, `HTTP ${remove.status}`);
      } finally {
        if (!cleanup) {
          await request('/me/account', { method: 'DELETE', headers: { cookie } }).catch(() => {});
        }
      }
    }
  }

  const failed = results.filter((entry) => !entry.ok);
  const summary = [
    '### Production verification',
    '',
    `Worker: \`${base}\``,
    '',
    `- Passed: ${results.length - failed.length}/${results.length}`,
    ...failed.map((entry) => `- FAIL **${entry.name}**: ${entry.detail}`),
    '',
  ].join('\n');
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  }
  console.log(summary);
  if (failed.length > 0) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
