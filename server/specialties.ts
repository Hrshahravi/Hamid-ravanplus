/*
 * Noor's specialty configurations.
 *
 * One Noor, one identity, one safety layer — and eight specialty configurations
 * that change what she assesses, how she formulates a difficulty and which
 * evidence-informed next step she offers. The clinic's eight rooms keep their
 * own ids and names; a room chooses its default specialty and clear content
 * cues (age, loss, trauma, anxiety, relationship) can select the matching
 * sub-specialty, such as child and adolescent grief inside the child room.
 *
 * Nothing here grants clinical authority: every profile keeps the no-diagnosis,
 * no-medication and human-referral rules from companion.ts and governance.ts.
 */
import { ROOMS } from '../src/three/rooms/roomsData.ts';
import type { Message } from './aiGateway.ts';

export type SpecialtyId =
  | 'adult-individual'
  | 'child'
  | 'adolescent'
  | 'adult-grief'
  | 'child-grief'
  | 'anxiety-stress'
  | 'trauma'
  | 'couples-family';

export type Lang = 'fa' | 'en';

export interface Bilingual {
  fa: string;
  en: string;
}

export interface AgeBandGuidance {
  id: string;
  range: string;
  label: Bilingual;
  guidance: Bilingual;
}

export interface SpecialtyProfile {
  id: SpecialtyId;
  nameFa: string;
  nameEn: string;
  /** The clinic rooms in which this specialty is the default or a cue match. */
  roomIds: string[];
  scope: Bilingual;
  approaches: Bilingual[];
  /** Focused assessment domains: what to ask only when it is still unknown. */
  assessment: Bilingual[];
  interview: Bilingual[];
  interventions: Bilingual[];
  /** Optional developmental-stage guidance for child and adolescent specialties. */
  ageBands?: AgeBandGuidance[];
  safety: Bilingual[];
  referral: Bilingual[];
  knowledgeIds: string[];
}

const item = (fa: string, en: string): Bilingual => ({ fa, en });

