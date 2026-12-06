export type RoomFurniture =
  | 'circle-chairs'
  | 'assessment-desk'
  | 'pair-chairs'
  | 'family-sofa'
  | 'soft-platform'
  | 'calm-mat'
  | 'reading-shelves'
  | 'group-table';

export interface RoomDefinition {
  id: string;
  nameEn: string;
  nameFa: string;
  purposeEn: string;
  purposeFa: string;
  accentHex: string;
  /** What stands inside the room; the scene builds each one as its own interior. */
  furniture: RoomFurniture;
  /** Finish of the room floor. */
  floorHex: string;
  /** Colour of the room's own light. */
  lightHex: string;
}

/**
 * The clinic runs along one corridor: rooms 1–4 on its left wall, rooms 5–8 on
 * its right. Nothing sits on a circle any more, so the corridor is continuous
 * and every doorway opens onto it.
 */
export const ROOMS: RoomDefinition[] = [
  {
    id: 'child-adolescent',
    nameEn: 'Child & adolescent room',
    nameFa: 'اتاق کودک و نوجوان',
    purposeEn: 'School, family and big feelings, at a young person’s pace.',
    purposeFa: 'مدرسه، خانواده و احساس‌های بزرگ، با سرعت خودِ نوجوان.',
    accentHex: '#f2c14e',
    furniture: 'circle-chairs',
    floorHex: '#2b3a33',
    lightHex: '#ffe4ae',
  },
  {
    id: 'clinical-psychology',
    nameEn: 'Clinical psychology room',
    nameFa: 'اتاق روان‌شناسی بالینی',
    purposeEn: 'Structured understanding, with a professional assessment.',
    purposeFa: 'درک ساختارمند، همراه با ارزیابی تخصصی.',
    accentHex: '#7fb6d9',
    furniture: 'assessment-desk',
    floorHex: '#26333a',
    lightHex: '#e6f1ff',
  },
  {
    id: 'individual-therapy',
    nameEn: 'Individual therapy room',
    nameFa: 'اتاق روان‌درمانی فردی',
    purposeEn: 'One quiet room, one person, one thread at a time.',
    purposeFa: 'یک اتاق آرام، یک نفر، یک موضوع در هر لحظه.',
    accentHex: '#9fc7a8',
    furniture: 'pair-chairs',
    floorHex: '#29352c',
    lightHex: '#ffeccc',
  },
  {
    id: 'couples-family',
    nameEn: 'Couples & family room',
    nameFa: 'اتاق زوج و خانواده',
    purposeEn: 'Two chairs and the pattern between people.',
    purposeFa: 'دو صندلی و الگوی میان آدم‌ها.',
    accentHex: '#e0b48f',
    furniture: 'family-sofa',
    floorHex: '#37302a',
    lightHex: '#ffdfb8',
  },
  {
    id: 'sex-therapy',
    nameEn: 'Sex therapy room',
    nameFa: 'اتاق درمان جنسی',
    purposeEn: 'A respectful, private space with clear limits.',
    purposeFa: 'فضایی محترمانه و خصوصی با مرزهای روشن.',
    accentHex: '#c8b6e8',
    furniture: 'soft-platform',
    floorHex: '#2d2937',
    lightHex: '#f2e6ff',
  },
  {
    id: 'anxiety-stress',
    nameEn: 'Anxiety & stress room',
    nameFa: 'اتاق اضطراب و استرس',
    purposeEn: 'A slower breath and one small practical step.',
    purposeFa: 'نفسی آرام‌تر و یک قدم کوچک کاربردی.',
    accentHex: '#d9c58f',
    furniture: 'calm-mat',
    floorHex: '#2e332b',
    lightHex: '#fff0c9',
  },
  {
    id: 'trauma-grief',
    nameEn: 'Trauma & grief room',
    nameFa: 'اتاق تروما و سوگ',
    purposeEn: 'Grounding first, and the crisis path is always open.',
    purposeFa: 'اول زمین‌گیرشدن، و مسیر بحران همیشه باز است.',
    accentHex: '#8fd0c8',
    furniture: 'reading-shelves',
    floorHex: '#253331',
    lightHex: '#e9fbf7',
  },
  {
    id: 'addiction',
    nameEn: 'Addiction room',
    nameFa: 'اتاق اعتیاد',
    purposeEn: 'Honest talk about habits, never about stopping medication.',
    purposeFa: 'گفت‌وگوی صادقانه درباره‌ی عادت‌ها، هرگز درباره‌ی قطع دارو.',
    accentHex: '#a9d18e',
    furniture: 'group-table',
    floorHex: '#2b3527',
    lightHex: '#f3ffd9',
  },
];

/** The entrance end of the building; the corridor begins in the lobby. */
export const CLINIC_NEAR = 21;
/** The rooms begin here, beyond the lobby, and run to the far wall. */
export const ROOMS_NEAR = 13;
/** The far wall, where the last pair of rooms ends. */
export const CLINIC_FAR = -21;
/** Four rooms fit between the lobby and the far wall. */
export const ROOM_DEPTH = (ROOMS_NEAR - CLINIC_FAR) / 4;
/** The corridor runs from one wall to the other, six units wide. */
export const CORRIDOR_HALF = 3;
/** The outer wall of every room. */
export const OUTER_X = 11;
/** Floor to ceiling. */
export const WALL_H = 3.4;

/** 0–3: the position of a room along the corridor. */
export function roomSlot(id: string): number {
  const index = ROOMS.findIndex((room) => room.id === id);
  return index < 0 ? 0 : index % 4;
}

/** −1 for the four rooms on the left of the corridor, 1 for the right. */
export function roomSide(id: string): -1 | 1 {
  const index = ROOMS.findIndex((room) => room.id === id);
  return index < 4 ? -1 : 1;
}

/** Where a room's centre sits on the corridor axis (z). */
export function roomCenterZ(slot: number): number {
  return ROOMS_NEAR - ROOM_DEPTH * (slot + 0.5);
}

export function roomById(id: string): RoomDefinition {
  return ROOMS.find((room) => room.id === id) ?? ROOMS[0];
}
