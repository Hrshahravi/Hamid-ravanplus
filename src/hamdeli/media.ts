/*
 * The reference module's pictures.
 *
 * The reference writes its pictures as root-relative paths
 * (`/src/assets/images/...`) and copies them into the build root with a Vite
 * plugin. RavanPlus is published under `/Hamid-ravanplus/` with a relative
 * base (`./`), where a root-relative address would look at the domain root and
 * 404. The very same nine files live under `public/hamdeli/images/` (copied as
 * they are into the build) and this helper turns the reference's path into the
 * base-aware address. The reference strings at the call sites are unchanged.
 */
const BASE =
  (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || './';

const IMAGES: Record<string, string> = {
  '/src/assets/images/academy_mind_architecture_1796747813518.jpg':
    'academy_mind_architecture_1796747813518.jpg',
  '/src/assets/images/club_adolescent_studio_1796748960263.jpg':
    'club_adolescent_studio_1796748960263.jpg',
  '/src/assets/images/club_evening_sanctuary_1796748960373.jpg':
    'club_evening_sanctuary_1796748960373.jpg',
  '/src/assets/images/club_parenting_warmth_1796748959630.jpg':
    'club_parenting_warmth_1796748959630.jpg',
  '/src/assets/images/community_sanctuary_circle_1796747813696.jpg':
    'community_sanctuary_circle_1796747813696.jpg',
  '/src/assets/images/hero_cosmic_sanctuary_1796747811500.jpg':
    'hero_cosmic_sanctuary_1796747811500.jpg',
  '/src/assets/images/meditation_aurora_preview_1796747812664.jpg':
    'meditation_aurora_preview_1796747812664.jpg',
  '/src/assets/images/meditation_forest_preview_1796747812061.jpg':
    'meditation_forest_preview_1796747812061.jpg',
  '/src/assets/images/meditation_ocean_twilight_1796748960865.jpg':
    'meditation_ocean_twilight_1796748960865.jpg',
};

/** The base-aware address of one of the module's pictures. */
export function mvAsset(path: string): string {
  const name = path.split('/').pop() ?? '';
  const file = IMAGES[path] ?? name;
  return `${BASE}hamdeli/images/${file}`;
}