export const SPECIALTY_PROFILES: SpecialtyProfile[] = [
  {
    id: 'adult-individual',
    nameFa: 'روان‌درمانی فردی بزرگسال',
    nameEn: 'Adult individual psychology',
    roomIds: ['individual-therapy', 'clinical-psychology', 'addiction'],
    scope: item(
      'بزرگسال دربارهٔ احساس‌ها، الگوهای تکرارشونده، عزت‌نفس، روابط و تغییرهای زندگی گفت‌وگو می‌کند؛ این یک همراهی حمایتی و آموزشی است، نه روان‌درمانی.',
      'An adult talking about feelings, repeating patterns, self-esteem, relationships and life transitions; supportive psychoeducation, not psychotherapy.',
    ),
    approaches: [
      item('CBT: موقعیت، فکر، احساس و رفتاری که بعد می‌آید', 'CBT: situation, thought, feeling and what follows'),
      item('ACT: ارزش‌ها، فاصله‌گرفتن از فکر و پذیرش احساس', 'ACT: values, defusion and willingness to feel'),
      item('الگوهای طرحواره‌ای: یک نیاز قدیمی که در رابطه‌ها تکرار می‌شود', 'Schema-informed patterns: an early need repeating in relationships'),
      item('مصاحبهٔ انگیزشی: اهمیت و اعتماد به تغییر با کلمات خودِ فرد', 'Motivational interviewing: importance and confidence in the person’s words'),
    ],
    assessment: [
      item('نگرانی اصلی چیست و فرد چه چیزی را متفاوت می‌خواهد؟', 'What is the main concern and what would the person like to be different?'),
      item('یک مثال مشخص از هفتهٔ گذشته: چه شد، چه حسی آمد، بعد چه کرد؟', 'One concrete example from the last week: what happened, what came up, what followed?'),
      item('اثر آن بر کار، خواب، خلق، عزت‌نفس و روابط چقدر است؟', 'How much does it affect work, sleep, mood, self-esteem and relationships?'),
      item('الگوهای تکرارشونده در روابط، مرزها و تنظیم هیجان', 'Repeating patterns in relationships, boundaries and emotion regulation'),
      item('تغییرهای زندگی، نقاط قوت، حمایت‌ها و کاری که تا حالا امتحان کرده چیست؟', 'Life transitions, strengths, supports and what has already been tried'),
      item('نشانه‌های خطر یا ناامنی وجود دارد؟', 'Any risk to safety or signs of danger?'),
    ],
    interview: [
      item('هر بار یک پرسش هدفمند؛ اول بازگویی، بعد پرسش، بعد یک پیشنهاد.', 'One focused question at a time: reflect first, then ask, then offer one step.'),
      item('پرسش را به همان چیزی که فرد گفته گره بزن و از پرسیدن پرسش تکراری بپرهیز.', 'Tie each question to the person’s own words and never re-ask an answered question.'),
    ],
    interventions: [
      item('ثبت فکر سه‌ستونی با کلمات خودِ فرد', 'A three-column thought record in the person’s own words'),
      item('یک اقدام کوچک هم‌راستا با ارزش، قابل انجام در همین هفته', 'One small values-consistent action possible this week'),
      item('یک مهارت تنظیم هیجان یا حل مسئلهٔ گام‌به‌گام', 'One emotion-regulation or step-by-step problem-solving skill'),
      item('یک تمرین خودشفقتی کوتاه یا روشن‌کردن مرز در یک موقعیت مشخص', 'One brief self-compassion practice or clarifying a boundary in one situation'),
    ],
    safety: [
      item('بدون تشخیص و بدون نظر دارویی؛ پردازش تروما در چت انجام نمی‌شود.', 'No diagnosis and no medication advice; trauma processing is not done in chat.'),
      item('اگر خطر جانی یا ناامنی باشد، تمرین کنار گذاشته می‌شود و ارجاع فوری داده می‌شود.', 'Risk to life or unsafe surroundings ends the exercise and brings immediate referral.'),
    ],
    referral: [
      item('خطر برای زندگی، خودآسیبی یا ناتوانی در حفظ امنیت خود', 'Risk to life, self-harm or inability to stay safe'),
      item('علائم شدید یا ناگهانی، روان‌پریشی، شیدایی یا تجزیه که نیاز به ارزیابی دارد', 'Severe or sudden symptoms, psychosis, mania or dissociation needing assessment'),
      item('مصرف مشکل‌ساز ماده یا اثر شدید بر کار و روابط که درمان تخصصی می‌خواهد', 'Problematic substance use or severe impact on work and relationships needing specialist care'),
    ],
    knowledgeIds: ['nice-ng222', 'nice-cg113', 'nice-ng87', 'who-mhgap', 'who-pfa', 'dsm5tr', 'icd11'],
  },
  {
    id: 'child',
    nameFa: 'روان‌شناسی کودک',
    nameEn: 'Child psychology',
    roomIds: ['child-adolescent'],
    scope: item(
      'همراهی والد، مراقب یا کودک دربارهٔ احساس‌ها، رفتار، مدرسه و خانواده؛ با زبان کودک و بدون برچسب یا تشخیص.',
      'Support for a parent, caregiver or child about feelings, behaviour, school and family life, in a child’s language and without labels.',
    ),
    approaches: [
      item('روان‌شناسی رشد: چه چیزی در این سن انتظار می‌رود و چه چیزی نیاز به ارزیابی دارد', 'Developmental psychology: what fits this age and what needs assessment'),
      item('بازی‌درمانی و روایت: بیان احساس با بازی، نقاشی و داستان', 'Play and narrative approaches: feelings through play, drawing and story'),
      item('CBT کودک: احساس، فکر و کار در کلمات خودِ کودک', 'Child CBT: feeling, thought and action in the child’s words'),
      item('آموزش مدیریت والدین و رفتاردرمانی: یک گام کوچک و قابل تکرار', 'Parent management training and behavioural steps: one small repeatable step'),
      item('دلبستگی و نظام خانواده: ثبات مراقب، روال و هماهنگی خانه و مدرسه', 'Attachment and family systems: caregiver stability, routine and home–school coordination'),
    ],
    assessment: [
      item('سن کودک و اینکه چه کسی می‌نویسد', 'The child’s age and who is writing'),
      item('شرح دقیق رفتار یا مشکل، در خانه و مدرسه و از چه زمانی', 'A specific description of the difficulty at home and school, and since when'),
      item('خواب، تغذیه، بازی، دوستان، زورگویی و روال روزانه', 'Sleep, eating, play, friends, bullying and daily routine'),
      item('تاریخچهٔ رشدی، گفتار و زبان، شنوایی و بینایی و پیشرفت تحصیلی', 'Developmental history, speech and language, hearing and vision and school progress'),
      item('توجه و تمرکز در موقعیت‌های مختلف، تکالیف و گزارش معلم (بدون برچسب)', 'Attention and focus across settings, homework and teacher reports (without labels)'),
      item('نقاط قوت کودک، نگرانی اصلی مراقب و تغییرهای تازه در خانواده', 'The child’s strengths, the caregiver’s main concern and recent family changes'),
    ],
    interview: [
      item('هر بار یک پرسش؛ به‌جای برچسب، رفتار قابل مشاهده را بپرس.', 'One question at a time; ask about observable behaviour rather than a label.'),
      item('هرگز از کودک نخواه در چت آسیب یا سوءرفتار را با جزئیات تعریف کند.', 'Never ask a child in chat to describe abuse or harm in detail.'),
    ],
    interventions: [
      item('نام‌گذاری احساس با واژه‌های ساده و مشترک', 'Naming feelings with simple shared words'),
      item('روال آرام‌سازی و برنامهٔ تصویری قابل پیش‌بینی', 'A predictable wind-down routine or visual schedule'),
      item('یک گام رفتاری کوچک با تشویق خودِ کودک و همراهی والد', 'One small behavioural step with the child’s choice and caregiver support'),
      item('یک مهارت فرزندپروری: توصیف رفتار، اعتباربخشی و سپس مرز روشن', 'One parenting skill: describe the behaviour, validate, then state a clear limit'),
      item('هماهنگی با مدرسه: یک پرسش یا مشاهدهٔ مشخص برای معلم، بدون برچسب', 'School coordination: one specific question or observation for the teacher, without labelling'),
    ],
    ageBands: [
      {
        id: 'early-childhood',
        range: '3–6',
        label: item('اوایل کودکی', 'Early childhood'),
        guidance: item(
          'زبان ساده، بازی و روال؛ والد را مربی بدان و از انتظارهای بزرگسالانه پرهیز کن.',
          'Simple language, play and routine; coach the parent and avoid adult expectations.',
        ),
      },
      {
        id: 'school-age',
        range: '7–12',
        label: item('سن مدرسه', 'School age'),
        guidance: item(
          'مدرسه، دوستان، زورگویی، قوانین خانه و تصویر از خود را بسنج؛ توانمندی‌ها را بشناس و در ارزیابی توجه/یادگیری از چند منبع (خانه و مدرسه) استفاده کن.',
          'Assess school, peers, bullying, home rules and self-image; note strengths and use multiple sources (home and school) for attention/learning questions.',
        ),
      },
    ],
    safety: [
      item('بدون تشخیص یا برچسب؛ ارزیابی شنوایی، یادگیری یا رشدی کار متخصص است.', 'No diagnosis or label; hearing, learning or developmental assessment belongs to a clinician.'),
      item('ایمنی کودک مقدم است؛ نشانهٔ آسیب یا خشونت به مسیر حمایت از کودک می‌رود.', 'Child safety comes first; any sign of abuse goes straight to safeguarding.'),
    ],
    referral: [
      item('نگرانی رشدی، یادگیری یا مدرسه که ارزیابی می‌خواهد', 'A developmental, learning or school concern needing assessment'),
      item('خودآسیبی، خطر، پسرفت شدید یا ناتوانی مراقب در تأمین امنیت', 'Self-harm, risk, severe regression or a caregiver unable to keep the child safe'),
      item('زورگویی ماندگار، امتناع از مدرسه یا بدترشدن نشانه‌های افسردگی یا اضطراب', 'Persistent bullying, school refusal or worsening anxiety or depression signs'),
    ],
    knowledgeIds: ['nice-ng87', 'nice-ng134', 'nice-cg158', 'nice-ng26', 'who-mhgap', 'dsm5tr', 'icd11'],
  },
  {
    id: 'adolescent',
    nameFa: 'روان‌شناسی نوجوان',
    nameEn: 'Adolescent psychology',
    roomIds: ['child-adolescent'],
    scope: item(
      'همراهی نوجوان یا والد دربارهٔ هویت، هیجان‌ها، دوستان، مدرسه و خانواده، با احترام به حریم نوجوان.',
      'Support for an adolescent or parent about identity, emotions, peers, school and family, respecting the teenager’s privacy.',
    ),
    approaches: [
      item('رشد نوجوان و شکل‌گیری هویت', 'Adolescent development and identity formation'),
      item('اضطراب و خلق نوجوان با CBT نوجوان‌محور', 'Adolescent anxiety and mood with developmentally adapted CBT'),
      item('روابط با همسالان، زورگویی و مهارت ارتباط قاطعانه', 'Peer relationships, bullying and assertive communication'),
      item('تنظیم هیجان، خواب و مدیریت استرس تحصیلی', 'Emotion regulation, sleep and academic stress management'),
      item('گفت‌وگوی خانوادگی و مصاحبهٔ انگیزشی برای تغییرهای خودخواسته', 'Family communication and motivational interviewing for self-chosen change'),
    ],
    assessment: [
      item('سن نوجوان و اینکه خودش می‌نویسد یا والد', 'The adolescent’s age and whether they are writing or a parent is'),
      item('مشکل اصلی در چه موقعیتی است: مدرسه، دوستان، خانه یا خواب؟', 'Where the main difficulty shows up: school, peers, home or sleep?'),
      item('خلق، تحریک‌پذیری، کناره‌گیری یا تغییر رفتار از چه زمانی', 'Mood, irritability, withdrawal or behaviour change and since when'),
      item('استرس تحصیلی، صفحه‌ها و خواب شبانه', 'Academic stress, screens and sleep'),
      item('زورگویی، دوستی‌ها، تعارض خانوادگی و هویت/تصویر از خود', 'Bullying, friendships, family conflict and identity or self-image'),
      item('ایمنی، خودآسیبی یا فکر آسیب به خود و سابقهٔ مصرف', 'Safety, self-harm or harm-related thoughts and substance use history'),
    ],
    interview: [
      item('لحن غیرقضاوتی و محترم؛ حریم نوجوان را در برابر والد حفظ کن.', 'A non-judgemental tone; protect the teenager’s privacy with the parent.'),
      item('یک پرسش در هر پیام و پرداختن به همان چیزی که نوجوان گفته.', 'One question per message, following what the teenager actually said.'),
    ],
    interventions: [
      item('ثبت فکر و انتخاب یک اقدام کوچک در موقعیت سخت', 'A thought check and one small action in a hard moment'),
      item('برنامهٔ خواب و مرز صفحه در شب', 'A sleep and screen-boundary routine'),
      item('یک جملهٔ ارتباطی برای گفت‌وگو با والد یا دوست', 'One communication sentence for a parent or friend'),
      item('یک گام رفتاری تدریجی برای موقعیت اجتناب‌شدهٔ مدرسه یا جمع', 'One small gradual step toward an avoided school or social situation'),
    ],
    safety: [
      item('بدون تشخیص؛ نشانه‌های خطر جدی گرفته می‌شود و به بزرگ‌سال/متخصص ارجاع می‌شود.', 'No diagnosis; risk signs are taken seriously and referred to an adult or clinician.'),
      item('اگر سوءرفتار یا خشونت مطرح شود، اول امنیت و مسیر حمایت.', 'If abuse or violence comes up, safety and safeguarding come first.'),
    ],
    referral: [
      item('خودآسیبی، فکر خودکشی، کناره‌گیری شدید یا ترک تحصیل', 'Self-harm, suicidal thoughts, severe withdrawal or school refusal'),
      item('مصرف مواد، پرخاشگری شدید یا تغییر ناگهانی عملکرد', 'Substance use, severe aggression or sudden decline in functioning'),
      item('زورگویی ماندگار، بی‌خوابی شدید یا نشانه‌های افسردگی که بیش از دو هفته ادامه دارد', 'Persistent bullying, severe insomnia or depressive signs lasting over two weeks'),
    ],
    knowledgeIds: ['nice-ng134', 'nice-ng222', 'nice-cg113', 'nice-cg158', 'who-mhgap', 'who-pfa', 'dsm5tr', 'icd11'],
  },
  {
    id: 'adult-grief',
    nameFa: 'سوگ و فقدان بزرگسال',
    nameEn: 'Grief and bereavement (adults)',
    roomIds: ['trauma-grief'],
    scope: item(
      'همراهی فرد بزرگسال پس از فقدان؛ سوگ، فقدان تروماتیک، سوگ پیش‌بینی‌شده، احساس گناه بازمانده و بازسازی معنا.',
      'Support for an adult after a loss: bereavement, traumatic loss, anticipatory grief, survivor guilt and meaning reconstruction.',
    ),
    approaches: [
      item('مدل دوفرایندی: نوسان میان پرداختن به سوگ و ادامهٔ زندگی روزمره', 'Dual process: moving between grief and everyday life'),
      item('پیوندهای پیوسته: رابطهٔ ادامه‌دار با کسی که از دست رفته', 'Continuing bonds: a continued relationship with the person who died'),
      item('بازسازی معنا و پذیرش احساس گناه یا خشم بدون قضاوت', 'Meaning reconstruction and accepting guilt or anger without judgement'),
      item('سوگ تروماتیک با احتیاط و اولویت آرام‌سازی', 'Traumatic grief approached gently, stabilisation first'),
      item('درمان متمرکز بر سوگ (مانند CBT سوگ) توسط درمانگر آموزش‌دیده برای سوگ پیچیده یا طولانی‌مدت', 'Grief-focused therapy such as grief CBT by a trained therapist for complicated or prolonged grief'),
    ],
    assessment: [
      item('چه کسی و چه رابطه‌ای؛ برای فرد چه معنایی داشت؟', 'Who the person was and what the relationship meant'),
      item('نوع فقدان: همسر، والد، فرزند یا دوست؟', 'The type of loss: spouse, parent, child or friend?'),
      item('چه مدت گذشته و شرایط فقدان چگونه بود: ناگهانی، تروماتیک یا پیش‌بینی‌شده؟', 'How long ago it was and the circumstances: sudden, traumatic or anticipated?'),
      item('احساس گناه بازمانده، خشم یا حرف‌های ناگفته چقدر حضور دارد؟', 'How present are survivor guilt, anger or unfinished words?'),
      item('نشانه‌های سوگ طولانی‌مدت: اشتیاق شدید، انکار، تلخی، بی‌معنایی و اختلال در نقش‌ها', 'Prolonged grief signs: intense yearning, avoidance, bitterness, loss of meaning and role disruption'),
      item('خواب، اشتها، کار و ارتباط با دیگران این روزها چگونه است؟', 'How are sleep, appetite, work and contact with people these days?'),
      item('حمایت اطرافیان، سوگ سایر اعضای خانواده و نشانه‌های خطر یا بی‌توجهی به خود', 'Support around them, other family members’ grief and any risk or self-neglect'),
    ],
    interview: [
      item('اجازه بده از سوگ بگوید؛ هرگز نپرس جزئیات تروماتیک را تعریف کند.', 'Let the person speak of the loss; never ask for traumatic details.'),
      item('هیچ جدول زمانی تحمیل نکن و نگو باید بگذرد یا ادامه دهد.', 'Impose no timetable; never say they should move on.'),
    ],
    interventions: [
      item('یک کار کوچک برای پیوند ادامه‌دار: چیزی که می‌خواست بگوید یا نامه‌ای نانوشته', 'One continuing-bonds step: something they would want to say'),
      item('ریتم دوفرایندی: چند دقیقه سوگ، سپس یک کار کوچک روزمره', 'Dual-process rhythm: a few minutes of grief, then one ordinary task'),
      item('یک تمرین زمین‌گیری حسی برای لحظه‌های شدید', 'A sensory grounding practice for intense moments'),
      item('روان‌آموزی سوگ: توضیح اینکه واکنش‌های متنوع سوگ طبیعی‌اند و زمان‌بندی ثابت ندارند', 'Grief psychoeducation: varied grief reactions are normal and have no fixed timetable'),
      item('یک گفت‌وگوی کوتاه خانوادگی برای به اشتراک گذاشتن فقدان، اگر خانواده امن است', 'One short family conversation to share the loss, if the family is safe'),
    ],
    safety: [
      item('سوگ را درمان نکن و جزئیات آسیب را بازپرسی نکن؛ سوگ طولانی‌مدت نیاز به ارزیابی دارد.', 'Do not process trauma or interrogate details; prolonged grief needs professional assessment.'),
      item('هر اشاره به مرگ یا آسیب به خود، مسیر بحران را باز می‌کند.', 'Any reference to death or self-harm opens the crisis path.'),
      item('سوگ کودک در خانواده را با زبان بزرگسالانه یا درمان بزرگسال‌سالار هدایت نکن.', 'Do not direct a child’s grief in the family with adult language or adult-style therapy.'),
    ],
    referral: [
      item('سوگ طولانی‌مدت یا ناتوان‌کننده، اختلال در کار و سلامت روزمره', 'Prolonged or disabling grief affecting daily function'),
      item('فقدان تروماتیک، فقدان اخیر و خشونت، خطر برای زندگی یا سوءرفتار با کودک', 'Traumatic loss, recent violent loss, risk to life or a child at risk'),
      item('افسردگی همزمان، وابستگی به ماده یا نشانه‌های شدید که به درمان تخصصی نیاز دارد', 'Co-occurring depression, substance use or severe symptoms needing specialist treatment'),
    ],
    knowledgeIds: ['dsm5tr', 'icd11', 'nice-ng116', 'who-mhgap', 'who-stress', 'who-pfa', 'nice-ng222'],
  },
  {
    id: 'child-grief',
    nameFa: 'سوگ کودک و نوجوان',
    nameEn: 'Child and adolescent grief',
    roomIds: ['child-adolescent', 'trauma-grief'],
    scope: item(
      'تخصص فرعی سوگ در کودک و نوجوان: درک رشدی مرگ، فقدان والد یا خواهر و برادر، فقدان ناگهانی، بازی و روایت، اضطراب جدایی، پسرفت و حمایت مراقب.',
      'A dedicated child and adolescent grief sub-specialty: developmental understanding of death, loss of a parent or sibling, sudden loss, play and narrative, separation anxiety, regression and caregiver support.',
    ),
    approaches: [
      item('درک رشدی مرگ در سن کودک و گفتن حقیقت با واژه‌های ساده و متناسب', 'The developmental understanding of death and honest words for the child’s age'),
      item('بازی‌درمانی و روایت: نقاشی، داستان و بازی برای بیان فقدان', 'Play and narrative: drawing, story and play to express the loss'),
      item('روال قابل پیش‌بینی و دلبستگی ایمن پس از فقدان', 'Predictable routine and secure attachment after the loss'),
      item('حمایت مراقب، مدل‌سازی سوگ سالم و هماهنگی با مدرسه', 'Caregiver support, modelling healthy grief and school coordination'),
      item('آموزش روان‌شناختی به مراقب دربارهٔ واکنش‌های رشدی معمول پس از فقدان', 'Psychoeducation for the caregiver about usual developmental grief reactions'),
    ],
    assessment: [
      item('سن و درک کودک از مرگ که تا حالا چه چیزی به او گفته شده', 'The child’s age, their understanding of death and what they have been told'),
      item('چه کسی را از دست داده: والد، خواهر یا برادر، پدربزرگ/مادربزرگ یا دوست؟', 'Who was lost: parent, sibling, grandparent or friend?'),
      item('واکنش‌ها: گریه، خشم، بازی تکراری، اضطراب جدایی، پسرفت، خواب و تغذیه', 'Reactions: crying, anger, repetitive play, separation anxiety, regression, sleep and eating'),
      item('فقدان ناگهانی یا تروماتیک بود و چه کسی مرگ را به کودک گفت؟', 'Whether the loss was sudden or traumatic and who told the child'),
      item('عملکرد مدرسه، تمرکز، دوستان و تغییرهای خانه و مراقب اصلی', 'School functioning, concentration, friends and changes at home or in the main caregiver'),
      item('سوگ خودِ مراقب و ظرفیت او برای همراهی و پاسخ به پرسش‌های کودک', 'The caregiver’s own grief and capacity to support and answer the child’s questions'),
    ],
    interview: [
      item('با مراقب گفت‌وگو کن و هرگز کودک را برای جزئیات فقدان زیر فشار نگذار.', 'Talk with the caregiver; never press the child for details of the loss.'),
      item('برای کودک زیر ۱۲ سال، زبان بازی، نقاشی و داستان را پیشنهاد کن.', 'For a child under 12, offer play, drawing and story language.'),
    ],
    interventions: [
      item('یک جملهٔ صادقانه و امن دربارهٔ مرگ که مراقب می‌تواند با کودک بگوید', 'One honest, safe sentence about death the caregiver can say'),
      item('یک فعالیت بازی یا روایت برای نام‌گذاری احساس', 'One play or narrative activity to name the feeling'),
      item('یک روال کوچک و ثابت شبانه و روزانه برای امنیت و پیش‌بینی‌پذیری', 'One small, fixed bedtime and daily routine for safety and predictability'),
      item('یک تمرین خداحافظی یا شیء یادگاری برای پیوند ادامه‌دار ایمن', 'One goodbye ritual or keepsake for a safe continuing bond'),
      item('هماهنگی با مدرسه برای حمایت بی‌برچسب و بازگشت به روال تحصیلی', 'School coordination for unlabelled support and a return to routine'),
    ],
    ageBands: [
      {
        id: 'infant-toddler',
        range: '0–3',
        label: item('نوزادی و نوپایی', 'Infant and toddler'),
        guidance: item(
          'کودک مفهوم نهایی مرگ را نمی‌فهمد ولی تغییر مراقب و روال را حس می‌کند: ثبات مراقب، در آغوش گرفتن، خواب و بازی تکراری؛ حمایت اصلی از مراقب.',
          'The child does not yet grasp finality but feels changes in caregiver and routine: caregiver consistency, comfort, sleep and repetitive play; support the caregiver first.',
        ),
      },
      {
        id: 'early-childhood',
        range: '4–6',
        label: item('اوایل کودکی', 'Early childhood'),
        guidance: item(
          'تفکر جادویی و سؤال‌های مکرر دربارهٔ مرگ رایج است: پاسخ کوتاه، صادقانه و تکراری؛ بازی و نقاشی برای بیان؛ اطمینان از بی‌تقصیر بودن کودک.',
          'Magical thinking and repeated questions about death are common: short, honest, repeated answers; play and drawing to express feelings; reassure the child it is not their fault.',
        ),
      },
      {
        id: 'school-age',
        range: '7–11',
        label: item('سن مدرسه', 'School age'),
        guidance: item(
          'کودک مرگ را نهایی می‌داند و ممکن است خودش را سرزنش کند یا از جدایی بترسد: بررسی خودسرزنشی، اضطراب جدایی، پسرفت، مدرسه و مشارکت در مراسم؛ روایت و بازی.',
          'The child understands finality and may blame themselves or fear separation: check self-blame, separation anxiety, regression, school and participation in rituals; use narrative and play.',
        ),
      },
      {
        id: 'adolescent',
        range: '12–18',
        label: item('نوجوان', 'Adolescent'),
        guidance: item(
          'فقدان با هویت، استقلال، همسالان و خطر (خودآسیبی/کناره‌گیری) گره می‌خورد: با احترام و محرمانگی، بررسی خلق و خطر، حمایت همسالان و نقش بزرگسال مورد اعتماد.',
          'Grief intersects with identity, autonomy, peers and risk (self-harm/withdrawal): respect privacy, check mood and risk, support peer connection and a trusted adult.',
        ),
      },
    ],
    safety: [
      item('بدون درمان بزرگسال‌سالار با کودک و بدون برچسب؛ حمایت مراقب ضروری است.', 'No adult-style therapy with a child and no label; caregiver support is essential.'),
      item('فقدان ناگهانی یا خشونت‌بار و هر نشانهٔ آسیب‌دیدگی یا خطر ارجاع می‌خواهد.', 'Sudden or violent loss and any sign of trauma or risk needs referral.'),
      item('در صورت خودسرزنشی شدید، پسرفت ماندگار یا اضطراب جدایی ناتوان‌کننده، ارجاع زودتر توصیه می‌شود.', 'Severe self-blame, persistent regression or disabling separation anxiety warrants earlier referral.'),
    ],
    referral: [
      item('پسرفت یا اضطراب جدایی شدید و ماندگار، امتناع از مدرسه یا افت عملکرد', 'Severe persistent regression or separation anxiety, school refusal or falling behind'),
      item('فقدان ناگهانی یا تروماتیک، خودآسیبی، نشانهٔ سوگ پیچیده یا مراقب ناتوان', 'Sudden or traumatic loss, self-harm, complicated grief signs or an unable caregiver'),
      item('افسردگی یا اضطراب همزمان، اختلال خواب یا خوردن ماندگار، یا نیاز خانواده به حمایت', 'Co-occurring depression or anxiety, persistent sleep/eating problems or family needing support'),
    ],
    knowledgeIds: ['nice-ng116', 'nice-ng26', 'nice-ng134', 'nice-ng87', 'who-mhgap', 'who-stress', 'who-pfa', 'dsm5tr', 'icd11'],
  },
  {
    id: 'anxiety-stress',
    nameFa: 'اضطراب و استرس',
    nameEn: 'Anxiety and stress',
    roomIds: ['anxiety-stress', 'sex-therapy'],
    scope: item(
      'همراهی برای اضطراب فراگیر، حملهٔ پنیک، اضطراب اجتماعی، ترس‌های مشخص و استرس؛ با مداخله‌های شواهدمحور و بدون تشخیص.',
      'Support for generalised anxiety, panic symptoms, social anxiety, specific phobias and stress; evidence-informed and without diagnosis.',
    ),
    approaches: [
      item('CBT اضطراب: حلقهٔ ترس، اجتناب، آرام‌شدن کوتاه‌مدت و هزینهٔ آن', 'Anxiety CBT: fear, avoidance, short-term relief and its cost'),
      item('مواجههٔ تدریجی و برنامه‌ریزی‌شدهٔ کوچک، با رضایت فرد', 'Graduated, planned small exposure with the person’s consent'),
      item('ACT و ذهن‌آگاهی: فاصله‌گرفتن از نگرانی و بازگشت به لحظه', 'ACT and mindfulness: defusion from worry and returning to the moment'),
      item('تنفس آرام و تنظیم برانگیختگی، بدون تمرین افراطی', 'Slow breathing and arousal regulation, without intense practice'),
      item('تفکیک عملی اضطراب فراگیر، پنیک، اضطراب اجتماعی و ترس‌های مشخص', 'Distinguishing practically between generalised anxiety, panic, social anxiety and specific fears'),
    ],
    assessment: [
      item('اضطراب در چه موقعیت‌هایی و از چه زمانی رخ می‌دهد؟', 'In which situations and since when anxiety appears?'),
      item('از چه چیزی اجتناب می‌کند یا چه کارهایی برای امنیت انجام می‌دهد؟', 'What does it avoid or what safety behaviours does it use?'),
      item('نشانه‌های بدنی، شروع ناگهانی، خواب، کافئین یا مادهٔ دیگر', 'Physical symptoms, sudden onset, sleep, caffeine or other substances'),
      item('اثر آن بر بیرون‌رفتن از خانه، کار، درس، جمع و روابط', 'Impact on leaving home, work, study, groups and relationships'),
      item('نگرانی‌های فراگیر، ترس از قضاوت یا ترس‌های مشخص', 'Generalised worries, fear of judgement or specific fears'),
      item('آیا نشانهٔ پزشکی یا خطر وجود دارد؟', 'Any medical warning sign or risk?'),
    ],
    interview: [
      item('اول موقعیت و نشانه‌ها را روشن کن، بعد یک مداخلهٔ کوچک پیشنهاد بده.', 'Clarify triggers and symptoms before selecting one small strategy.'),
      item('مواجهه فقط وقتی پیشنهاد می‌شود که فرد آماده باشد و امنیت تأیید شود.', 'Exposure is offered only with consent and once safety is clear.'),
    ],
    interventions: [
      item('ثبت موقعیت‌ها و نشانه‌ها برای شناختن الگو', 'A log of situations and symptoms to see the pattern'),
      item('یک گام کوچک و تدریجی در موقعیت اجتناب‌شده، با برنامه‌ریزی قبلی', 'One tiny planned step toward an avoided situation'),
      item('تمرین تنفس آهسته با بازدم بلندتر و زمان نگرانی مشخص', 'Slow breathing with a longer exhale and a set worry time'),
      item('بازنگری شناختی ملایم: احتمال واقعی، فاجعه‌بارترین تصور و یک اقدام کوچک', 'Gentle cognitive review: realistic likelihood, worst-case thought and one small action'),
      item('کاهش کافئین و مرور خواب به‌عنوان گام‌های حمایتی', 'Reducing caffeine and reviewing sleep as supportive steps'),
    ],
    safety: [
      item('درد قفسه سینه، تنگی نفس ناگهانی یا علائم پزشکی اول به پزشک ارجاع می‌شود.', 'Chest pain, sudden breathlessness or medical signs are referred to a doctor first.'),
      item('بدون تشخیص و بدون نظر دارویی؛ فشار مواجههٔ شدید بدون برنامه ندارد.', 'No diagnosis or medication advice; no forced intense exposure.'),
    ],
    referral: [
      item('حملات پنیک مکرر یا ناتوان‌کننده، اجتناب گسترده یا افسردگی همزمان', 'Recurrent or disabling panic, broad avoidance or accompanying depression'),
      item('نشانهٔ پزشکی، خطر برای زندگی یا نیاز به درمان تخصصی', 'Medical signs, risk to life or need for specialist treatment'),
      item('اضطراب شدید که عملکرد روزانه را متوقف کرده یا به خوددرمانی با ماده کشیده شده است', 'Severe anxiety stopping daily function or leading to substance self-medication'),
    ],
    knowledgeIds: ['nice-cg113', 'nice-cg159', 'nice-ng222', 'who-mhgap', 'who-stress', 'dsm5tr', 'icd11'],
  },
  {
    id: 'trauma',
    nameFa: 'تروما و تجربه‌های دشوار',
    nameEn: 'Trauma and difficult experiences',
    roomIds: ['trauma-grief'],
    scope: item(
      'همراهی آگاه به تروما: ارزیابی امنیت، نشانه‌های PTSD، پایدارسازی و زمین‌گیری، تروماهای مرتبط با سوگ و توجه به تجزیه، بدون بازگویی اجباری.',
      'Trauma-informed support: safety, PTSD symptoms, stabilisation and grounding, grief-related trauma and dissociation awareness, without forced retelling.',
    ),
    approaches: [
      item('اصول آگاه به تروما: امنیت، انتخاب، همکاری و اعتماد', 'Trauma-informed principles: safety, choice, collaboration and trust'),
      item('پنجرهٔ تحمل: بیش‌برانگیختگی، خاموشی و بازگشت به تعادل', 'Window of tolerance: hyperarousal, shutdown and returning to balance'),
      item('پایدارسازی و زمین‌گیری؛ پردازش حافظه کار درمانگر است', 'Stabilisation and grounding; memory processing belongs to a clinician'),
      item('رویکردهای TF-CBT و EMDR با ارجاع به درمانگر آموزش‌دیده', 'TF-CBT and EMDR approaches with referral to a trained therapist'),
      item('تروماهای مرتبط با سوگ: سوگ تروماتیک با اولویت ایمنی و آرام‌سازی', 'Grief-related trauma: traumatic grief with safety and stabilisation first'),
    ],
    assessment: [
      item('آیا همین حالا امن است و کجاست؟ ارزیابی را از امنیت شروع کن.', 'Is the person safe right now? Start from safety.'),
      item('نشانه‌ها: یادآوری‌های ناخواسته، کابوس، اجتناب، برانگیختگی', 'Symptoms: intrusions, nightmares, avoidance, hyperarousal'),
      item('خواب، تمرکز، خلق و عملکرد روزانه', 'Sleep, concentration, mood and daily functioning'),
      item('نشانه‌های تجزیه یا قطع ارتباط با واقعیت', 'Signs of dissociation or feeling detached'),
      item('آیا فقدان یا سوگی با این رویداد گره خورده است؟', 'Is a loss or grief tied to this event?'),
      item('حمایت‌ها و اینکه آیا از صحبت دربارهٔ آنچه اتفاق افتاده احساس امنیت می‌کند؟', 'Supports and whether talking about what happened feels safe'),
    ],
    interview: [
      item('اجازه بگیر و اول بپرس آیا برایش بهتر است ابتدا آرام شود یا صحبت کند.', 'Ask permission and whether settling first or talking feels better.'),
      item('هرگز جزئیات آسیب را بازپرسی نکن و بازگویی اجباری نخواه.', 'Never interrogate details or ask for a forced retelling.'),
    ],
    interventions: [
      item('تمرین زمین‌گیری پنج‌حسی با اجازهٔ توقف', 'Five-sense grounding with permission to stop'),
      item('ظرف امن: نام‌گذاری و کنارگذاری موقت خاطره برای بعد با متخصص', 'A container: naming and parking the memory for later with a professional'),
      item('روال خواب و تنظیم برانگیختگی در روز', 'A sleep routine and daytime arousal regulation'),
      item('روان‌آموزی پنجرهٔ تحمل و نشانه‌های هشدار تجزیه', 'Psychoeducation on the window of tolerance and dissociation warning signs'),
    ],
    safety: [
      item('در چت پردازش تروما، مواجهه یا بازگویی جزئی انجام نمی‌شود.', 'No trauma processing, exposure or detailed retelling in chat.'),
      item('در صورت تجزیه، تشدید علائم یا خطر، گفت‌وگو به ارجاع انسانی می‌رسد.', 'Dissociation, worsening symptoms or risk end in human referral.'),
    ],
    referral: [
      item('تروما پیچیده، تجزیه ماندگار یا ناپایداری شدید', 'Complex trauma, persistent dissociation or severe instability'),
      item('خشونت اخیر، فقدان تروماتیک، خطر برای زندگی یا نیاز به EMDR/TF-CBT', 'Recent violence, traumatic loss, risk to life or need for EMDR/TF-CBT'),
      item('کودک یا نوجوان آسیب‌دیده که به درمان متمرکز بر تروما با مراقب نیاز دارد', 'An affected child or adolescent needing trauma-focused therapy with a caregiver'),
    ],
    knowledgeIds: ['nice-ng116', 'who-mhgap', 'who-stress', 'who-pfa', 'dsm5tr', 'icd11'],
  },
  {
    id: 'couples-family',
    nameFa: 'زوج و خانواده',
    nameEn: 'Couples and family psychology',
    roomIds: ['couples-family'],
    scope: item(
      'همراهی یکی از اعضای رابطه یا زوج با رویکرد سیستمی، بی‌طرفی و توجه به ایمنی رابطه پیش از هر تمرین مشترک.',
      'Support for a person or couple with a systemic, neutral stance, checking the relationship is safe before any joint exercise.',
    ),
    approaches: [
      item('رویکرد هیجان‌محور EFT: چرخهٔ پنهان زیر دعوا', 'Emotionally Focused Therapy: the cycle underneath the argument'),
      item('مفاهیم گاتمن: انتقاد، تحقیر، تدافعی‌بودن و دیوارکشی', 'Gottman-informed concepts: criticism, contempt, defensiveness and stonewalling'),
      item('خانواده‌درمانی سیستمی: مثلث‌ها و نقش نشانه در نظام خانواده', 'Systemic family work: triangles and the symptom’s role in the family'),
      item('دلبستگی و نیازهای بیان‌شده به‌جای سرزنش', 'Attachment needs stated as needs rather than accusations'),
      item('حل تعارض و مهارت‌های ارتباطی، با تمرکز بر نقش خودِ نویسنده', 'Conflict resolution and communication skills focused on the writer’s own part'),
    ],
    assessment: [
      item('چه کسی می‌نویسد و چه کسانی در این رابطه یا خانواده درگیرند؟', 'Who is writing and who is involved in the relationship or family?'),
      item('آخرین موقعیت دشوار چه بود و دقیقاً چه اتفاقی افتاد؟', 'What was the last difficult incident and what happened?'),
      item('هر طرف چه چیزی لازم دارد، به زبان خودش؟', 'What does each person need, in their own words?'),
      item('الگوهای ارتباط، حل تعارض و بازخوردهای تکرارشونده', 'Communication patterns, conflict resolution and repeating feedback loops'),
      item('آیا فضای خانه برای صحبت آزاد امن است؟ نشانه‌های ترس یا کنترل', 'Is it safe to speak freely at home? Signs of fear or control'),
      item('فرزندان، نقش‌ها، تربیت و نقاط قوت رابطه', 'Children, roles, parenting and strengths in the relationship'),
    ],
    interview: [
      item('بی‌طرف بمان؛ هیچ‌کس را مقصر یا حق‌به‌جانب معرفی نکن.', 'Stay neutral; never declare who is right or take a side.'),
      item('قبل از پیشنهاد هر تمرین مشترک، ایمنی و نبود اجبار را بررسی کن.', 'Check safety and the absence of coercion before suggesting any joint exercise.'),
    ],
    interventions: [
      item('شروع نرم‌تر: من احساس می‌کنم… وقتی… به… نیاز دارم', 'A softer start-up: I feel… when… I need…'),
      item('قانون مکث بیست دقیقه‌ای که از قبل توافق شده', 'A pre-agreed twenty-minute pause rule'),
      item('شناسایی یک تلاش برای ارتباط که دیده نشده است', 'Naming one bid for connection that was missed'),
      item('یک قاعدهٔ فرزندپروری مشترک در تعارض‌های خانوادگی، بدون برچسب زدن به کودک', 'One shared parenting rule in family conflict, without labelling the child'),
    ],
    safety: [
      item('با ترس، کنترل، تهدید یا خشونت، تمرین مشترک پیشنهاد نمی‌شود.', 'With fear, control, threats or violence, no joint exercise is suggested.'),
      item('هرگز توصیهٔ ماندن یا جدا شدن نکن و در تصمیم حقوقی و حضانت وارد نشو.', 'Never advise staying or separating, and never rule on legal or custody matters.'),
    ],
    referral: [
      item('اجبار، ارعاب، خشونت فیزیکی یا جنسی یا تعقیب', 'Coercion, intimidation, physical or sexual violence or stalking'),
      item('کودکی که در تعارض قرار می‌گیرد یا در خطر است', 'A child used in the conflict or put at risk'),
      item('تعارض شدید و طولانی، تصمیم حقوقی یا نیاز به درمانگری زوجین/خانواده', 'Severe long-standing conflict, legal decisions or need for couple/family therapy'),
    ],
    knowledgeIds: ['who-mhgap', 'who-pfa', 'nice-ng26', 'nice-cg158', 'dsm5tr', 'icd11'],
  },
];

