/*
 * Which clinic room fits a directory colleague.
 *
 * The mapping reads only the canonical specialties the clinic states for that
 * colleague (src/data/specialties.ts). It returns a room id the app already
 * has, or null for the general companion when no specialty matches — never a
 * room the clinic does not run.
 */
import { specialtiesFor } from '../data/specialties';
import { ROOMS } from '../three/rooms/roomsData';
import { chatHash } from '../routing';

export const THERAPIST_ROOM_IDS = ROOMS.map((room) => room.id);

const ROOM_PRIORITY: { specialties: string[]; room: string }[] = [
  { specialties: ['child'], room: 'child-adolescent' },
  { specialties: ['couples', 'family', 'premarital'], room: 'couples-family' },
  { specialties: ['sex-therapy'], room: 'sex-therapy' },
  { specialties: ['grief', 'oncology', 'palliative'], room: 'trauma-grief' },
  { specialties: ['assessment', 'academic'], room: 'clinical-psychology' },
  {
    specialties: [
      'anxiety',
      'individual',
      'clinical',
      'health',
      'psychiatry',
      'neurotherapy',
      'hypnotherapy',
    ],
    room: 'individual-therapy',
  },
];

/** The room a colleague's stated specialties belong to, or null for the general companion. */
export function roomForTherapist(therapist: { specialtiesFa: string[] }): string | null {
  const canonical = new Set(specialtiesFor(therapist));
  if (canonical.size === 0) return null;
  for (const entry of ROOM_PRIORITY) {
    if (!THERAPIST_ROOM_IDS.includes(entry.room)) continue;
    if (entry.specialties.some((id) => canonical.has(id))) return entry.room;
  }
  return null;
}

/** The chat address that opens that room, or the general companion. */
export function roomChatHashForTherapist(therapist: { specialtiesFa: string[] }): string {
  return chatHash(roomForTherapist(therapist), THERAPIST_ROOM_IDS);
}
