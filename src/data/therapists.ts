/*
 * The therapists of the Binesh Novin Psychology Centre.
 *
 * Source: https://www.bineshnovin.com/رزومه-مشاورین-و-متخصصین-2/
 * Read from that page. Nothing here is invented: every name, degree, role and
 * speciality below is what the page states, and everything the page does not
 * state is marked missing further down rather than filled in.
 *
 * One exception, recorded where it sits: four areas of expertise — سوگ و فقدان,
 * رواندرمانی فردی, سایکوانکولوژی (روانشناسی سرطان) and اضطراب و استرس — were
 * added to منیره حاتمی's record at the project owner's request on 2026-12-17.
 * They are this app's own data, not the clinic's words, and they are never
 * presented as a qualification or a credential.
 *
 * What the source page does NOT give, and this file therefore does not contain:
 * a phone number, a licence number, an e-mail, a clinic address per person,
 * working hours, availability, or fees. Those stay empty and the directory shows
 * them as needing confirmation from the clinic.
 *
 * The page does carry each colleague's photograph. Those are recorded, with the
 * person each one belongs to, in src/data/portraits.ts and served from
 * public/portraits/. The clinic has granted permission to use them, so each card
 * and profile shows its real photograph where the clinic has one.
 */

import { portraitUrl } from './portraits';

export type CredentialCode =
  | 'licensed' // دارای پروانه تخصصی از سازمان نظام روان شناسی
  | 'member' // عضو سازمان نظام روان شناسی
  | 'medicalLicence' // پزشک (دارای پروانه پزشکی)
  | 'lawLicence'; // وکیل پایه یک دادگستری

export type DegreeCode =
  | 'phdHealth'
  | 'phdClinical'
  | 'phdGeneral'
  | 'phdCounseling'
  | 'phdEducational'
  | 'phdChildClinical'
  | 'phdSociology'
  | 'phdLaw'
  | 'phdCandidate'
  | 'maClinical'
  | 'maGeneral'
  | 'maCounseling'
  | 'maPersonality'
  | 'maPsychology'
  | 'maLiterature'
  | 'maPhysics'
  | 'md'
  | 'mdSupportive';

/**
 * What a person actually is, as the source page describes them.
 *
 * The page lists two colleagues who are not clinicians: a website developer and
 * finance manager, and a lawyer. They belong on the page, so they stay in the
 * data, but they are never presented as therapists and never counted as ones.
 */
export type ProfessionalCategory = 'clinical' | 'administrative' | 'legal';

export interface Therapist {
  id: string;
  nameFa: string;
  category: ProfessionalCategory;
  /** Higher comes first in the directory, whatever the chosen sort. */
  priority?: number;
  /**
   * The portrait shown on the card: the clinic's own photograph, served from
   * public/portraits/ with the clinic's permission. One colleague's card carries
   * the clinic's logo rather than a face, so she keeps the monogram. Never a
   * generated face.
   */
  photoUrl?: string;
  /** Exactly the credentials the source page lists, as codes. */
  credentials: CredentialCode[];
  degrees: DegreeCode[];
  /** Roles and posts the page states, in Persian, as written. */
  rolesFa: string[];
  /** Areas of expertise the page states, in Persian. */
  specialtiesFa: string[];
  /** Does the page state an online or telephone consultation for this person? */
  online: 'stated' | 'not-stated';
  /** True when the page states in-person work at the centre. */
  inPerson: 'stated' | 'not-stated';
  sourceUrl: string;
}

export const SOURCE_URL =
  'https://www.bineshnovin.com/%D8%B1%D8%B2%D9%88%D9%85%D9%87-%D9%85%D8%B4%D8%A7%D9%88%D8%B1%DB%8C%D9%86-%D9%88-%D9%85%D8%AA%D8%AE%D8%B5%D8%B5%DB%8C%D9%86-2/';

const entry = (
  id: string,
  nameFa: string,
  credentials: CredentialCode[],
  degrees: DegreeCode[],
  rolesFa: string[],
  specialtiesFa: string[],
  category: ProfessionalCategory = 'clinical',
): Therapist => ({
  id,
  nameFa,
  category,
  photoUrl: portraitUrl(id),
  credentials,
  degrees,
  rolesFa,
  specialtiesFa,
  online: 'not-stated',
  inPerson: 'stated',
  sourceUrl: SOURCE_URL,
});

