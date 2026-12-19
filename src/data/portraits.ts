/*
 * The real portraits of the clinic's colleagues, as the centre itself publishes
 * them, and who each one belongs to.
 *
 * Source: the same page the directory is built from —
 * https://www.bineshnovin.com/رزومه-مشاورین-و-متخصصین-2/
 *
 * Every entry below is a file the clinic's own page shows, taken as it is. No
 * portrait is invented, generated, retouched into someone else, or borrowed
 * from another person's record. The files sit in portraits/originals/ in this
 * repository, byte for byte as the clinic serves them.
 *
 * HOW EACH IMAGE WAS TIED TO A PERSON
 *
 * The page sets each colleague's photograph in that colleague's own card, and
 * the images appear in the page in exactly the order the colleagues do. Two
 * independent readings agree on every entry:
 *
 *  - 'alt-name'  — the image's own alt text is the colleague's name. These are
 *                  certain on their own.
 *  - 'card-order' — the image's alt text is a file name ("Picture3", "IMG
 *                  20231207 WA0025", "11"), so the person comes from the card
 *                  it is set in: the same sequence as the colleagues' own list.
 *
 * WHERE THE PAGE SHOWS SOMETHING ELSE
 *
 * One colleague's card carries the clinic's logo rather than a face: the image
 * beside مژگان کشوری has the alt «کلینیک روان شناسی». It is kept as 'logo' and
 * is not used as her portrait.
 *
 * PERMISSION TO PUBLISH
 *
 * These photographs belong to the people in them and to the clinic. The clinic
 * has granted permission to use the consultants' photographs; the grant is
 * recorded in PORTRAIT_PERMISSION below, on 2026-12-17, the day it was recorded
 * in this repository. The portraits are therefore published: `portraitUrl`
 * answers the file in public/portraits/, and the directory shows each real
 * photograph in the frame its monogram stood in. One colleague's card carries
 * the clinic's logo rather than a face (see above), so her frame keeps the
 * monogram: no face is put where the clinic has none.
 */

/** What the centre allowed, who allowed it and when it was recorded here. */
export const PORTRAIT_PERMISSION = {
  grantedBy: 'مرکز مشاوره بینش نوین',
  record: 'The clinic has granted permission to use the consultants’ photographs.',
  recordedOn: '2026-12-17',
} as const;

/** Whether the centre has allowed these photographs to be republished. */
export type ReusePermission = 'not-verified' | 'verified';

/** The clinic has granted the permission, so the portraits are published. */
export const PORTRAIT_REUSE_PERMISSION: ReusePermission = 'verified';

/** How the image was tied to the colleague. */
export type PortraitMatch = 'alt-name' | 'card-order';

/** What the image the clinic shows actually is. */
export type PortraitKind = 'portrait' | 'logo';

export interface Portrait {
  /** The colleague's id in src/data/therapists.ts. */
  id: string;
  /** The file under portraits/originals/, as downloaded from the clinic. */
  file: string;
  /** The address the clinic publishes the photograph at. */
  url: string;
  /** The alt text the clinic gives the image, word for word. */
  alt: string;
  /** How it was tied to the person. */
  matched: PortraitMatch;
  /** A face, or the clinic's logo placed beside the name. */
  kind: PortraitKind;
}

const UPLOADS = 'https://www.bineshnovin.com/wp-content/uploads';

/** UTF-8 path segments of the clinic's Persian file names, as published. */
const MARYAM_HAQ_LESAN = '%D9%85%D8%B1%DB%8C%D9%85-%D8%AD%D9%82-%D9%84%D8%B3%D8%A7%D9%86.jpg';
const MARYAM_NADIMI = '%D9%85%D8%B1%D8%B6%DB%8C%D9%87-%D9%86%D8%AF%DB%8C%D9%85%DB%8C.jpg';
const SHIN = '%D8%B4.jpg';
const SEEN = '%D8%B3.jpg';

