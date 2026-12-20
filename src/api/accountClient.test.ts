import assert from 'node:assert/strict';
import test from 'node:test';
import { accountApiBase } from './accountClient.ts';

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