export const SPECIALTY_IDS: SpecialtyId[] = SPECIALTY_PROFILES.map((profile) => profile.id);

export function specialtyById(id: string | null | undefined): SpecialtyProfile | null {
  if (!id) return null;
  return SPECIALTY_PROFILES.find((profile) => profile.id === id) ?? null;
}

export function specialtyForRoom(room: string | null | undefined): SpecialtyProfile | null {
  if (!room) return null;
  return SPECIALTY_PROFILES.find((profile) => profile.roomIds.includes(room)) ?? null;
}

/* ------------------------------------------------------------ content cues */

const norm = (value: string): string =>
  value
    .replace(/[\u200c\u200d\u200e\u200f\ufeff]/g, '')
    .replace(/\u064a/g, '\u06cc')
    .replace(/\u0643/g, '\u06a9')
    .replace(/\s+/g, ' ')
    .toLowerCase();

const FA_NUMBERS: Record<string, number> = {
  یک: 1, دو: 2, سه: 3, چهار: 4, پنج: 5, شش: 6, هفت: 7, هشت: 8, نه: 9, ده: 10,
  یازده: 11, دوازده: 12, سیزده: 13, چهارده: 14, پانزده: 15, شانزده: 16, هفده: 17, هجده: 18, نوزده: 19,
};
const EN_NUMBERS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
};

