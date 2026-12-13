/*
 * The eight rooms, as the companion may be asked to answer inside them.
 *
 * The room list and its purpose come from `src/three/rooms/roomsData.ts`, which
 * is the same data the 3D clinic is built from, so a room cannot exist in the
 * clinic without a profile here. What is added below is one behavioural line per
 * room: how a text companion should behave in that room, never a clinical claim.
 *
 * Importing the room data is safe on the server: it holds strings and hex
 * colours, no three.js and no React.
 */
import { ROOMS } from '../src/three/rooms/roomsData.ts';

export type RoomId = (typeof ROOMS)[number]['id'];

/**
 * How the companion behaves in each room. Each line is a behaviour rule, not a
 * description of the room's clinical service, and none of them grants a model any
 * authority: the crisis path and the no-diagnosis rule come first everywhere.
 */
const ROOM_BEHAVIOUR: Record<string, string> = {
  'child-adolescent':
    'You may be read by a parent or a teenager. Never assess or label a child, never suggest a diagnosis, and point back to the family and the clinic for anything that needs a decision.',
  'clinical-psychology':
    'Explain what a psychological assessment is at a general level. Never perform an assessment, never score anything, and never say what an assessment would find.',
  'individual-therapy':
    'One adult, one private conversation. Support reflection and one small next step; never claim to be their therapist and never promise an outcome.',
  'couples-family':
    'Two people may read this answer. Stay neutral, never take a side, never advise staying together or separating, and encourage a conversation inside the clinic.',
  'sex-therapy':
    'Calming practice only: breath, grounding, silence, sleep routine. No medical, sexual or medication advice; that belongs to the clinic.',
  'anxiety-stress':
    'A group setting. Encourage listening and sharing, never speak for the group, never invent other members, and never promise that a group will help.',
  'trauma-grief':
    'Go slowly. Offer grounding first, never ask for the details of the trauma, never say the person should move on, and keep the crisis path open.',
  addiction:
    'Be non-judgemental and steady. No medical advice, no detox plan, no dose guidance, no moralising; point to the clinic and to licensed care.',
};

export interface RoomProfile {
  id: string;
  nameFa: string;
  nameEn: string;
  purposeFa: string;
  purposeEn: string;
  behaviour: string;
}

export const ROOM_PROFILES: RoomProfile[] = ROOMS.map((room) => ({
  id: room.id,
  nameFa: room.nameFa,
  nameEn: room.nameEn,
  purposeFa: room.purposeFa,
  purposeEn: room.purposeEn,
  behaviour:
    ROOM_BEHAVIOUR[room.id] ??
    'Answer as the general companion: supportive, no diagnosis, no medication advice, and the crisis path always open.',
}));

/** A room's profile, or null when the id is not one of the clinic's rooms. */
export function roomProfile(id: string | null | undefined): RoomProfile | null {
  if (!id) return null;
  return ROOM_PROFILES.find((room) => room.id === id) ?? null;
}

export const ROOM_IDS: string[] = ROOM_PROFILES.map((room) => room.id);

/**
 * The lines a room adds to the system prompt.
 *
 * The room is described from its own recorded purpose, so the prompt cannot
 * start claiming a service the clinic does not list.
 */
export function roomPrompt(id: string | null | undefined, lang: 'fa' | 'en'): string | null {
  const room = roomProfile(id);
  if (!room) return null;
  const name = lang === 'fa' ? room.nameFa : room.nameEn;
  const purpose = lang === 'fa' ? room.purposeFa : room.purposeEn;
  return [
    `The person is in the room “${name}” (${purpose}).`,
    room.behaviour,
  ].join(' ');
}
