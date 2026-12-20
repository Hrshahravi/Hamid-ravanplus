import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chatHash, hashFor, parseHash } from './routing';

const ROOMS = ['child-adolescent', 'couples-family', 'sex-therapy', 'trauma-grief'];

test('an empty hash or an unknown one opens the home screen', () => {
  assert.deepEqual(parseHash('', ROOMS), { screen: 'today', chatOpen: false, chatRoom: null });
  assert.deepEqual(parseHash('#/', ROOMS), { screen: 'today', chatOpen: false, chatRoom: null });
  assert.deepEqual(parseHash('#/nowhere', ROOMS), {
    screen: 'today',
    chatOpen: false,
    chatRoom: null,
  });
});

test('a screen hash opens that screen and no chat', () => {
  for (const screen of ['today', 'pathways', 'community', 'rooms', 'consult'] as const) {
    assert.deepEqual(parseHash(hashFor(screen), ROOMS), {
      screen,
      chatOpen: false,
      chatRoom: null,
    });
  }
});

test('the chat has its own route, general or in one of the clinic rooms', () => {
  assert.deepEqual(parseHash('#/chat', ROOMS), {
    screen: 'rooms',
    chatOpen: true,
    chatRoom: null,
  });
  assert.deepEqual(parseHash('#/chat/sex-therapy', ROOMS), {
    screen: 'rooms',
    chatOpen: true,
    chatRoom: 'sex-therapy',
  });
  // A trailing slash is the same route, as a shared link often has one.
  assert.deepEqual(parseHash('#/chat/sex-therapy/', ROOMS), {
    screen: 'rooms',
    chatOpen: true,
    chatRoom: 'sex-therapy',
  });
});

test('a room the clinic does not have opens the general companion, not a fake room', () => {
  assert.deepEqual(parseHash('#/chat/not-a-room', ROOMS), {
    screen: 'rooms',
    chatOpen: true,
    chatRoom: null,
  });
  // The hash is written back with the room only when the clinic has it.
  assert.equal(chatHash('not-a-room', ROOMS), '#/chat');
  assert.equal(chatHash(null, ROOMS), '#/chat');
  assert.equal(chatHash('sex-therapy', ROOMS), '#/chat/sex-therapy');
});