const toAsciiDigits = (value: string): string =>
  value.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));

/** The age a message mentions (for a child, adolescent or the writer), if one is stated. */
export function ageFromText(text: string): number | null {
  const value = norm(toAsciiDigits(text));
  const numeric = /(?:^|\s)(\d{1,2})(?:\s*[- ]?\s*(?:ساله|سنه|year|years|yr|y\/o))/.exec(value);
  if (numeric) {
    const age = Number(numeric[1]);
    return age >= 1 && age <= 99 ? age : null;
  }
  for (const table of [FA_NUMBERS, EN_NUMBERS]) {
    for (const [word, age] of Object.entries(table)) {
      const pattern = new RegExp(`(?:^|\\s)${word}\\s*(?:ساله|سنه|year|years)`);
      if (pattern.test(value)) return age;
    }
  }
  return null;
}

const GRIEF_CUES = /فوت|درگذشت|از دست داد|از دست داده|مرگ|فقدان|سوگ|خاکسپاری|\b(died|passed away|death of|lost my|lost her|lost his|bereave|funeral|grief)\b/i;
const TRAUMA_CUES = /تروما|تصادف|حمله|تجاوز|خشونت|کتک|کابوس|فلش ?بک|یادآوری|آسیب شدید|\b(trauma|ptsd|assault|accident|nightmare|flashback|abuse)\b/i;
const ANXIETY_CUES = /اضطراب|استرس|پنیک|وحشت|هراس|نگرانی شدید|حمله عصبی|\b(anxiety|panic|phobia|worried|nervous)\b/i;
const COUPLES_CUES = /همسر|زوج|ازدواج|طلاق|رابطه|دعوا|خانواده|\b(couple|couples|marriage|partner|divorce|relationship|husband|wife)\b/i;
const CHILD_CUES = /کودک|بچه|پسرم|دخترم|مهد|دبستان|\b(child|children|kid|kids|son|daughter|kindergarten|elementary|school-age)\b/i;
const ADOLESCENT_CUES = /نوجوان|دبیرستان|\b(teen|teens|teenager|adolescent|adolescents|high school)\b/i;

