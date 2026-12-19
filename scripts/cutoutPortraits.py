"""The cutout step of the portrait pipeline: the colleague's own photograph, with
their background removed by an actual segmentation model, plus the face box used
for the square framing.

Runs on GitHub Actions (`.github/workflows/enhance-portraits.yml`); a phone has
no shell. Tools, all CI-only and none in the client bundle:

  * rembg 2.0.94 (MIT) with the `birefnet-portrait` ONNX model — a human-portrait
    segmentation model. `decontaminate=True` estimates the true foreground colour
    on soft edges, so the old background does not survive as a coloured halo in
    hair or clothing.
  * opencv-python-headless 5.1.0.95 (Apache 2.0) — Haar frontal-face detection
    for the consistent head-and-shoulders framing. Without it, or when no face is
    found, the scripts/enhancePortraits.ts step falls back to the silhouette and
    records that the framing was a fallback.

Nothing here changes a face: the model only says which pixels are the person.
The originals in portraits/originals/ are never written to. Writes
portraits/cutouts/<slug>.png (RGBA, transparent background) and <slug>.json.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps
from rembg import new_session, remove

try:
    import cv2
except Exception:  # the pipeline still cuts out without face detection
    cv2 = None

ROOT = Path(__file__).resolve().parent.parent
ORIGINALS = ROOT / "portraits" / "originals"
CUTOUTS = ROOT / "portraits" / "cutouts"
MANIFEST = ROOT / "src" / "data" / "portraits.ts"

MODEL = "birefnet-portrait"
# The two small originals are enlarged, so the working size stays at their own
# size: no invented detail is added here, the wrapper only keeps the work small.
MAX_SIDE = 1600

ID = re.compile(r"id:\s*'([^']+)'")
FILE = re.compile(r"file:\s*'([^']+)'")
KIND = re.compile(r"kind:\s*'(portrait|logo)'")


def face_portraits() -> list[tuple[str, str]]:
    """The colleagues who have a face, read from the app's own manifest."""
    found: list[tuple[str, str]] = []
    for line in MANIFEST.read_text(encoding="utf-8").splitlines():
        who, where, kind = ID.search(line), FILE.search(line), KIND.search(line)
        if who and where and kind and kind.group(1) == "portrait":
            found.append((who.group(1), where.group(1)))
    return found


def detect_face(image: Image.Image) -> dict[str, int] | None:
    """The largest frontal face, as a box in this image's pixels."""
    if cv2 is None:
        return None
    data = getattr(cv2, "data", None)
    if data is None:
        print("  face detection unavailable: cv2.data is missing")
        return None
    try:
        gray = cv2.cvtColor(np.asarray(image), cv2.COLOR_RGB2GRAY)
    except Exception as error:  # noqa: BLE001 - reported, never fatal
        print(f"  face detection failed: {error}")
        return None
    # The positions are passed positionally: OpenCV's named arguments differ
    # between releases, and a keyword mismatch silently found no face at all.
    for name in ("haarcascade_frontalface_default.xml", "haarcascade_frontalface_alt2.xml"):
        try:
            cascade = cv2.CascadeClassifier(data.haarcascades + name)
            faces = cascade.detectMultiScale(gray, 1.08, 5, 0, (48, 48))
        except Exception as error:  # noqa: BLE001 - reported, never fatal
            print(f"  face detection failed ({name}): {error}")
            continue
        if len(faces) > 0:
            x, y, w, h = max(faces, key=lambda box: int(box[2]) * int(box[3]))
            return {"x": int(x), "y": int(y), "w": int(w), "h": int(h)}
    return None


def main() -> int:
    CUTOUTS.mkdir(parents=True, exist_ok=True)
    faces = face_portraits()
    session = new_session(MODEL)
    done = 0
    failed: list[str] = []

    for who, file in faces:
        slug = re.sub(r"\s+", "-", who)
        source = ORIGINALS / file
        try:
            image = ImageOps.exif_transpose(Image.open(source)).convert("RGB")
            longest = max(image.size)
            if longest > MAX_SIDE:
                scale = MAX_SIDE / longest
                image = image.resize(
                    (round(image.width * scale), round(image.height * scale)),
                    Image.Resampling.LANCZOS,
                )
            face = detect_face(image)
            cutout = remove(image, session=session, decontaminate=True)
            if cutout.mode != "RGBA":
                cutout = cutout.convert("RGBA")
            cutout.save(CUTOUTS / f"{slug}.png")
            (CUTOUTS / f"{slug}.json").write_text(
                json.dumps(
                    {
                        "id": who,
                        "file": file,
                        "width": cutout.width,
                        "height": cutout.height,
                        "face": face,
                        "model": MODEL,
                    },
                    ensure_ascii=False,
                )
                + "\n",
                encoding="utf-8",
            )
            done += 1
            print(
                f"{who}: cut out at {cutout.width}x{cutout.height}, "
                f"face {'found' if face else 'not found'}"
            )
        except Exception as error:  # noqa: BLE001 - the run reports every one
            failed.append(who)
            print(f"{who}: {error}", file=sys.stderr)

    print(f"{done} cut out, {len(failed)} failed, of {len(faces)}")
    if failed:
        print("failed: " + ", ".join(failed), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
