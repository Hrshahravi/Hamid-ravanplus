export type RoomFurniture =
  | 'reception'
  | 'pair-chairs'
  | 'circle-chairs'
  | 'cushion'
  | 'assessment-desk'
  | 'shelves'
  | 'assistant'
  | 'garden';

export interface RoomDefinition {
  id: string;
  nameEn: string;
  nameFa: string;
  purposeEn: string;
  purposeFa: string;
  accentHex: string;
  furniture: RoomFurniture;
  angleDeg: number;
}

/** The eight psychology rooms around the atrium, one per specialty. */
export const ROOMS: RoomDefinition[] = [
  {
    id: 'child-adolescent',
    nameEn: 'Child & adolescent room',
    nameFa: 'اتاق کودک و نوجوان',
    purposeEn: 'School, family and big feelings, at a young person’s pace.',
    purposeFa: 'مدرسه، خانواده و احساس‌های بزرگ، با سرعت خودِ نوجوان.',
    accentHex: '#f2c14e',
    furniture: 'circle-chairs',
    angleDeg: 0,
  },
  {
    id: 'clinical-psychology',
    nameEn: 'Clinical psychology room',
    nameFa: 'اتاق روان‌شناسی بالینی',
    purposeEn: 'Structured understanding, with a professional assessment.',
    purposeFa: 'درک ساختارمند، همراه با ارزیابی تخصصی.',
    accentHex: '#7fb6d9',
    furniture: 'assessment-desk',
    angleDeg: 45,
  },
  {
    id: 'individual-therapy',
    nameEn: 'Individual therapy room',
    nameFa: 'اتاق روان‌درمانی فردی',
    purposeEn: 'One quiet room, one person, one thread at a time.',
    purposeFa: 'یک اتاق آرام، یک نفر، یک موضوع در هر لحظه.',
    accentHex: '#9fc7a8',
    furniture: 'pair-chairs',
    angleDeg: 90,
  },
  {
    id: 'couples-family',
    nameEn: 'Couples & family room',
    nameFa: 'اتاق زوج و خانواده',
    purposeEn: 'Two chairs and the pattern between people.',
    purposeFa: 'دو صندلی و الگوی میان آدم‌ها.',
    accentHex: '#e0b48f',
    furniture: 'pair-chairs',
    angleDeg: 135,
  },
  {
    id: 'sex-therapy',
    nameEn: 'Sex therapy room',
    nameFa: 'اتاق درمان جنسی',
    purposeEn: 'A respectful, private space with clear limits.',
    purposeFa: 'فضایی محترمانه و خصوصی با مرزهای روشن.',
    accentHex: '#c8b6e8',
    furniture: 'cushion',
    angleDeg: 180,
  },
  {
    id: 'anxiety-stress',
    nameEn: 'Anxiety & stress room',
    nameFa: 'اتاق اضطراب و استرس',
    purposeEn: 'A slower breath and one small practical step.',
    purposeFa: 'نفسی آرام‌تر و یک قدم کوچک کاربردی.',
    accentHex: '#d9c58f',
    furniture: 'cushion',
    angleDeg: 225,
  },
  {
    id: 'trauma-grief',
    nameEn: 'Trauma & grief room',
    nameFa: 'اتاق تروما و سوگ',
    purposeEn: 'Grounding first, and the crisis path is always open.',
    purposeFa: 'اول زمین‌گیرشدن، و مسیر بحران همیشه باز است.',
    accentHex: '#8fd0c8',
    furniture: 'shelves',
    angleDeg: 270,
  },
  {
    id: 'addiction',
    nameEn: 'Addiction room',
    nameFa: 'اتاق اعتیاد',
    purposeEn: 'Honest talk about habits, never about stopping medication.',
    purposeFa: 'گفت‌وگوی صادقانه درباره‌ی عادت‌ها، هرگز درباره‌ی قطع دارو.',
    accentHex: '#a9d18e',
    furniture: 'reception',
    angleDeg: 315,
  },
];

/** Position on the atrium circle, in scene units. */
export function roomPosition(angleDeg: number, radius = 9): { x: number; z: number } {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: Number((Math.cos(rad) * radius).toFixed(3)),
    z: Number((Math.sin(rad) * radius).toFixed(3)),
  };
}

export function roomById(id: string): RoomDefinition {
  return ROOMS.find((room) => room.id === id) ?? ROOMS[0];
}