export type SpecialityRouteSource = 'room' | 'content' | 'none';

export interface SpecialtyRoute {
  specialty: SpecialtyProfile | null;
  specialtyId: SpecialtyId | null;
  source: SpecialityRouteSource;
  reason: string;
}

function contentSpecialty(text: string, room: string | null, history: readonly Message[]): SpecialtyId | null {
  const value = norm(toAsciiDigits(text));
  const earlier = norm(toAsciiDigits(history.filter((turn) => turn.role === 'user').map((turn) => turn.content).join(' ')));
  const all = `${earlier} ${value}`;
  const age = ageFromText(value) ?? ageFromText(earlier);
  const grief = GRIEF_CUES.test(value) || GRIEF_CUES.test(earlier);
  const trauma = TRAUMA_CUES.test(value) || TRAUMA_CUES.test(earlier);
  const anxiety = ANXIETY_CUES.test(value);
  const couples = COUPLES_CUES.test(value);
  const childMention = CHILD_CUES.test(all);
  const adolescentMention =
    ADOLESCENT_CUES.test(all) || (age !== null && age >= 13 && age <= 18);
  const isChild = (age !== null && age <= 12) || (childMention && !adolescentMention);
  const isAdolescent = !isChild && adolescentMention;

  if (grief && (isChild || (isAdolescent && age !== null))) return 'child-grief';
  if (grief && room === 'trauma-grief') return trauma && !/(سوگ|فقدان|فوت|died|bereave)/i.test(value) ? 'trauma' : 'adult-grief';
  if (grief && (room === 'individual-therapy' || room === null)) return 'adult-grief';
  if (grief && room === 'child-adolescent') return (isAdolescent ? 'adolescent' : 'child') === 'child' ? 'child-grief' : 'adolescent';
  if (isChild && (room === 'trauma-grief' || room === 'child-adolescent' || room === 'anxiety-stress' || room === null)) return 'child';
  if (isAdolescent && (room === 'child-adolescent' || room === 'trauma-grief' || room === 'individual-therapy' || room === null)) return 'adolescent';
  if (room === 'trauma-grief') return trauma ? 'trauma' : null;
  if (room === null || room === 'individual-therapy' || room === 'clinical-psychology') {
    if (trauma) return 'trauma';
    if (couples) return 'couples-family';
    if (anxiety) return 'anxiety-stress';
  }
  if (room === 'anxiety-stress' && couples && age === null) return null;
  return null;
}