export const THERAPISTS: Therapist[] = [
  entry('rahimian', 'اسحاق رحیمیان', ['licensed'], ['phdHealth'], ['دانشیار و عضو هیئت‌علمی دانشگاه', 'معاون آموزشی و مدیر گروه روان‌شناسی بالینی', 'عضو کمسیون مصاحبه پروانه اشتغال', 'مدرس دوره‌های آموزشی ویژه متخصصین', 'نویسنده و مترجم کتب تخصصی'], ['روان‌شناسی سلامت']),
  entry('zolfaghari', 'همایون ذوالفقاری نیا', ['licensed'], ['phdClinical'], ['خانواده درمانگر و دانش‌آموخته EFT از دانشگاه یورک کانادا', 'درمانگر فعال و رسمی مشاورین بالینی بریتیش کلمبیا', 'عضو حرفه‌ای انجمن مشاوره و روان‌درمانی کانادا و ISEFT', 'مدرس دوره‌های آموزشی ویژه متخصصین (آن‌لاین از کانادا)'], ['مشاوره خانواده', 'مشاوره بالینی', 'مشاوره فردی در ایران و کانادا']),
  entry('mojtabaei', 'مینا مجتبایی', ['licensed'], ['phdClinical'], ['رئیس کلینیک روان‌شناسی و مشاوره نیکو', 'دانشیار و عضو هیئت علمی دانشگاه', 'عضو کمسیون مصاحبه پروانه اشتغال', 'مدرس دوره‌های آموزشی ویژه متخصصین'], ['مشاوره خانواده', 'مشاوره بالینی']),
  entry('eskandari', 'سیما اسکندری', ['licensed'], ['phdCandidate', 'maLiterature'], ['مشاور دانشگاه', 'شاعر و نویسنده', 'مدرس دوره‌های آموزشی ویژه عموم'], ['مشاوره بالینی', 'مشاوره خانواده', 'نوروتراپی']),
  entry('pazouki', 'فرزاد پازوکی', ['licensed'], ['phdCounseling', 'maCounseling'], ['مشاور و مدرس دانشگاه', 'مشاور تخصصی تحصیلی آموزش و پرورش استان تهران', 'مدرس دوره‌های آموزشی ویژه متخصصین'], ['مشاوره تحصیلی']),
  entry('dehghan', 'مجتبی دهقان', ['licensed', 'member'], ['phdHealth'], ['معاون آموزشی دانشگاه ایران', 'استاد دانشگاه و عضو هیئت علمی', 'معاون اجرایی مرکز کنترل سرطان ایران (مکسا)', 'مدرس دوره‌های سایکوانکولوژی'], ['مشاوره بالینی', 'زوج درمانی', 'سایکوآنکولوژی']),
  entry('rafieian', 'شهرام رفیعیان', ['medicalLicence'], ['md', 'maPsychology', 'phdSociology'], ['دارای دیپلم متد گفتگوی آزاد از انگلستان'], ['روان‌پزشکی']),
  entry('atyabi', 'شیرین السادات اطیابی', ['licensed'], ['phdGeneral'], ['مشاور دانشگاه', 'مدیر آموزش کلینیک بینش نوین', 'مدرس دوره‌های آموزشی ویژه عموم'], ['استعدادیابی', 'مشاوره کودک و نوجوان']),
  entry('alimohammadi', 'فهیمه علی محمدی', ['licensed', 'member'], ['phdCandidate'], ['مشاور مدارس متوسطه دوم آموزش و پرورش', 'مشاور دانشگاه', 'تحت سوپرویژن دکتر علی کمالی در رویکرد روانکاوی', 'مدرس دوره‌های آموزشی ویژه عموم'], ['مشاوره خانواده', 'مشاوره فردی', 'مشاوره نوجوان']),
  entry('shajari', 'عصمت شجری', ['licensed'], ['phdCandidate'], ['مدرس دوره‌های ویژه متخصصین'], ['مشاوره بالینی', 'مشاوره فردی', 'زوج درمانی', 'سایکوانکولوژی']),
  entry('gholizadeh', 'میلاد قلی زاده مسگرها', ['medicalLicence'], ['md', 'mdSupportive'], ['مدرس طب تسکینی', 'مسئول علمی مراقبت در منزل جهت کنترل سرطان', 'محقق و نویسنده بیش از ۲۰ مقاله بین‌المللی', 'مدیر اجرایی و سخنران وبینارهای نظام پزشکی ایران'], ['طب حمایتی و تسکینی سرطان']),
  entry('razavi', 'منا السادات رضوی', ['licensed'], ['phdClinical'], ['مدرس و استاد دانشگاه', 'روان‌درمانگر EFT و ISTDP'], ['روان‌درمانی فردی', 'زوج درمانی', 'خانواده درمانی', 'مشاوره پیش از ازدواج']),
  entry('vaez', 'الهام واعظ', ['licensed'], ['phdCounseling'], ['مدرس دوره‌های آموزشی ویژه عموم'], ['مشاوره بالینی', 'مشاوره فردی']),
  entry('dana', 'مریم دانا', ['licensed'], ['phdHealth'], ['مشاور دانشگاه', 'مدرس دوره‌های آموزشی ویژه متخصصین', 'مدیر کمیته درمان، دپارتمان EFT انجمن مطالعات روان‌درمانی ایران'], ['روان‌درمانگر فردی', 'زوج درمانگر', 'سایکوانکولوژیست']),
  entry('rah-anjam', 'حمیرا ره انجام', ['member'], ['phdGeneral'], ['مشاور دانشگاه'], ['مشاوره فردی', 'زوج درمانگر', 'سکستراپ']),
  entry('shamloo', 'سمیه شاملو', ['licensed'], ['phdEducational'], ['مشاور دانشگاه', 'مدرس دوره‌های آموزشی ویژه عموم'], ['مشاوره کودک و نوجوان']),
  entry('heydari', 'محمدرضا حیدری', ['lawLicence'], ['phdCandidate', 'phdLaw'], ['وکیل پایه یک دادگستری', 'مشاور حقوقی شرکت‌های مادر تخصصی وزارت نیرو، بانک ملت، دانشگاه', 'مدرس دوره‌های آموزشی ویژه عموم'], ['مشاوره حقوق خانواده'], 'legal'),
  entry('zamaniha', 'شیما زمانیها', ['member'], ['phdGeneral'], ['مشاور دانشگاه'], ['مشاوره بالینی', 'مشاوره فردی']),
  entry('dabbagh', 'سعید دباغ قزوینی', ['licensed'], ['phdHealth'], ['مدرس دوره‌های آموزشی ویژه متخصصین'], ['مشاوره بالینی', 'مشاوره فردی']),
  entry('rezvani', 'فریما رضوانی', ['licensed'], ['phdGeneral'], ['مدرس و مشاور دانشگاه', 'مدرس دوره‌های ویژه عموم'], ['مشاوره بالینی', 'مشاوره فردی', 'زوج درمانی', 'خانواده']),
  entry('aminzadeh', 'ابوالفضل امین زاده', [], ['maPhysics'], ['طراح و برنامه‌نویس وب‌سایت کلینیک بینش نوین', 'مدیر مالی کلینیک بینش نوین'], [], 'administrative'),
  entry('fatemi', 'فائزه سادات فاطمی', ['member'], ['phdCandidate'], ['کاندیدای دکتری روان‌شناسی'], ['استعدادیابی', 'سنجش و ارزیابی کودک و نوجوان']),
  entry('haghlesan', 'مریم حق لسان', ['member'], ['phdClinical'], ['مدرس دوره‌های آموزشی ویژه عموم'], ['مشاوره بالینی', 'مشاوره فردی']),
  entry('shah safi', 'محمد عماد شاه صفی', ['licensed'], ['phdClinical'], ['مشاور دانشگاه', 'مدرس دوره‌های ویژه عموم'], ['مشاوره بالینی', 'مشاوره فردی']),
  entry('atardi', 'سیما عطاردی', ['medicalLicence'], ['md', 'mdSupportive', 'maPsychology'], ['پزشک طب حمایتی و تسکینی سرطان از انگلستان'], ['طب حمایتی و تسکینی سرطان']),
  entry('naderi', 'شادناز نادری', ['licensed'], ['phdClinical'], ['مشاور دانشگاه', 'مدرس دوره‌های آموزشی ویژه والدین و فرزندان'], ['مشاوره بالینی کودک و نوجوان']),
  entry('rahimi', 'ناهید رحیمی', ['licensed'], ['phdCandidate'], ['مشاور دانشگاه', 'مدرس دوره‌های آموزشی ویژه عموم'], ['مشاوره خانواده', 'مشاوره فردی']),
  entry('adeli', 'فاطمه عادلی', ['licensed'], ['maGeneral'], ['مشاور دانشگاه', 'مدرس دوره‌های آموزشی ویژه متخصصین'], ['مشاوره خانواده', 'مشاوره فردی']),
  entry('hoseini nejad', 'نسیم حسینی نژاد', ['licensed'], ['phdChildClinical'], ['مشاور و مدرس دانشگاه', 'مدرس دوره‌های آموزشی ویژه متخصصین (آن‌لاین از آمریکا)'], ['مشاوره کودک و نوجوان در ایران و آمریکا']),
  entry('bistouni', 'ندا بیستونی', ['member'], ['maClinical'], ['مشاور دانشگاه'], ['سنجش و ارزیابی کودک و نوجوان', 'مشاوره کودک و نوجوان']),
  entry('hormozi', 'پریسا هرمزی', ['member'], ['maPersonality'], ['مدرس دوره‌های آموزشی ویژه عموم'], ['مشاوره بالینی', 'مشاوره فردی']),
  entry('shakeri', 'لیلا شاکری', ['licensed'], ['phdCandidate'], ['مشاور دانشگاه', 'مدرس دوره‌های آموزشی ویژه عموم'], ['مشاوره فردی', 'مشاوره بالینی']),
  entry('tahmasebi', 'مجید طهماسبی', ['member'], ['phdCandidate'], ['مدرس دوره‌های آموزشی ویژه عموم'], ['مشاوره بالینی', 'مشاوره فردی']),
  entry('madadian', 'علی مددیان پاک', ['licensed'], ['maGeneral'], ['صاحب امتیاز سایت روان‌سنجی طب لینک', 'مشاور دانشگاه', 'مدرس دوره‌های آموزشی ویژه عموم'], ['مشاوره پیش از ازدواج', 'مشاوره خانواده', 'مشاوره فردی']),
  entry('rasouli', 'الهام رسولی', ['licensed'], ['phdGeneral'], ['مدرس دوره‌های ویژه عموم'], ['مشاوره بالینی', 'مشاوره فردی کودک و نوجوان', 'هیپنوتراپی']),
  entry('najafi', 'نسیم نجفی', ['licensed'], ['maGeneral'], ['مدرس دانشگاه', 'گوینده و مجری', 'سخنران انگیزشی'], ['مشاوره کودک و نوجوان']),
  /*
   * The four areas after «مشاوره کودک و نوجوان» were added to her record at the
   * project owner's request on 2026-12-17. The clinic's page does not list them
   * for her, so they are recorded here as the app's own data (her profile and
   * the filters show them) and are never called a qualification or a credential.
   */
  entry('hatami', 'منیره حاتمی', ['licensed', 'member'], ['phdCandidate'], ['مشاور دانشگاه', 'مدرس دوره‌های آموزشی ویژه عموم'], ['مشاوره کودک و نوجوان', 'سوگ و فقدان', 'روان‌درمانی فردی', 'سایکوانکولوژی (روان‌شناسی سرطان)', 'اضطراب و استرس']),
  entry('valizadeh', 'مریم ولی زاده', ['licensed'], ['phdGeneral'], ['مشاور دانشگاه', 'مدرس دوره‌های عمومی مشاور مدرسه‌های منطقه یک تهران'], ['مشاوره خانواده', 'مشاوره کودک', 'مشاوره نوجوان']),
  entry('mansouri', 'کامیار منصوری', ['member'], ['phdCandidate'], ['مدرس دوره‌های آموزشی ویژه عموم'], ['مشاوره بالینی', 'مشاوره فردی']),
  entry('abbasi', 'سارا عباسی', ['licensed'], ['phdCandidate'], ['مشاور دانشگاه', 'مدرس دوره‌های ویژه عموم'], ['مشاوره کودک']),
  entry('kashouli', 'مژگان کشوری', ['licensed'], ['phdCandidate', 'maClinical'], ['مشاور دانشگاه', 'مدرس دوره‌های آموزشی ویژه عموم'], ['مشاوره فردی', 'مشاوره بالینی']),
  entry('mozaffari', 'مهرانه مظفری', ['member'], ['maClinical'], ['مدرس دوره‌های آموزشی ویژه عموم'], ['مشاوره بالینی', 'مشاوره فردی']),
  entry('nadimi', 'مرضیه ندیمی', ['licensed'], ['phdGeneral'], ['مشاور دانشگاه', 'مدرس دوره‌های ویژه عموم'], ['مشاوره بالینی', 'مشاوره فردی', 'مشاوره خانواده']),
  entry('homayounpour', 'پریسا همایون پور', ['licensed'], ['phdHealth'], ['مشاور دانشگاه', 'مدرس دوره‌های آموزشی ویژه متخصصین'], ['مشاوره فردی', 'مشاوره بالینی']),
  entry('sarokhani', 'سحر ساروخانی', ['licensed'], ['phdCandidate'], ['مشاور دانشگاه', 'مدرس دوره‌های ویژه عموم'], ['مشاوره نوجوان']),
  entry('mirzaei', 'فرشته میرزایی', ['licensed'], ['phdGeneral'], ['مشاور دانشگاه', 'مدرس دوره‌های آموزشی ویژه متخصصین'], ['مشاوره فردی']),
];

