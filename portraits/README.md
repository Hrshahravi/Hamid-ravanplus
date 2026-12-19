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
the pipeline's light sharpen (0.2) rather than the normal one (0.38), and no
upscaling invents facial detail. **Better originals should be requested from
the clinic for these two.**

## The portrait pipeline

Runs in GitHub Actions (`.github/workflows/enhance-portraits.yml`) — a phone has
no shell. It reads `originals/`, writes `cutouts/` (not committed),
`enhanced/` and `public/portraits/`, and never touches an original.

**1. Cutout — `scripts/cutoutPortraits.py`.** Each photograph's background is
removed by an actual segmentation model: rembg 2.0.94 (MIT) with the
`birefnet-portrait` ONNX model, `decontaminate=True` so soft edges (hair,
shoulders, clothing) take the true foreground colour rather than the old
background as a coloured halo. The same pass finds the face with OpenCV
(opencv-python-headless 5.1.0.95, Apache 2.0) Haar frontal-face detection.

**2. Finishing — `scripts/enhancePortraits.ts`** (sharp 0.35.6, Apache 2.0):

1. Framing from the FACE: the face's centre sits on the horizontal centre at
   42% from the top, and the frame's side is 2.6 × the face's height — the same
   head size and head-and-shoulders composition for everyone. When no face is
   found the silhouette sets the frame and the run prints that as a fallback.
2. The cutout is composited on ONE uniform studio gray (#A6A9AD): the old
   background pixels are gone, not desaturated.
3. Exposure and levels from the subject's own pixels only (0.5% and 99.5%
   luminance percentiles), one curve on all three channels, 75% strength.
4. A gentle gray-world white balance on the subject: gain bounded to ±6%, 60%.
5. A soft S-curve contrast of +8%.
6. Skin-tone evening only inside the skin hue band: 4% less saturation, 2%
   lift. No smoothing, no reshaping, no beauty effect.
7. A masked unsharp mask on the subject's interior only (alpha ≥ 248), so the
   soft edge and the gray background are untouched and no halo is drawn on the
   silhouette: 0.38, or 0.2 for a small source.
8. WebP at quality 80.

It is not a generative model: nothing is generated, redrawn or reshaped — no
new face, no invented detail, no changed eyes, nose, lips or age, no invented
clothing. The model only says which pixels are the person, and the framing is
set from the face box.

## Counts of the pipeline

| Measure | Count |
| --- | --- |
| Backgrounds replaced with the studio gray | 45 of 45 |
| Framed on the face / on the silhouette (fallback) | see the workflow log |
| Small sources given the light sharpen | 2 (اسحاق رحیمیان، الهام واعظ) |

## Changing the published set

1. Copy `enhanced/*.webp` into `public/portraits/`.
2. In `src/data/portraits.ts`, set `PORTRAIT_REUSE_PERMISSION`.
3. `npm run lint && npm test && npm run build`, then deploy.
4. Or push a change under `portraits/` or `scripts/` and let the workflow run.

The test in `src/data/portraits.test.ts` fails if a published file differs from
its enhanced copy, is missing, or sits under the wrong colleague's name.