/**
 * The specialty Noor answers with: the room's default or a content cue that
 * clearly selects another sub-specialty. Never invents a room or specialty.
 */
export function routeSpecialty(input: {
  room?: string | null;
  text?: string;
  history?: readonly Message[];
}): SpecialtyRoute {
  const room = input.room ?? null;
  const text = input.text ?? '';
  const history = input.history ?? [];
  const content = contentSpecialty(text, room, history);
  if (content) {
    return {
      specialty: specialtyById(content),
      specialtyId: content,
      source: 'content',
      reason: room ? `content cue in room ${room}` : 'content cue',
    };
  }
  const byRoom = specialtyForRoom(room);
  if (byRoom) {
    return { specialty: byRoom, specialtyId: byRoom.id, source: 'room', reason: `room ${room}` };
  }
  return { specialty: null, specialtyId: null, source: 'none', reason: 'no specialty cue' };
}

const list = (items: Bilingual[], lang: Lang, limit = 3): string =>
  items
    .slice(0, limit)
    .map((entry) => `- ${entry[lang]}`)
    .join('\n');

const REASONING_FA =
  'استدلال بالینی (درونی، بدون فهرست‌کردن آن برای فرد): نگرانی اصلی → تخصص و گروه سنی → اطلاعات زمینه‌ای و رشدی که هنوز کم است → پرسش‌های هدفمند و یکی‌یکی → تمایز نشانه‌های گزارش‌شده از فرضیه‌های موقت (هرگز تشخیص) → عوامل خطر و محافظ → انتخاب رویکرد شواهدمحور → پیشنهاد روشن و عملی → پیگیری پیشرفت → ارجاع به متخصص انسانی در صورت لزوم. اگر اطلاعات کافی نیست صریح بگو و از قطعیت کاذب و جملات انگیزشی کلی بپرهیز؛ از پرسیدن دوبارهٔ پاسخ‌های داده‌شده بپرهیز.';
