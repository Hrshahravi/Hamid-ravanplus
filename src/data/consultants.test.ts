import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CONSULTANTS,
  PSYCHOLOGIST_NAME_EN,
  PSYCHOLOGIST_NAME_FA,
  consultantForRoom,
  consultantName,
  consultantSpecialty,
} from './consultants.ts';
import { ROOMS } from '../three/rooms/roomsData.ts';

test('all eight clinic rooms share the same female psychologist identity', () => {
  assert.equal(CONSULTANTS.length, 8);
  assert.equal(PSYCHOLOGIST_NAME_FA, 'نور');
  assert.equal(PSYCHOLOGIST_NAME_EN, 'Noor');
  for (const room of ROOMS) {
    const consultant = consultantForRoom(room.id);
    assert.equal(consultant.roomId, room.id);
    assert.equal(consultantName(consultant, 'fa'), PSYCHOLOGIST_NAME_FA);
    assert.equal(consultantName(consultant, 'en'), PSYCHOLOGIST_NAME_EN);
    assert.equal(consultantSpecialty(consultant, 'fa'), room.nameFa, room.id);
    assert.equal(consultantSpecialty(consultant, 'en'), room.nameEn, room.id);
  }
});

test('the three historical room ids keep the specialty of their real room name', () => {
  assert.equal(consultantSpecialty(consultantForRoom('clinical-psychology'), 'fa'), 'ارزیابی روان‌شناختی');
  assert.equal(consultantSpecialty(consultantForRoom('sex-therapy'), 'fa'), 'مدیتیشن و آرام‌سازی');
  assert.equal(consultantSpecialty(consultantForRoom('anxiety-stress'), 'fa'), 'گروه‌درمانی');
});
