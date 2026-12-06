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

/** The eight rooms around the atrium, each with its own identity. */
export const ROOMS: RoomDefinition[] = [
  {
    id: 'lounge',
    nameEn: 'Welcome lounge',
    nameFa: 'لابی ورود',
    purposeEn: 'Arrive, see what is booked, and choose a room.',
    purposeFa: 'ورود، دیدن جلسه‌ها و انتخاب اتاق.',
    accentHex: '#f2c14e',
    furniture: 'reception',
    angleDeg: 0,
  },
  {
    id: 'individual',
    nameEn: 'Individual therapy',
    nameFa: 'مشاوره فردی',
    purposeEn: 'A private room for one person and one professional.',
    purposeFa: 'اتاق خصوصی برای یک مراجع و یک متخصص.',
    accentHex: '#7fb6d9',
    furniture: 'pair-chairs',
    angleDeg: 45,
  },
  {
    id: 'group',
    nameEn: 'Group therapy',
    nameFa: 'گروه‌درمانی',
    purposeEn: 'A circle for a facilitated group session.',
    purposeFa: 'دایره‌ای برای جلسه‌ی گروهی با تسهیل‌گر.',
    accentHex: '#9fc7a8',
    furniture: 'circle-chairs',
    angleDeg: 90,
  },
  {
    id: 'meditation',
    nameEn: 'Meditation room',
    nameFa: 'اتاق مدیتیشن',
    purposeEn: 'Light, plants and the shared 4-2-6 breath.',
    purposeFa: 'نور، گیاه و چرخه‌ی مشترک نفس ۴-۲-۶.',
    accentHex: '#c8b6e8',
    furniture: 'cushion',
    angleDeg: 135,
  },
  {
    id: 'assessment',
    nameEn: 'Assessment room',
    nameFa: 'اتاق ارزیابی',
    purposeEn: 'Standard questionnaires, reviewed with a professional.',
    purposeFa: 'پرسش‌نامه‌های استاندارد، بررسی‌شده با متخصص.',
    accentHex: '#e0b48f',
    furniture: 'assessment-desk',
    angleDeg: 180,
  },
  {
    id: 'library',
    nameEn: 'Library & education',
    nameFa: 'کتابخانه و آموزش',
    purposeEn: 'Books, courses and podcasts to read at your own pace.',
    purposeFa: 'کتاب، دوره و پادکست برای خواندن با سرعت خودتان.',
    accentHex: '#d9c58f',
    furniture: 'shelves',
    angleDeg: 225,
  },
  {
    id: 'assistant',
    nameEn: 'AI assistant room',
    nameFa: 'اتاق دستیار هوشمند',
    purposeEn: 'Talk or type. It is an assistant, not a therapist.',
    purposeFa: 'گفت‌وگو یا نوشتن. دستیار است، نه درمانگر.',
    accentHex: '#8fd0c8',
    furniture: 'assistant',
    angleDeg: 270,
  },
  {
    id: 'garden',
    nameEn: 'Healing garden',
    nameFa: 'باغ آرامش',
    purposeEn: 'Trees, water and the sound of the outdoors.',
    purposeFa: 'درخت، آب و صدای فضای باز.',
    accentHex: '#a9d18e',
    furniture: 'garden',
    angleDeg: 315,
  },
];

/** Position on the atrium circle, in scene units. */
export function roomPosition(angleDeg: number, radius = 9): { x: number; z: number } {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: Number((Math.cos(rad) * radius).toFixed(3)), z: Number((Math.sin(rad) * radius).toFixed(3)) };
}

export function roomById(id: string): RoomDefinition {
  return ROOMS.find((room) => room.id === id) ?? ROOMS[0];
}