export const CREDENTIAL_FA: Record<CredentialCode, string> = {
  licensed: 'دارای پروانه تخصصی از سازمان نظام روان‌شناسی',
  member: 'عضو سازمان نظام روان‌شناسی',
  medicalLicence: 'پروانه پزشکی',
  lawLicence: 'وکیل پایه یک دادگستری',
};

export const DEGREE_FA: Record<DegreeCode, string> = {
  phdHealth: 'دکتری تخصصی روان‌شناسی سلامت',
  phdClinical: 'دکتری روان‌شناسی بالینی',
  phdGeneral: 'دکتری روان‌شناسی عمومی',
  phdCounseling: 'دکتری مشاوره',
  phdEducational: 'دکتری روان‌شناسی تربیتی',
  phdChildClinical: 'دکتری روان‌شناسی بالینی کودک',
  phdSociology: 'دکترای جامعه‌شناسی',
  phdLaw: 'دکتری حقوق قضایی',
  phdCandidate: 'دانشجوی دکتری روان‌شناسی',
  maClinical: 'کارشناسی ارشد روان‌شناسی بالینی',
  maGeneral: 'کارشناسی ارشد روان‌شناسی عمومی',
  maCounseling: 'کارشناسی ارشد مشاوره',
  maPersonality: 'کارشناسی ارشد روان‌شناسی شخصیت',
  maPsychology: 'کارشناسی ارشد روان‌شناسی',
  maLiterature: 'کارشناسی ارشد ادبیات',
  maPhysics: 'کارشناسی ارشد فیزیک اتمی',
  md: 'دکتری پزشکی',
  mdSupportive: 'پزشک طب حمایتی و تسکینی',
};

