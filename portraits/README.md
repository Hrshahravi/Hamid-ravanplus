# Portraits of the Binesh Novin colleagues

The real photographs the clinic publishes on its own page, who each one belongs
to, and where they are served from.

Source page: <https://www.bineshnovin.com/رزومه-مشاورین-و-متخصصین-2/>
(page read through its archived copy and the clinic's own image files)

**State: published.** The clinic has granted permission to use the consultants'
photographs. The grant is recorded in `PORTRAIT_PERMISSION` in
`src/data/portraits.ts` (granted by the Binesh Novin centre, recorded
2026-12-17), and `PORTRAIT_REUSE_PERMISSION` is `'verified'`, so every card
and profile shows its colleague's own photograph.

## What is here

| Folder                     | Contents                                                       |
| -------------------------- | -------------------------------------------------------------- |
| `originals/`               | Each image byte for byte as the clinic serves it (46 files)     |
| `enhanced/`                | Square 1024×1024 WebP, face-centred, re-encoded (45 files)      |
| `../public/portraits/`     | The published copy, byte for byte the enhanced files (45 files) |

`public/portraits/<id>.webp` is what the site serves, by the colleague's id
with spaces as hyphens. `src/data/portraits.ts` is the manifest the app reads:
the colleague each file belongs to, the clinic's address for it, the clinic's own
alt text, and how the image was tied to the person.

## Counts

| Measure                                            | Count |
| -------------------------------------------------- | ----- |
| Colleagues on the clinic page                      | 46    |
| Colleagues who are clinicians                      | 44    |
| Colleagues who are staff (lawyer, developer)      | 2     |
| Portraits found and downloaded                     | 46    |
| Of those, a face                                   | 45    |
| Of those, the clinic's logo instead of a face      | 1     |
| Confirmed by the clinic's own alt text (the name)   | 12    |
| Tied by the card the photo is set in (page order)   | 34    |
| Published photographs on the site                  | 45    |
| Frames still showing the monogram                  | 1     |

## How each image was tied to a person

The clinic sets each colleague's photograph inside that colleague's own card,
and the images appear on the page in exactly the order the colleagues do. Both
readings agree on all 46 entries.

- **alt-name (12)** — the image's own alt text is the colleague's name. These
  are certain on their own: `اسحاق رحیمیان`, `همایون ذوالفقاری نیا`,
  `مینا مجتبایی`, `سیما اسکندری`, `فرزاد پازوکی`, `مجتبی دهقان`,
  `شیرین السادات اطیابی`, `فهیمه علی محمدی`, `مریم دانا`, `مریم حق لسان`,
  `مرضیه ندیمی`, `منیره حاتمی`.
- **card-order (34)** — the alt text is a file name (`Picture3`, `11`, `IMG
  20231207 WA0025`, `ش`), so the person comes from the card the image sits in,
  in the same order the clinic lists the colleagues. `src/data/portraits.ts`
  records this per entry, and `src/data/portraits.test.ts` fails if the
  sequence ever drifts. Two card-order pairings were checked by eye as well (the
  lawyer and the developer are both men, as their cards show).

## Where the page shows no face

- **مژگان کشوری** — her card carries the clinic's logo, not a photograph: the
  image's alt text is `کلینیک روان شناسی`. It is recorded with
  `kind: 'logo'`, is not used as her portrait, and has no published copy. Her
  frame keeps the monogram and her profile says why.

## Low-resolution originals

Two of the clinic's originals are small, so their enlarged copies are soft:

- **اسحاق رحیمیان** — original 195×183 px.
- **الهام واعظ** — original 190×190 px.

Both are the real photographs of those colleagues, not substitutes. They get
the pipeline's gentle sharpen (sigma 0.6) rather than the normal one, so no
halo or false detail is added.

## The enhancement pipeline

`scripts/enhancePortraits.ts` runs in GitHub Actions
(`.github/workflows/enhance-portraits.yml`) — a phone has no shell. It reads
`originals/`, writes `enhanced/` and `public/portraits/`, and never touches an
original. Every step is image processing over the colleague's own photograph:

1. Square, face-centred crop and resize to 1024×1024 (`fit=cover`, attention).
2. Exposure and levels from the luminance percentiles (0.5% and 99.5%), one
   curve on all three channels so the colours do not shift, at 75% strength.
3. A gentle gray-world white balance: gain bounded to ±6%, 60% strength.
4. A soft S-curve contrast of +8%.
5. Skin-tone evening only inside the skin hue band: 4% less saturation and a
   2% lift. No smoothing, no reshaping, no beauty effect.
6. The real background is quieted towards one studio tone: outside a soft
   ellipse around the head and shoulders it is desaturated by up to 22% and
   darkened by up to 10%, with a light vignette.
7. Sharpening: sigma 1.0 for a source at least 400 px on its short side; a
   small source gets sigma 0.6 with a lower threshold.
8. WebP at quality 80.

It is not a generative model and nothing is redrawn: no face is reconstructed,
no detail invented and no background replaced (there is no segmentation step).
`sharp` 0.35.6 (Apache-2.0) was added as a dev dependency for this pipeline
only; it is not in the client bundle.


## Changing the published set

1. Copy `enhanced/*.webp` into `public/portraits/`.
2. In `src/data/portraits.ts`, set `PORTRAIT_REUSE_PERMISSION`.
3. `npm run lint && npm test && npm run build`, then deploy.

The test in `src/data/portraits.test.ts` fails if a published file differs from
its enhanced copy, is missing, or sits under the wrong colleague's name.
