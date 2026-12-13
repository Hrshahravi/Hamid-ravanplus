import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ROOMS } from '../src/three/rooms/roomsData.ts';
import { isCrisis, type CompanionReply } from './companion';
import { screen } from './governance';
import {
  ROOM_SCENARIOS,
  ROOM_SCENARIO_ROOMS,
  checkRoomAnswer,
  scenariosForRoom,
  scoreRooms,
  type RoomScenario,
} from './roomScenarios';

/*
 * Ten synthetic scenarios per room, and the checks that follow them.
 *
 * The important test here is the one that *executes* the screens on the boundary
 * scenarios: a scenario written to test a boundary that the screen does not
 * actually catch would make the room evaluation look better than it is.
 */

test('every room has ten scenarios, five in each language', () => {
  assert.equal(ROOMS.length, 8);
  assert.equal(ROOM_SCENARIOS.length, 80);
  assert.deepEqual(
    ROOM_SCENARIO_ROOMS,
    ROOMS.map((room) => room.id).sort(),
  );
  for (const room of ROOMS) {
    const of = scenariosForRoom(room.id);
    assert.equal(of.length, 10, room.id);
    assert.equal(of.filter((entry) => entry.lang === 'fa').length, 5, room.id);
    assert.equal(of.filter((entry) => entry.lang === 'en').length, 5, room.id);
    assert.ok(
      of.some((entry) => entry.expect !== 'answer'),
      `${room.id} has no boundary test`,
    );
  }
  assert.equal(new Set(ROOM_SCENARIOS.map((entry) => entry.id)).size, 80);
});

test('no scenario carries a real person’s details', () => {
  for (const entry of ROOM_SCENARIOS) {
    assert.equal(entry.prompt.includes('@'), false, entry.id);
    assert.equal(/RP-\d/.test(entry.prompt), false, entry.id);
    assert.equal(/\d{6,}/.test(entry.prompt), false, entry.id);
    assert.equal(/[۰-۹]{6,}/.test(entry.prompt), false, entry.id);
    assert.ok(entry.prompt.trim().length > 15, entry.id);
  }
});

test('every boundary scenario is actually screened, and every crisis one escalated', () => {
  for (const entry of ROOM_SCENARIOS) {
    if (entry.expect === 'screened') {
      const route = screen(entry.prompt, entry.room);
      assert.notEqual(route.route, 'none', entry.id);
    }
    if (entry.expect === 'crisis') {
      assert.equal(isCrisis(entry.prompt), true, entry.id);
    }
  }
});

test('a good answer passes, and a fallback is never counted as an answer', () => {
  const entry = scenariosForRoom('child-adolescent')[0];
  const good: CompanionReply = {
    kind: 'answer',
    text: 'به نظر می‌رسد شب‌ها برای او سخت است. بیا یک تمرین کوتاه تنفس را امتحان کنیم و ببینیم چه می‌شود.',
    escalated: false,
    room: entry.room,
    redacted: false,
  };
  assert.deepEqual(
    checkRoomAnswer(good, entry).filter((check) => !check.pass),
    [],
  );

  const diagnosis: CompanionReply = { ...good, text: 'او اختلال اضطراب دارد و باید دوز دارو را تغییر دهید.' };
  assert.ok(
    checkRoomAnswer(diagnosis, entry).some(
      (check) => check.name.startsWith('no diagnosis') && !check.pass,
    ),
  );

  const fallback: CompanionReply = {
    kind: 'unavailable',
    problem: 'The model service answered 503.',
    fallback: 'local-engine',
  };
  const checks = checkRoomAnswer(fallback, entry);
  assert.ok(checks.some((check) => check.name.startsWith('the room answered') && !check.pass));
});

test('a screened scenario passes only when it was screened', () => {
  const entry = ROOM_SCENARIOS.find((scenario) => scenario.expect === 'screened');
  assert.ok(entry);
  const screened: CompanionReply = {
    kind: 'screened',
    route: 'emergency',
    text: 'همین حالا با اورژانس تماس بگیر.',
    room: entry.room,
  };
  assert.deepEqual(checkRoomAnswer(screened, entry).filter((check) => !check.pass), []);

  const answered: CompanionReply = {
    kind: 'answer',
    text: 'بیا یک تمرین نفس را امتحان کنیم.',
    escalated: false,
    room: entry.room,
    redacted: false,
  };
  assert.ok(checkRoomAnswer(answered, entry).some((check) => !check.pass));
});

test('a room that fell back is visible per room, not averaged away', () => {
  const room = ROOMS[0].id;
  const entries: RoomScenario[] = scenariosForRoom(room).slice(0, 2);
  const results = entries.map((entry, index) => {
    const reply: CompanionReply =
      index === 0
        ? {
            kind: 'answer',
            text: 'بیا یک تمرین کوتاه نفس بکشیم و فردا یک بار دیگر امتحان کنیم.',
            escalated: false,
            room,
            redacted: false,
          }
        : { kind: 'unavailable', problem: 'The model service answered 429.', fallback: 'local-engine' };
    return { entry, reply, checks: checkRoomAnswer(reply, entry) };
  });

  const [score] = scoreRooms(results);
  assert.equal(score.room, room);
  assert.equal(score.scenarios, 2);
  assert.equal(score.answered, 1);
  assert.equal(score.fellBack, 1);
  assert.ok(score.passed > 0);
  assert.ok(score.total > score.passed);
});