/**
 * Everything the source page does not state, listed once so the UI can say so.
 *
 * A photograph is no longer on this list: the page does carry one per colleague,
 * and it is recorded in src/data/portraits.ts and shown with the clinic's
 * permission. The one colleague whose card carries the clinic's logo instead of
 * a face keeps her monogram, which the profile says in its own line.
 */
export const MISSING_FIELDS_FA = [
  'شماره تماس مستقیم',
  'شماره پروانه',
  'نشانی دقیق مطب',
  'ساعات کاری',
  'ظرفیت و زمان‌های آزاد',
  'تعرفه',
] as const;


export const CATEGORY_FA: Record<ProfessionalCategory, string> = {
  clinical: 'درمانگر',
  administrative: 'اداری و فنی',
  legal: 'حقوقی',
};

/** Only these are therapists, and the public directory lists them and no one else. */
export const CLINICAL_THERAPISTS = THERAPISTS.filter(
  (therapist) => therapist.category === 'clinical',
);

/**
 * The colleagues on the page who are not clinicians, kept with their category.
 *
 * They are the clinic's own staff, so their records stay here; the public
 * directory lists the therapists only and offers no group selector for them.
 */
export const NON_CLINICAL_STAFF = THERAPISTS.filter(
  (therapist) => therapist.category !== 'clinical',
);

/**
 * The order of the directory.
 *
 * منیره حاتمی leads it because the clinic asked for her to lead it. The pin is a
 * field on the record, so it survives every filter and every sort instead of
 * depending on where her name falls in an alphabet or on a count.
 */
const PINNED: Record<string, number> = { hatami: 2 };

export function withPriority(therapist: Therapist): Therapist {
  const priority = PINNED[therapist.id] ?? 0;
  return priority === (therapist.priority ?? 0) ? therapist : { ...therapist, priority };
}

/** The therapists only, the pinned one first, then the rest as the page lists them. */
export const THERAPIST_LIST: Therapist[] = CLINICAL_THERAPISTS.map(withPriority).sort(
  (a, b) => (b.priority ?? 0) - (a.priority ?? 0),
);

/** A person is pinned when the clinic asked for them to lead the list. */
export function isPinned(therapist: Therapist): boolean {
  return (therapist.priority ?? 0) > 0;
}