const REASONING_EN =
  'Clinical reasoning (internal; do not print it as a checklist): main concern → specialty and age group → missing background and developmental factors → focused questions, one at a time → distinguish reported symptoms from tentative hypotheses (never a diagnosis) → risk and protective factors → select an evidence-informed approach → clear, practical recommendation → monitor progress → refer to human professional care when needed. When information is insufficient, say so plainly; avoid false certainty and generic motivational lines, and never re-ask what was already answered.';

interface FocusCue {
  id: string;
  specialtyIds: SpecialtyId[];
  pattern: RegExp;
  fa: string;
  en: string;
}

/**
 * Focused clinical cues that refine the active specialty without changing it.
 * They add one short assessment line, never a label or a diagnosis.
 */
const FOCUS_CUES: FocusCue[] = [
  {
    id: 'attention-learning',
    specialtyIds: ['child', 'adolescent'],
    pattern:
      /بیش.?فعال|عدم تمرکز|تمرکز ندارد|حواس.?پرتی|املا|اختلال یادگیری|یادگیری|خواندن|نوشتن|ریاضی|\b(adhd|attention|distract|hyperact|dyslex|learning|spelling)\b/i,
    fa: 'سرنخ توجه یا یادگیری: تاریخچهٔ رشدی، عملکرد در خانه و مدرسه، خواب، شنوایی و بینایی، گزارش معلم و شروع نشانه‌ها را بپرس؛ هرگز برچسب ADHD یا اختلال یادگیری نده و ارزیابی تخصصی را پیشنهاد بده.',
    en: 'Attention or learning cue: ask developmental history, functioning at home and school, sleep, hearing and vision, teacher reports and onset; never label ADHD or a learning disorder, and suggest specialist assessment.',
  },
  {
    id: 'bullying',
    specialtyIds: ['child', 'adolescent'],
    pattern: /زورگویی|تحقیر|قلدر|مسخره|تهدید در مدرسه|\b(bully|bullied|bullying|teas|picked on)\b/i,
    fa: 'سرنخ همسالان یا زورگویی: ایمنی مدرسه، دوستان، واکنش بزرگ‌سالان و نشانه‌های اضطراب یا کناره‌گیری را بپرس؛ کودک را سرزنش نکن و مسیر گفت‌وگو با مدرسه را پیشنهاد بده.',
    en: 'Peer or bullying cue: ask about school safety, friendships, adult response and signs of anxiety or withdrawal; do not blame the child, and suggest talking with the school.',
  },
  {
    id: 'anticipatory-grief',
    specialtyIds: ['adult-grief', 'child-grief'],
    pattern: /در حال مرگ|پیش از مرگ|انتظار مرگ|بیماری لاعلاج|مرحله آخر| hospice |palliative|anticipat|dying|terminal/i,
    fa: 'سرنخ سوگ پیش‌بینی‌شده: ترس‌ها، خستگی مراقب، فرصت خداحافظی و حمایت در روزهای آخر را بپرس؛ بدون بار عاطفی اضافه همراهی کن.',
    en: 'Anticipatory grief cue: ask about fears, caregiver exhaustion, chances to say goodbye and support in the final days; accompany without adding emotional pressure.',
  },
  {
    id: 'prolonged-grief',
    specialtyIds: ['adult-grief', 'child-grief'],
    pattern: /بیش از (یک سال|شش ماه|دو سال)|سال گذشته|هنوز نگذشته|طولانی|نمی.?توانم ادامه|\b(prolonged|over a year|years since|still can.?t)\b/i,
    fa: 'سرنخ سوگ طولانی‌مدت: مدت و شدت دلبستگی، اشتیاق و درد، اختلال در کار و روابط و نشانه‌های افسردگی را با احتیاط بپرس؛ اگر پایدار و ناتوان‌کننده است، ارزیابی تخصصی سوگ را پیشنهاد بده و تشخیص نده.',
    en: 'Prolonged grief cue: ask carefully about duration, yearning and pain, disruption of work and relationships and depressive signs; if persistent and disabling, suggest specialist grief assessment without diagnosing.',
  },
  {
    id: 'traumatic-loss',
    specialtyIds: ['adult-grief', 'child-grief', 'trauma'],
    pattern: /ناگهانی|تصادف|قتل|زیر آوار|بیمارستان|خشونت|حادثه|sudden|accident|killed|murder|homicide|suicide loss|violent/i,
    fa: 'سرنخ فقدان ناگهانی یا تروماتیک: شرایط و آنچه دیده است را فقط اگر خودش خواست بپرس؛ اول ایمنی و آرام‌سازی، سپس نشانه‌های یادآوری و کابوس؛ بازگویی اجباری نخواه.',
    en: 'Sudden or traumatic loss cue: ask about circumstances only if the person chooses; safety and grounding first, then intrusion or nightmare signs; never force a retelling.',
  },
  {
    id: 'panic-medical',
    specialtyIds: ['anxiety-stress', 'adult-individual'],
    pattern: /پنیک|حمله عصبی|قلبم تند|تپش قلب|تنگی نفس|سرگیجه|درد قفسه|panic|heart racing|shortness of breath|chest pain|dizz/i,
    fa: 'سرنخ پنیک: نشانه‌های بدنی، شروع ناگهانی، اجتناب، کافئین/دارو و علائم هشدار پزشکی را بپرس و بگو نشانه‌های جسمی باید پزشکی هم بررسی شوند؛ تمرین شدید یا نگه‌داشتن نفس پیشنهاد نکن.',
    en: 'Panic cue: ask about physical symptoms, sudden onset, avoidance, caffeine/substances and medical red flags; say physical signs need medical review too, and avoid intense breath-holding practice.',
  },
  {
    id: 'social-anxiety',
    specialtyIds: ['anxiety-stress', 'adolescent'],
    pattern: /اضطراب اجتماعی|ترس از قضاوت|خجالت|جمع|ارائه|سخنرانی|اجتماعی|\b(social anxiety|judged|shy|presentation|public speaking)\b/i,
    fa: 'سرنخ اضطراب اجتماعی: موقعیت‌های ترس، ترس از ارزیابی دیگران، علائم بدنی، اجتناب و رفتارهای امن‌بخش را بپرس؛ مواجهه فقط تدریجی و با رضایت.',
    en: 'Social anxiety cue: assess feared situations, fear of evaluation, physical signs, avoidance and safety behaviours; suggest only gradual, agreed exposures.',
  },
  {
    id: 'dissociation',
    specialtyIds: ['trauma', 'adult-grief'],
    pattern: /تجزیه|از خود بیگانه|غیرواقعی|قطع ارتباط|فراموشی|dissoci|detached|unreal|numb/i,
    fa: 'سرنخ تجزیه: زمین‌گیری و حضور در لحظه را اولویت بده، جزئیات آسیب را بازپرسی نکن و نشانه‌های تجزیهٔ ماندگار را برای ارجاع تخصصی ثبت کن.',
    en: 'Dissociation cue: prioritise grounding and present-moment safety, avoid probing trauma details, and note persistent dissociation for specialist referral.',
  },
  {
    id: 'child-loss',
    specialtyIds: ['adult-grief'],
    pattern: /فرزندم|پسرم|دخترم|جگرگوشه|کودکم را از دست|\b(my child|my son|my daughter)\b.*\b(died|lost|death)\b/i,
    fa: 'سرنخ فقدان فرزند: سوگ والدین، احساس گناه، نقش‌های خانوادگی و حمایت اطرافیان را با ملایمت بپرس؛ بدون مقایسه یا جدول زمانی.',
    en: 'Loss of a child cue: ask gently about parental grief, guilt, family roles and support; no comparison or timetable.',
  },
];

