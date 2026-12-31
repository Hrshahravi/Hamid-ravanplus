/*
 * Noor's clinical knowledge base.
 *
 * A small, versioned and auditable set of real guideline and reference sources.
 * Each entry carries its organisation, year, kind and official URL, and the
 * points it supports — never a page number or statistic that is not quoted from
 * the source itself. Retrieval is scoped to the active specialty so a child
 * conversation never receives adult medication guidance, and the prompt tells
 * the model to name only the metadata given here and never invent a citation.
 */
import type { Lang, SpecialtyId } from './specialties.ts';

export type KnowledgeKind = 'guideline' | 'reference' | 'manual' | 'research';

export interface KnowledgePoint {
  fa: string;
  en: string;
}

export interface KnowledgeSource {
  id: string;
  title: string;
  organization: string;
  year: number;
  kind: KnowledgeKind;
  url: string;
  specialtyIds: SpecialtyId[];
  /** Short, faithful statements drawn from the source; education only. */
  points: KnowledgePoint[];
  keywords: string[];
}

export const KNOWLEDGE_BASE_VERSION = '2026.12.2';

const point = (fa: string, en: string): KnowledgePoint => ({ fa, en });

export const KNOWLEDGE_SOURCES: KnowledgeSource[] = [
  {
    id: 'dsm5tr',
    title: 'Diagnostic and Statistical Manual of Mental Disorders, Fifth Edition, Text Revision (DSM-5-TR)',
    organization: 'American Psychiatric Association',
    year: 2022,
    kind: 'reference',
    url: 'https://www.psychiatry.org/psychiatrists/practice/dsm',
    specialtyIds: [
      'adult-individual',
      'child',
      'adolescent',
      'adult-grief',
      'child-grief',
      'anxiety-stress',
      'trauma',
      'couples-family',
    ],
    points: [
      point(
        'معیارهای DSM-5-TR فقط توسط clinician دارای مجوز برای تشخیص به کار می‌رود؛ در گفت‌وگو فقط برای آموزش مفاهیم استفاده کن.',
        'DSM-5-TR criteria are applied for diagnosis only by a licensed clinician; use the manual here for education only.',
      ),
      point(
        'سوگ طولانی‌مدت (Prolonged Grief Disorder) در DSM-5-TR معیار و مدت زمانی دارد و ارزیابی آن کار متخصص است.',
        'Prolonged Grief Disorder has DSM-5-TR criteria and a duration requirement; assessing it belongs to a clinician.',
      ),
    ],
    keywords: ['معیار', 'تشخیص', 'طبقه‌بندی', 'سوگ', 'grief', 'criteria', 'diagnosis', 'classification'],
  },
  {
    id: 'icd11',
    title: 'International Classification of Diseases 11th Revision (ICD-11)',
    organization: 'World Health Organization',
    year: 2022,
    kind: 'reference',
    url: 'https://icd.who.int/',
    specialtyIds: [
      'adult-individual',
      'child',
      'adolescent',
      'adult-grief',
      'child-grief',
      'anxiety-stress',
      'trauma',
      'couples-family',
    ],
    points: [
      point(
        'ICD-11 یک طبقه‌بندی جهانی برای توصیف اختلال‌ها و نشانه‌هاست؛ نام بردن از آن تشخیص نیست.',
        'ICD-11 is a global classification for describing disorders and symptoms; naming it is not a diagnosis.',
      ),
      point(
        'ICD-11 سوگ طولانی‌مدت را به‌عنوان یک اختلال مرتبط با فقدان توصیف می‌کند؛ کاربرد تشخیصی آن با متخصص است.',
        'ICD-11 describes prolonged grief as a loss-related disorder; its diagnostic use belongs to a clinician.',
      ),
    ],
    keywords: ['طبقه‌بندی', 'icd', 'نشانه', 'trauma', 'grief', 'symptoms', 'classification'],
  },
  {
    id: 'who-mhgap',
    title: 'mhGAP Intervention Guide 2.0 for mental, neurological and substance use disorders in non-specialized health settings',
    organization: 'World Health Organization',
    year: 2016,
    kind: 'manual',
    url: 'https://www.who.int/publications/i/item/9789241549790',
    specialtyIds: [
      'adult-individual',
      'child',
      'adolescent',
      'adult-grief',
      'child-grief',
      'anxiety-stress',
      'trauma',
      'couples-family',
    ],
    points: [
      point(
        'برای مشکلات خفیف تا متوسط، مداخله‌های روانی‌اجتماعی و آموزشی کوتاه، همراه با پیگیری و ارجاع در صورت نیاز توصیه می‌شود.',
        'For mild to moderate difficulties, brief psychosocial and educational interventions with follow-up and referral when needed are recommended.',
      ),
      point(
        'هر گونه نشانهٔ خطر باید پیش از ادامهٔ مداخله بررسی شود و مسیر ارجاع به خدمات تخصصی باز بماند.',
        'Any sign of risk is checked before continuing and the referral path to specialist care stays open.',
      ),
    ],
    keywords: ['مداخله', 'حمایت', 'ارجاع', 'استرس', 'اضطراب', 'کودک', 'support', 'intervention', 'referral'],
  },
  {
    id: 'nice-cg113',
    title: 'Generalised anxiety disorder and panic disorder in adults: management (CG113)',
    organization: 'National Institute for Health and Care Excellence (NICE)',
    year: 2011,
    kind: 'guideline',
    url: 'https://www.nice.org.uk/guidance/cg113',
    specialtyIds: ['adult-individual', 'adolescent', 'anxiety-stress'],
    points: [
      point(
        'برای اضطراب فراگیر، مداخله‌های روان‌شناختی مانند CBT و درمان گام‌به‌گام بر اساس شدت و ترجیح فرد پیشنهاد می‌شود.',
        'For generalised anxiety, psychological interventions such as CBT are offered in a stepped approach by severity and preference.',
      ),
      point(
        'برای حملهٔ پنیک، CBT متمرکز بر پنیک و راهنمایی دربارهٔ علائم بدنی نقش دارد؛ تصمیم دارویی با پزشک است.',
        'For panic, CBT focused on panic and explanation of physical symptoms has a role; medication decisions belong to a doctor.',
      ),
    ],
    keywords: ['اضطراب', 'پنیک', 'ترس', 'اجتناب', 'cbt', 'anxiety', 'panic', 'worry', 'avoidance'],
  },
  {
    id: 'nice-cg159',
    title: 'Social anxiety disorder: recognition, assessment and treatment (CG159)',
    organization: 'National Institute for Health and Care Excellence (NICE)',
    year: 2013,
    kind: 'guideline',
    url: 'https://www.nice.org.uk/guidance/cg159',
    specialtyIds: ['adult-individual', 'adolescent', 'anxiety-stress'],
    points: [
      point(
        'اضطراب اجتماعی با CBT متمرکز بر مواجهه و بازخورد شناختی مداخله می‌شود؛ خودیاری هدایت‌شده برای موارد خفیف‌تر.',
        'Social anxiety is addressed with CBT including exposure and cognitive work, with guided self-help for milder cases.',
      ),
      point(
        'مواجهه باید تدریجی، برنامه‌ریزی‌شده و با رضایت فرد باشد، نه غافلگیرانه.',
        'Exposure should be gradual, planned and agreed with the person, never a surprise.',
      ),
    ],
    keywords: ['اجتماعی', 'مواجهه', 'شرم', 'social', 'exposure', 'shy', 'judgment'],
  },
  {
    id: 'nice-ng116',
    title: 'Post-traumatic stress disorder (NG116)',
    organization: 'National Institute for Health and Care Excellence (NICE)',
    year: 2018,
    kind: 'guideline',
    url: 'https://www.nice.org.uk/guidance/ng116',
    specialtyIds: ['adult-grief', 'child-grief', 'trauma', 'anxiety-stress'],
    points: [
      point(
        'در ۴ هفتهٔ نخست پس از رویداد، پایش فعال و حمایت عملی پیشنهاد می‌شود و مداخلهٔ تخصصی زودهنگام باید سنجیده باشد.',
        'In the first four weeks after an event, active monitoring and practical support are recommended, and early specialist intervention is considered carefully.',
      ),
      point(
        'برای PTSD، درمان متمرکز بر تروما مانند TF-CBT (از جمله برای کودکان) یا EMDR توسط درمانگر آموزش‌دیده ارائه می‌شود.',
        'For PTSD, trauma-focused therapy such as TF-CBT (including for children) or EMDR is delivered by a trained therapist.',
      ),
    ],
    keywords: ['تروما', 'کابوس', 'فلش', 'ptsd', 'کودک', 'trauma', 'flashback', 'nightmare', 'child'],
  },
  {
    id: 'nice-ng222',
    title: 'Depression in adults: treatment and management (NG222)',
    organization: 'National Institute for Health and Care Excellence (NICE)',
    year: 2022,
    kind: 'guideline',
    url: 'https://www.nice.org.uk/guidance/ng222',
    specialtyIds: ['adult-individual', 'adolescent', 'adult-grief', 'anxiety-stress'],
    points: [
      point(
        'شدت افسردگی و ترجیح فرد تعیین‌کنندهٔ انتخاب مداخله است و تصمیم دربارهٔ دارو با پزشک است.',
        'Depression severity and the person’s preference guide the intervention, and medication decisions belong to a doctor.',
      ),
      point(
        'گزینه‌های روان‌شناختی و پیگیری منظم برای سنجش پیشرفت در برنامهٔ مراقبت جای دارند.',
        'Psychological options and regular follow-up to review progress are part of the care plan.',
      ),
    ],
    keywords: ['افسردگی', 'خلق', 'بی‌حال', 'دارو', 'depression', 'mood', 'low', 'medication'],
  },
  {
    id: 'nice-ng134',
    title: 'Depression in children and young people: identification and management (NG134)',
    organization: 'National Institute for Health and Care Excellence (NICE)',
    year: 2019,
    kind: 'guideline',
    url: 'https://www.nice.org.uk/guidance/ng134',
    specialtyIds: ['child', 'adolescent'],
    points: [
      point(
        'ارزیابی کودک و نوجوان باید چند زمینه را در نظر بگیرد: خانه، مدرسه، همسالان و سلامت جسمی.',
        'Assessment of a child or young person considers several settings: home, school, peers and physical health.',
      ),
    ],
    keywords: ['کودک', 'نوجوان', 'مدرسه', 'خواب', 'child', 'adolescent', 'school', 'teen', 'depression'],
  },
  {
    id: 'nice-ng26',
    title: 'Children’s attachment: attachment in children and young people at risk (NG26)',
    organization: 'National Institute for Health and Care Excellence (NICE)',
    year: 2015,
    kind: 'guideline',
    url: 'https://www.nice.org.uk/guidance/ng26',
    specialtyIds: ['child', 'child-grief', 'couples-family'],
    points: [
      point(
        'در کودکان تحت فشار یا پس از جدایی و فقدان، ثبات مراقب و روال پیش‌بینی‌پذیر نقش حمایتی مهمی دارد.',
        'For children under stress or after separation and loss, caregiver stability and predictable routine play an important supportive role.',
      ),
    ],
    keywords: ['دلبستگی', 'فقدان', 'جدایی', 'مراقب', 'attachment', 'loss', 'separation', 'caregiver'],
  },
  {
    id: 'nice-ng87',
    title: 'Attention deficit hyperactivity disorder: diagnosis and management (NG87)',
    organization: 'National Institute for Health and Care Excellence (NICE)',
    year: 2018,
    kind: 'guideline',
    url: 'https://www.nice.org.uk/guidance/ng87',
    specialtyIds: ['child', 'adolescent', 'adult-individual'],
    points: [
      point(
        'تشخیص ADHD فقط توسط متخصص آموزش‌دیده و با اطلاعات چند منبع (خانه، مدرسه و مشاهدهٔ بالینی) انجام می‌شود و نباید از یک پیام یا یک گزارش گرفته شود.',
        'ADHD diagnosis is made only by a trained specialist using information from several sources (home, school and clinical observation), never from one message or one report.',
      ),
      point(
        'در ارزیابی توجه، خواب، شنوایی و بینایی، استرس مدرسه و سایر توضیح‌های ممکن هم بررسی می‌شوند.',
        'Assessment of attention also considers sleep, hearing and vision, school stress and other possible explanations.',
      ),
    ],
    keywords: ['تمرکز', 'توجه', 'بیش‌فعالی', 'املا', 'مدرسه', 'adhd', 'attention', 'focus', 'hyperactivity', 'school'],
  },
  {
    id: 'nice-cg158',
    title: 'Antisocial behaviour and conduct disorders in children and young people: recognition and management (CG158)',
    organization: 'National Institute for Health and Care Excellence (NICE)',
    year: 2013,
    kind: 'guideline',
    url: 'https://www.nice.org.uk/guidance/cg158',
    specialtyIds: ['child', 'adolescent', 'couples-family'],
    points: [
      point(
        'در مشکلات رفتاری کودک و نوجوان، ارزیابی شامل چند زمینه (خانه، مدرسه و همسالان) و توجه به نقش مراقب و الگوهای تعامل خانوادگی است.',
        'For behavioural difficulties in children and young people, assessment covers several settings (home, school and peers) and considers the caregiver role and family interaction patterns.',
      ),
      point(
        'مداخله‌های والد‌محور و آموزش مدیریت والدین در سنین کودکی جایگاه اصلی دارند و باید با مشارکت خانواده باشند.',
        'Parent-focused interventions and parent management training are central in childhood and should involve the family.',
      ),
    ],
    keywords: ['رفتار', 'پرخاشگری', 'والدین', 'مدیریت والدین', 'خانواده', 'conduct', 'behaviour', 'parent', 'aggression'],
  },
  {
    id: 'who-stress',
    title: 'WHO guidelines on conditions specifically related to stress',
    organization: 'World Health Organization',
    year: 2013,
    kind: 'guideline',
    url: 'https://www.who.int/publications/i/item/9789241505406',
    specialtyIds: ['trauma', 'adult-grief', 'child-grief', 'anxiety-stress'],
    points: [
      point(
        'برای نشانه‌های استرس حاد و سوگ، مداخله‌های روانی‌اجتماعی حمایتی و پایدارسازی توصیه می‌شود و مداخلهٔ زودهنگام باید به‌روشنی توضیح داده شود.',
        'For acute stress symptoms and bereavement, supportive psychosocial care and stabilisation are recommended, and early intervention should be clearly explained.',
      ),
      point(
        'مداخله‌های روان‌شناختی متمرکز بر رویداد برای بزرگسالان با نشانه‌های PTSD یا استرس حادِ پایدار توصیه شده‌اند و برای کودکان نیازمند ارجاع تخصصی‌اند.',
        'Focused psychological interventions are recommended for adults with persistent PTSD or acute stress symptoms, with specialist referral for children.',
      ),
    ],
    keywords: ['تروما', 'استرس حاد', 'سوگ', 'فقدان', 'trauma', 'acute stress', 'bereavement', 'grief', 'flashback'],
  },
  {
    id: 'who-pfa',
    title: 'Psychological first aid: Guide for field workers',
    organization: 'World Health Organization, War Trauma Foundation and World Vision International',
    year: 2011,
    kind: 'manual',
    url: 'https://www.who.int/publications/i/item/9789241548205',
    specialtyIds: ['adult-grief', 'child-grief', 'trauma', 'anxiety-stress'],
    points: [
      point(
        'کمک‌های اولیهٔ روان‌شناختی بر شنیدن فعال، آرام‌سازی، اتصال به حمایت و نیازهای پایه تمرکز دارد و از وادار کردن فرد به بازگویی جزئیات جلوگیری می‌کند.',
        'Psychological first aid focuses on active listening, calming, connecting to support and basic needs, and avoids pressing the person to retell details.',
      ),
      point(
        'برای کودک و نوجوان، حمایت از مراقب و حفظ روال و امنیت بخش اصلی کمک اولیه است.',
        'For children and adolescents, supporting the caregiver and protecting routine and safety are central to first aid.',
      ),
    ],
    keywords: ['کمک اولیه', 'حمایت', 'آرام‌سازی', 'کودک', 'مراقب', 'first aid', 'support', 'calming', 'child', 'caregiver'],
  },
];

