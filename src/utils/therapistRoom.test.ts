import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ROOMS } from '../three/rooms/roomsData';
import { THERAPIST_LIST } from '../data/therapists';
import { THERAPIST_ROOM_IDS, roomChatHashForTherapist, roomForTherapist } from './therapistRoom.ts';

const colleague = (specialtiesFa: string[]) => ({ specialtiesFa });
const roomIds = ROOMS.map((room) => room.id);

test('a colleague opens the clinic room that matches their stated specialty', () => {
  assert.equal(roomForTherapist(colleague(['مشاوره کودک و نوجوان'])), 'child-adolescent');
  assert.equal(roomForTherapist(colleague(['زوج درمانی'])), 'couples-family');
  assert.equal(roomForTherapist(colleague(['سکستراپ'])), 'sex-therapy');
  assert.equal(roomForTherapist(colleague(['سوگ و فقدان'])), 'trauma-grief');
  assert.equal(roomForTherapist(colleague(['مشاوره تحصیلی'])), 'clinical-psychology');
  assert.equal(roomForTherapist(colleague(['اضطراب و استرس'])), 'individual-therapy');
});

test('a specialist area wins over the general individual fallback', () => {
  assert.equal(
    roomForTherapist(colleague(['روان‌درمانی فردی', 'مشاوره کودک و نوجوان'])),
    'child-adolescent',
  );
});

test('a colleague with no matching specialty falls back to the general companion', () => {
  assert.equal(roomForTherapist(colleague([])), null);
  assert.equal(roomForTherapist(colleague(['حوزه‌ای که در تاکسونومی نیست'])), null);
  assert.equal(roomChatHashForTherapist(colleague([])), '#/chat');
  assert.equal(
    roomChatHashForTherapist(colleague(['مشاوره کودک و نوجوان'])),
    '#/chat/child-adolescent',
  );
});

test('no colleague can be sent to a room the clinic does not have', () => {
  assert.deepEqual(THERAPIST_ROOM_IDS, roomIds);
  assert.deepEqual(THERAPIST_ROOM_IDS, [
    'child-adolescent',
    'clinical-psychology',
    'individual-therapy',
    'couples-family',
    'sex-therapy',
    'anxiety-stress',
    'trauma-grief',
    'addiction',
  ]);
  for (const therapist of THERAPIST_LIST) {
    const room = roomForTherapist(therapist);
    assert.ok(room === null || roomIds.includes(room), `${therapist.id} -> ${room}`);
  }
});