export const PORTRAITS: Portrait[] = [
  { id: 'rahimian', file: 'rahimian.jpg', url: `${UPLOADS}/2024/09/Picture1.jpg`, alt: 'اسحاق رحیمیان', matched: 'alt-name', kind: 'portrait' },
  { id: 'zolfaghari', file: 'zolfaghari.jpg', url: `${UPLOADS}/2021/03/zolfaghari.jpg`, alt: 'همایون ذوالفقاری نیا', matched: 'alt-name', kind: 'portrait' },
  { id: 'mojtabaei', file: 'mojtabaei.jpg', url: `${UPLOADS}/2021/01/unnamed-file.jpg`, alt: 'مینا مجتبایی', matched: 'alt-name', kind: 'portrait' },
  { id: 'eskandari', file: 'eskandari.jpg', url: `${UPLOADS}/2021/01/500x500-1.jpg`, alt: 'سیما اسکندری', matched: 'alt-name', kind: 'portrait' },
  { id: 'pazouki', file: 'pazouki.jpg', url: `${UPLOADS}/2021/01/photo_2018-09-23_00-00-24-500x500-1.jpg`, alt: 'فرزاد پازوکی', matched: 'alt-name', kind: 'portrait' },
  { id: 'dehghan', file: 'dehghan.jpg', url: `${UPLOADS}/2025/10/IMG_20251016_142419_052.jpg`, alt: 'مجتبی دهقان', matched: 'alt-name', kind: 'portrait' },
  { id: 'rafieian', file: 'rafieian.jpg', url: `${UPLOADS}/2025/09/IMG-20250927-WA0015.jpg`, alt: 'IMG 20250927 WA0015', matched: 'card-order', kind: 'portrait' },
  { id: 'atyabi', file: 'atyabi.jpg', url: `${UPLOADS}/2024/09/Picture6.jpg`, alt: 'شیرین السادات اطیابی', matched: 'alt-name', kind: 'portrait' },
  { id: 'alimohammadi', file: 'alimohammadi.jpg', url: `${UPLOADS}/2024/09/IMG_20240909_174915_192.jpg`, alt: 'فهیمه علی محمدی', matched: 'alt-name', kind: 'portrait' },
  { id: 'shajari', file: 'shajari.jpg', url: `${UPLOADS}/2024/09/IMG_20240909_174912_432.jpg`, alt: 'IMG 20240909 174912 432', matched: 'card-order', kind: 'portrait' },
  { id: 'gholizadeh', file: 'gholizadeh.jpg', url: `${UPLOADS}/2024/09/Picture4-1.jpg`, alt: 'Picture4 1', matched: 'card-order', kind: 'portrait' },
  { id: 'razavi', file: 'razavi.jpg', url: `${UPLOADS}/2023/12/IMG-20231207-WA0025.jpg`, alt: 'IMG 20231207 WA0025', matched: 'card-order', kind: 'portrait' },
  { id: 'vaez', file: 'vaez.jpg', url: `${UPLOADS}/2024/09/Picture4.jpg`, alt: 'Picture4', matched: 'card-order', kind: 'portrait' },
  { id: 'dana', file: 'dana.jpg', url: `${UPLOADS}/2024/09/IMG_20240909_174913_496.jpg`, alt: 'مریم دانا', matched: 'alt-name', kind: 'portrait' },
  { id: 'rah-anjam', file: 'rah-anjam.jpg', url: `${UPLOADS}/2023/04/IMG_20230408_103632_143.jpg`, alt: 'IMG 20230408 103632 143', matched: 'card-order', kind: 'portrait' },
  { id: 'shamloo', file: 'shamloo.jpg', url: `${UPLOADS}/2023/06/IMG_20230605_213739_306.jpg`, alt: 'IMG 20230605 213739 306', matched: 'card-order', kind: 'portrait' },
  { id: 'heydari', file: 'heydari.jpg', url: `${UPLOADS}/2021/01/photo_2018-10-16_15-16-50-500x500-1.jpg`, alt: 'photo 2018 10 16 15 16 50 500x500 1', matched: 'card-order', kind: 'portrait' },
  { id: 'zamaniha', file: 'zamaniha.jpg', url: `${UPLOADS}/2021/01/500x500_005.jpg`, alt: '500x500 005', matched: 'card-order', kind: 'portrait' },
  { id: 'dabbagh', file: 'dabbagh.jpg', url: `${UPLOADS}/2024/09/Picture2-1.jpg`, alt: 'Picture2 1', matched: 'card-order', kind: 'portrait' },
  { id: 'rezvani', file: 'rezvani.jpg', url: `${UPLOADS}/2023/05/IMG-20230504-WA0000.jpg`, alt: 'IMG 20230504 WA0000', matched: 'card-order', kind: 'portrait' },
  { id: 'aminzadeh', file: 'aminzadeh.jpg', url: `${UPLOADS}/2024/09/IMG_54841.jpg`, alt: 'IMG 54841', matched: 'card-order', kind: 'portrait' },
  { id: 'fatemi', file: 'fatemi.jpg', url: `${UPLOADS}/2025/08/IMG-20250812-WA0030.jpg`, alt: 'IMG 20250812 WA0030', matched: 'card-order', kind: 'portrait' },
  { id: 'haghlesan', file: 'haghlesan.jpg', url: `${UPLOADS}/2025/11/${MARYAM_HAQ_LESAN}`, alt: 'مریم حق لسان', matched: 'alt-name', kind: 'portrait' },
  { id: 'shah safi', file: 'shah-safi.jpg', url: `${UPLOADS}/2023/01/11.jpg`, alt: '11', matched: 'card-order', kind: 'portrait' },
  { id: 'atardi', file: 'atardi.jpg', url: `${UPLOADS}/2025/09/IMG-20250927-WA0014.jpg`, alt: 'IMG 20250927 WA0014', matched: 'card-order', kind: 'portrait' },
  { id: 'naderi', file: 'naderi.png', url: `${UPLOADS}/2025/02/11212.png`, alt: '11212', matched: 'card-order', kind: 'portrait' },
  { id: 'rahimi', file: 'rahimi.jpg', url: `${UPLOADS}/2021/01/500x500_002.jpg`, alt: '500x500 002', matched: 'card-order', kind: 'portrait' },
  { id: 'adeli', file: 'adeli.jpg', url: `${UPLOADS}/2021/01/photo_2018-10-16_17-08-48-500x500-1.jpg`, alt: 'photo 2018 10 16 17 08 48 500x500 1', matched: 'card-order', kind: 'portrait' },
  { id: 'hoseini nejad', file: 'hoseini-nejad.jpg', url: `${UPLOADS}/2021/01/500x500_005-1.jpg`, alt: '500x500 005 1', matched: 'card-order', kind: 'portrait' },
  { id: 'bistouni', file: 'bistouni.jpg', url: `${UPLOADS}/2024/02/IMG-20240203-WA0043.jpg`, alt: 'IMG 20240203 WA0043', matched: 'card-order', kind: 'portrait' },
  { id: 'hormozi', file: 'hormozi.jpg', url: `${UPLOADS}/2024/09/Picture1-1.jpg`, alt: 'Picture1 1', matched: 'card-order', kind: 'portrait' },
  { id: 'shakeri', file: 'shakeri.jpg', url: `${UPLOADS}/2023/06/IMG_20230605_213734_051.jpg`, alt: 'IMG 20230605 213734 051', matched: 'card-order', kind: 'portrait' },
  { id: 'tahmasebi', file: 'tahmasebi.jpg', url: `${UPLOADS}/2024/09/IMG_20240910_181420_945.jpg`, alt: 'IMG 20240910 181420 945', matched: 'card-order', kind: 'portrait' },
  { id: 'madadian', file: 'madadian.jpg', url: `${UPLOADS}/2021/01/photo_2018-10-16_16-21-38-500x500-1.jpg`, alt: 'photo 2018 10 16 16 21 38 500x500 1', matched: 'card-order', kind: 'portrait' },
  { id: 'rasouli', file: 'rasouli.jpg', url: `${UPLOADS}/2025/09/IMG-20250903-WA0004.jpg`, alt: 'IMG 20250903 WA0004', matched: 'card-order', kind: 'portrait' },
  { id: 'hatami', file: 'hatami.jpg', url: `${UPLOADS}/2025/10/IMG-20251015-WA0013.jpg`, alt: 'منیره حاتمی', matched: 'alt-name', kind: 'portrait' },
  { id: 'valizadeh', file: 'valizadeh.jpg', url: `${UPLOADS}/2023/08/IMG-20230806-WA0021.jpg`, alt: 'IMG 20230806 WA0021', matched: 'card-order', kind: 'portrait' },
  { id: 'mansouri', file: 'mansouri.jpg', url: `${UPLOADS}/2024/09/Picture3.jpg`, alt: 'Picture3', matched: 'card-order', kind: 'portrait' },
  { id: 'abbasi', file: 'abbasi.jpg', url: `${UPLOADS}/2023/01/${SHIN}`, alt: 'ش', matched: 'card-order', kind: 'portrait' },
  { id: 'kashouli', file: 'kashouli.png', url: `${UPLOADS}/2025/05/image-44.png`, alt: 'کلینیک روان شناسی', matched: 'card-order', kind: 'logo' },
  { id: 'mozaffari', file: 'mozaffari.jpg', url: `${UPLOADS}/2024/09/Picture2.jpg`, alt: 'Picture2', matched: 'card-order', kind: 'portrait' },
  { id: 'nadimi', file: 'nadimi.jpg', url: `${UPLOADS}/2023/01/${MARYAM_NADIMI}`, alt: 'مرضیه ندیمی', matched: 'alt-name', kind: 'portrait' },
  { id: 'homayounpour', file: 'homayounpour.jpg', url: `${UPLOADS}/2023/06/IMG_20230605_213732_519.jpg`, alt: 'IMG 20230605 213732 519', matched: 'card-order', kind: 'portrait' },
  { id: 'sarokhani', file: 'sarokhani.jpg', url: `${UPLOADS}/2023/01/${SEEN}`, alt: 'س', matched: 'card-order', kind: 'portrait' },
  { id: 'mirzaei', file: 'mirzaei.jpg', url: `${UPLOADS}/2023/06/IMG_20230605_213738_039.jpg`, alt: 'IMG 20230605 213738 039', matched: 'card-order', kind: 'portrait' },
  { id: 'najafi', file: 'najafi.jpg', url: `${UPLOADS}/2021/01/500x500_006.jpg`, alt: '500x500 006', matched: 'card-order', kind: 'portrait' },
];

const BY_ID: Record<string, Portrait> = Object.fromEntries(
  PORTRAITS.map((portrait) => [portrait.id, portrait]),
);

/** The photograph recorded for a colleague, published or not. */
export function portraitFor(id: string): Portrait | undefined {
  return BY_ID[id];
}

/**
 * The address the directory shows, or undefined while publication is unverified.
 *
 * The file is read from public/portraits/ in this repository, so it is served by
 * the site itself and never from the clinic's address at run time. The base is
 * relative (`./`), so the same address works at the GitHub Pages path and at
 * the preview's root. The logo beside one colleague is never used as a portrait.
 */
export function portraitUrl(id: string): string | undefined {
  if (PORTRAIT_REUSE_PERMISSION !== 'verified') return undefined;
  const portrait = BY_ID[id];
  if (!portrait || portrait.kind !== 'portrait') return undefined;
  return `${import.meta.env?.BASE_URL ?? '/'}portraits/${portrait.id.replace(/\s+/g, '-')}.webp`;
}

/** The portraits that are faces, not the clinic's logo. */
export const FACE_PORTRAITS = PORTRAITS.filter((portrait) => portrait.kind === 'portrait');