const SOURCE_BY_ID = new Map(KNOWLEDGE_SOURCES.map((source) => [source.id, source]));

export function knowledgeSource(id: string): KnowledgeSource | null {
  return SOURCE_BY_ID.get(id) ?? null;
}

/**
 * The sources for one specialty, best match first. An entry from another
 * specialty is never returned, so knowledge does not leak across rooms.
 */
export function retrieveKnowledge(
  specialtyId: SpecialtyId | null,
  text: string,
  limit = 2,
): KnowledgeSource[] {
  if (!specialtyId) return [];
  const query = text.toLowerCase();
  const allowed = KNOWLEDGE_SOURCES.filter((source) => source.specialtyIds.includes(specialtyId));
  const scored = allowed.map((source, index) => {
    let score = 0;
    for (const keyword of source.keywords) {
      if (query.includes(keyword.toLowerCase())) score += 2;
    }
    // Lower index = foundational reference; useful when nothing matches.
    return { source, score, index };
  });
  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return scored.slice(0, Math.max(0, limit)).map((entry) => entry.source);
}

/** The retrieved knowledge as prompt lines with their metadata. */
export function knowledgePrompt(
  specialtyId: SpecialtyId | null,
  text: string,
  lang: Lang,
): string | null {
  const sources = retrieveKnowledge(specialtyId, text, 2);
  if (sources.length === 0) return null;
  const fa = lang === 'fa';
  const lines = sources.map((source) => {
    const pointText = source.points[0]?.[lang] ?? '';
    return [
      `- ${source.organization} (${source.year}) — ${source.title} [${source.kind}]`,
      `  ${source.url}`,
      pointText ? `  ${fa ? 'نکته' : 'Point'}: ${pointText}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  });
  return [
    fa
      ? `دانش زمینه‌ای تخصصی (نسخهٔ ${KNOWLEDGE_BASE_VERSION}) — فقط برای زمینه؛ فقط اگر لازم بود نام همین منابع را بگو و هیچ منبع، عدد یا نقل‌قولی از خودت نساز:`
      : `Specialty background knowledge (version ${KNOWLEDGE_BASE_VERSION}) — for context only; name only these sources when needed and never invent a citation, number or quote:`,
    ...lines,
  ].join('\n');
}
