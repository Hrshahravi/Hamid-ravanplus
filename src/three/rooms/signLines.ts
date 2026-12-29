/** Every door carries its Persian title and nothing else: no number, no code. */
export const SIGN_TITLE_LINES: Record<string, string[]> = {
  'child-adolescent': ['روان‌شناسی کودک', 'و نوجوان'],
  'clinical-psychology': ['ارزیابی', 'روان‌شناختی'],
  'individual-therapy': ['روان‌درمانی', 'فردی'],
  'couples-family': ['زوج‌درمانی، طلاق', 'و خانواده'],
  'sex-therapy': ['مدیتیشن', 'و آرام‌سازی'],
  'anxiety-stress': ['گروه‌درمانی'],
  'trauma-grief': ['درمان تروما', 'و سوگ'],
  addiction: ['درمان اعتیاد', 'و رفتارهای اجباری'],
};

export const SIGN_ATLAS_ROOM_ORDER = [
  'child-adolescent',
  'clinical-psychology',
  'individual-therapy',
  'couples-family',
  'sex-therapy',
  'anxiety-stress',
  'trauma-grief',
  'addiction',
] as const;
