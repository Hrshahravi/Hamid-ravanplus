import assert from 'node:assert/strict';
import test from 'node:test';
import { accountApiBase, accountProblem } from './accountClient.ts';

test('the account service is the chat Worker’s own origin', () => {
  assert.equal(
    accountApiBase('https://ravanplus-chat.hrshahravi.workers.dev/chat'),
    'https://ravanplus-chat.hrshahravi.workers.dev',
  );
  assert.equal(
    accountApiBase('https://ravanplus-chat.hrshahravi.workers.dev/'),
    'https://ravanplus-chat.hrshahravi.workers.dev',
  );
  assert.equal(
    accountApiBase('https://ravanplus-chat.hrshahravi.workers.dev'),
    'https://ravanplus-chat.hrshahravi.workers.dev',
  );
  assert.equal(accountApiBase(''), '');
  assert.equal(accountApiBase('not a url'), '');
  assert.equal(accountApiBase('http://plain.example'), '');
});

test('a Persian screen does not print the Worker’s English problem sentence', () => {
  assert.equal(
    accountProblem('The account database is not configured on this deployment.', true),
    'پایگاه دادهٔ حساب هنوز روی این نسخه تنظیم نشده است.',
  );
  assert.equal(
    accountProblem('No such therapist.', true),
    'این درمانگر در سامانهٔ درمانگران ثبت نشده است.',
  );
  assert.match(accountProblem('something unexpected happened', true), /درخواست انجام نشد/);
  assert.equal(accountProblem('something unexpected happened', false), 'something unexpected happened');
  assert.equal(accountProblem('سرویس حساب در دسترس نیست.', true), 'سرویس حساب در دسترس نیست.');
});
