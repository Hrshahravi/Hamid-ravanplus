import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ROOMS } from '../src/three/rooms/roomsData.ts';
import {
  PROTOCOL_ROOM_IDS,
  ROOM_PROTOCOLS,
  protocolFor,
  protocolPrompt,
  protocolsCoverClinic,
} from './protocols';

/*
 * The clinical conversation protocols, tied to the clinic the 3D scene is built
 * from. These tests cannot say whether a protocol is clinically right — a
 * licensed psychologist signs that in docs/clinical-protocols.md — but they can
 * say that no room is missing one, that none was invented, and that no protocol
 * claims a validation it does not have.
 */

test('every clinic room has a protocol, and no protocol invents a room', () => {
  assert.equal(ROOMS.length, 8);
  assert.equal(protocolsCoverClinic(), true);
  assert.deepEqual([...PROTOCOL_ROOM_IDS].sort(), ROOMS.map((room) => room.id).sort());
});

test('a protocol keeps the room’s own name, and its ten sections are filled', () => {
  for (const room of ROOMS) {
    const protocol = protocolFor(room.id);
    assert.ok(protocol, room.id);
    assert.equal(protocol?.nameFa, room.nameFa);
    assert.equal(protocol?.nameEn, room.nameEn);
    assert.ok((protocol?.identity.length ?? 0) > 80, room.id);
    const sections = [
      'frameworks',
      'intake',
      'formulation',
      'stages',
      'interventions',
      'homework',
      'progress',
      'cautions',
      'referral',
    ] as const;
    for (const key of sections) {
      assert.ok((protocol?.[key].length ?? 0) >= 2, `${room.id}.${key}`);
    }
  }
});

test('no protocol claims a clinical validation it does not have', () => {
  for (const protocol of ROOM_PROTOCOLS) {
    const text = JSON.stringify(protocol).toLowerCase();
    assert.equal(text.includes('clinically validated'), false, protocol.id);
    assert.equal(text.includes('evidence-based treatment'), false, protocol.id);
  }
  // The disclaimer is part of every room prompt.
  assert.match(protocolPrompt('trauma-grief', 'en') ?? '', /not psychotherapy, and not an assessment/);
});

test('the room prompt is compact, names the room, and keeps the cautions and referral', () => {
  for (const room of ROOMS) {
    const fa = protocolPrompt(room.id, 'fa');
    const en = protocolPrompt(room.id, 'en');
    assert.ok(fa?.includes(room.nameFa), room.id);
    assert.ok(en?.includes(room.nameEn), room.id);
    assert.ok(fa?.includes('احتیاط'), room.id);
    assert.ok(en?.includes('Cautions'), room.id);
    assert.ok(en?.includes('Referral'), room.id);
    assert.ok((en?.length ?? 0) < 3000, `${room.id} prompt is too long`);
  }
  assert.equal(protocolPrompt('not-a-room', 'en'), null);
  assert.equal(protocolPrompt(null, 'fa'), null);
  assert.equal(protocolFor(undefined), null);
});
