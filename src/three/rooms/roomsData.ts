export type RoomFurniture =
  | 'circle-chairs'
  | 'assessment-desk'
  | 'pair-chairs'
  | 'family-sofa'
  | 'calm-mat'
  | 'recovery-seating'
  | 'group-circle'
  | 'reading-shelves';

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
    nameEn: 'Child & adolescent psychology',
    nameFa: 'روان‌شناسی کودک و نوجوان',
    purposeEn: 'Play, family and big feelings, at the child’s own pace.',
    purposeFa: 'بازی، خانواده و احساس‌های بزرگ، با سرعت خودِ کودک.',
    accentHex: '#f2c14e',
    furniture: 'circle-chairs',
    floorHex: '#2b3a33',
    lightHex: '#ffe4ae',
  },
  {
    id: 'clinical-psychology',
    nameEn: 'Psychological assessment',
    nameFa: 'ارزیابی روان‌شناختی',
    purposeEn: 'Structured assessment, with professional tools and calm order.',
    purposeFa: 'ارزیابی ساختارمند، با ابزار حرفه‌ای و نظمی آرام.',
    accentHex: '#7fb6d9',
    furniture: 'assessment-desk',
    floorHex: '#26333a',
    lightHex: '#e6f1ff',
  },
  {
    id: 'individual-therapy',
    nameEn: 'Individual psychotherapy',
    nameFa: 'روان‌درمانی فردی',
    purposeEn: 'One quiet room, one person, one private conversation.',
    purposeFa: 'یک اتاق آرام، یک نفر، یک گفت‌وگوی خصوصی.',
    accentHex: '#9fc7a8',
    furniture: 'pair-chairs',
    floorHex: '#29352c',
    lightHex: '#ffeccc',
  },
  {
    id: 'couples-family',
    nameEn: 'Couples, divorce & family therapy',
    nameFa: 'زوج‌درمانی، طلاق و خانواده',
    purposeEn: 'An honest conversation for relationships, in a safe room.',
    purposeFa: 'گفت‌وگویی صادقانه برای رابطه‌ها، در فضایی امن.',
    accentHex: '#e0b48f',
    furniture: 'family-sofa',
    floorHex: '#37302a',
    lightHex: '#ffdfb8',
  },
  {
    id: 'sex-therapy',
    nameEn: 'Meditation & calming',
    nameFa: 'مدیتیشن و آرام‌سازی',
    purposeEn: 'Breath, silence and the practice of settling, in the simplest room.',
    purposeFa: 'نفس، سکوت و تمرین آرام‌شدن، در ساده‌ترین فضا.',
    accentHex: '#c8bfa5',
    furniture: 'calm-mat',
    floorHex: '#2a2f29',
    lightHex: '#fff4dd',
  },
  {
    id: 'anxiety-stress',
    nameEn: 'Group therapy',
    nameFa: 'گروه‌درمانی',
    purposeEn: 'A circle of people, no table, with room enough to listen.',
    purposeFa: 'دایره‌ای از آدم‌ها، بدون میز، با فضای کافی برای شنیدن.',
    accentHex: '#c8b6e8',
    furniture: 'group-circle',
    floorHex: '#2d2937',
    lightHex: '#f2e6ff',
  },
  {
    id: 'trauma-grief',
    nameEn: 'Trauma & grief therapy',
    nameFa: 'درمان تروما و سوگ',
    purposeEn: 'Grounding first, and the crisis path always open.',
    purposeFa: 'اول زمین‌گیرشدن، و مسیر بحران همیشه باز.',
    accentHex: '#8fd0c8',
    furniture: 'reading-shelves',
    floorHex: '#253331',
    lightHex: '#e9fbf7',
  },
  {
    id: 'addiction',
    nameEn: 'Addiction & compulsive behaviour therapy',
    nameFa: 'درمان اعتیاد و رفتارهای اجباری',
    purposeEn: 'A way back to life, held with steady, non-judgemental care.',
    purposeFa: 'بازگشت به زندگی، با حمایتی پیوسته و بدون قضاوت.',
    accentHex: '#a9c18e',
    furniture: 'recovery-seating',
    floorHex: '#2b352a',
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
