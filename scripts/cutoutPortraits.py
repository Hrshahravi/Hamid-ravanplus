"""The cutout step of the portrait pipeline: the colleague's own photograph, with
their background removed by an actual segmentation model, plus the face the
square framing is set from.

Runs on GitHub Actions (`.github/workflows/enhance-portraits.yml`); a phone has
no shell. Tools, all CI-only and none in the client bundle:

  * rembg 2.0.94 (MIT) with the `birefnet-portrait` ONNX model — a human-portrait
    segmentation model. `decontaminate=True` estimates the true foreground colour
    on soft edges, so the old background does not survive as a coloured halo in
    hair or clothing.
  * opencv-python-headless 5.1.0.95 (Apache 2.0) with YuNet, from
    `.github/models/face_detection_yunet_2023mar.onnx` (the model OpenCV's own
    zoo publishes). OpenCV 5 ships no Haar CascadeClassifier — the earlier call
    raised `module 'cv2' has no attribute 'CascadeClassifier'`, which was caught
    and swallowed — so no face was ever found and every portrait was framed on
    the silhouette. YuNet reports the two eyes as well as a box, and the distance
    between them is what keeps the same head size across the collection.
  * scipy 1.18.1 (BSD-3-Clause, already installed with rembg) drops pieces the
    segmentation model leaves behind that are too small to be part of the person.

Nothing here changes a face: the model only says which pixels are the person.
The originals in portraits/originals/ are never written to. Writes
portraits/cutouts/<slug>.png (RGBA, transparent background) and <slug>.json.
"""

from __future__ import annotations

import json
import math
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps
from rembg import new_session, remove
from scipy import ndimage

try:
    import cv2
except Exception:  # the segmentation still runs without a face
    cv2 = None

ROOT = Path(__file__).resolve().parent.parent
ORIGINALS = ROOT / "portraits" / "originals"
CUTOUTS = ROOT / "portraits" / "cutouts"
MANIFEST = ROOT / "src" / "data" / "portraits.ts"
FACE_MODEL = ROOT / ".github" / "models" / "face_detection_yunet_2023mar.onnx"

MODEL = "birefnet-portrait"
# The two small originals are enlarged, so the working size stays at their own
# size: no invented detail is added here, the wrapper only keeps the work small.
MAX_SIDE = 1600
# YuNet's own thresholds: a face under this score is not treated as a face.
FACE_SCORE = 0.6
# A piece of the cutout smaller than this share of the person is left-behind
# debris, not the person: the head, hair, hands and clothing are all far larger.
SPECK_SHARE = 0.01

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


def detect_face(image: Image.Image) -> dict[str, float] | None:
    """The largest face YuNet finds: its box, its score and the distance
    between the two eyes, all in this image's own pixels."""
    if cv2 is None:
        print("  face detection unavailable: OpenCV is not importable")
        return None
    if not FACE_MODEL.exists():
        print(f"  face detection unavailable: {FACE_MODEL.name} is missing")
        return None
    try:
        detector = cv2.FaceDetectorYN.create(
            str(FACE_MODEL), "", (image.width, image.height), FACE_SCORE, 0.3, 5000
        )
        bgr = np.ascontiguousarray(np.asarray(image)[:, :, ::-1])
        _, faces = detector.detect(bgr)
    except Exception as error:  # noqa: BLE001 - reported, never fatal
        print(f"  face detection failed: {error}")
        return None
    if faces is None or len(faces) == 0:
        return None
    # [x, y, w, h, right eye x,y, left eye x,y, nose x,y, mouth x,y, score]
    box = max(faces, key=lambda row: float(row[2]) * float(row[3]))
    x, y, w, h = (int(round(float(value))) for value in box[:4])
    eyes = math.dist((float(box[4]), float(box[5])), (float(box[6]), float(box[7])))
    return {
        "x": x,
        "y": y,
        "w": w,
        "h": h,
        "eyes": round(eyes, 1),
        "score": round(float(box[-1]), 3),
    }


def drop_specks(cutout: Image.Image) -> Image.Image:
    """Clear pieces of the cutout too small to be part of the person, so the
    studio gray is not speckled with debris the model left behind."""
    pixels = np.array(cutout)
    if pixels.ndim != 3 or pixels.shape[2] != 4:
        return cutout
    mask = pixels[:, :, 3] > 127
    labels, count = ndimage.label(mask, structure=np.ones((3, 3), dtype=int))
    if count <= 1:
        return cutout
    sizes = np.bincount(labels.ravel())
    sizes[0] = 0
    keep = sizes >= max(32, SPECK_SHARE * sizes.max())
    dropped = int(count - int(keep.sum()))
    if dropped == 0:
        return cutout
    pixels[~keep[labels], 3] = 0
    print(f"  dropped {dropped} stray piece(s) of the cutout")
    return Image.fromarray(pixels)


def main() -> int:
    CUTOUTS.mkdir(parents=True, exist_ok=True)
    faces = face_portraits()
    session = new_session(MODEL)
    done = 0
    framed = 0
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
            cutout = drop_specks(cutout)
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
            if face:
                framed += 1
            eyes = f"{face['eyes']:.0f}px eyes, score {face['score']:.2f}" if face else "no face"
            print(f"{who}: cut out at {cutout.width}x{cutout.height}, {eyes}")
        except Exception as error:  # noqa: BLE001 - the run reports every one
            failed.append(who)
            print(f"{who}: {error}", file=sys.stderr)

    print(f"{done} cut out, {framed} with a face, {len(failed)} failed, of {len(faces)}")
    if failed:
        print("failed: " + ", ".join(failed), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