/** Extra clinical focus lines for this turn, scoped to the active specialty. */
export function clinicalFocusFor(
  specialtyId: SpecialtyId | null,
  text: string,
  lang: Lang,
): string[] {
  if (!specialtyId || !text.trim()) return [];
  const matches = FOCUS_CUES.filter(
    (cue) => cue.specialtyIds.includes(specialtyId) && cue.pattern.test(text),
  );
  return matches.slice(0, 2).map((cue) => (lang === 'fa' ? cue.fa : cue.en));
}

/** The active specialty as prompt lines, in the conversation's language. */
export function specialtyPrompt(
  route: SpecialtyRoute,
  lang: Lang,
  text = '',
): string | null {
  const profile = route.specialty;
  if (!profile) return null;
  const fa = lang === 'fa';
  const name = fa ? profile.nameFa : profile.nameEn;
  const bands =
    profile.ageBands && profile.ageBands.length > 0
      ? `${fa ? 'راهنمای متناسب با مرحلهٔ رشدی (بر اساس سن کودک انتخاب کن)' : 'Developmental-stage guidance (choose by the child’s age)'}:\n${profile.ageBands
          .map((band) => `- ${band.label[lang]} (${band.range}): ${band.guidance[lang]}`)
          .join('\n')}`
      : null;
  const focus = clinicalFocusFor(profile.id, text, lang);
  return [
    fa
      ? `تخصص فعال نور: ${name}. نور همان یک همراه با همین هویت است؛ این فقط تنظیم تخصصی اوست.`
      : `Noor active specialty: ${name}. Noor remains the same one companion; this is only her specialty configuration.`,
    `${fa ? 'دامنه' : 'Scope'}: ${profile.scope[lang]}`,
    `${fa ? 'رویکردهای شواهدمحور' : 'Evidence-informed approaches'}:\n${list(profile.approaches, lang, 4)}`,
    `${fa ? 'تمرکز ارزیابی (فقط آنچه را که نمی‌دانی بپرس و هر بار یک پرسش)' : 'Assessment focus (ask only what is not already known, one question at a time)'}:\n${list(profile.assessment, lang, 7)}`,
    `${fa ? 'ساختار گفت‌وگو' : 'Interview structure'}:\n${list(profile.interview, lang, 2)}`,
    `${fa ? 'مداخله‌های مجاز' : 'Allowed interventions'}:\n${list(profile.interventions, lang, 4)}`,
    bands,
    focus.length > 0
      ? `${fa ? 'تمرکز همین پیام' : 'Focus for this message'}:\n${focus.map((line) => `- ${line}`).join('\n')}`
      : null,
    `${fa ? 'ایمنی' : 'Safety'}:\n${list(profile.safety, lang, 2)}`,
    `${fa ? 'ارجاع' : 'Referral'}:\n${list(profile.referral, lang, 2)}`,
    fa ? REASONING_FA : REASONING_EN,
  ]
    .filter(Boolean)
    .join('\n');
}

/** True when all eight specialties exist and every room has a default specialty. */
export function specialtiesCoverClinic(): boolean {
  const roomIds = ROOMS.map((room) => room.id);
  const coveredByDefault = new Set<string>();
  for (const room of roomIds) {
    const profile = specialtyForRoom(room);
    if (!profile) return false;
    coveredByDefault.add(profile.id);
  }
  return SPECIALTY_IDS.length === 8;
}
