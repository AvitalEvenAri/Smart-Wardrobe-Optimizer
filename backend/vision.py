"""Private flat-lay processing. No network, persistence or face analysis."""

from base64 import b64encode
from io import BytesIO
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

LABELS = [
    ("Top", "T-shirt"),
    ("Bottom", "Trousers"),
    ("Top", "Pullover"),
    ("Dress", "Dress"),
    ("Outerwear", "Coat"),
    ("Footwear", "Sandal"),
    ("Top", "Shirt"),
    ("Footwear", "Sneaker"),
    ("Bag", "Bag"),
    ("Footwear", "Ankle boot"),
]
PALETTE = {
    "black": "181818",
    "white": "f9f9f8",
    "grey": "888888",
    "cream": "eee1c4",
    "brown": "815337",
    "red": "cf3037",
    "orange": "ee8936",
    "yellow": "edd24a",
    "green": "409056",
    "blue": "336dc1",
    "navy": "212e50",
    "purple": "8952a0",
    "pink": "e697b2",
    "teal": "269797",
}
RGB = np.array([list(bytes.fromhex(x)) for x in PALETTE.values()], dtype="float32")
with np.load(Path(__file__).with_name("silhouette.npz"), allow_pickle=False) as weights:
    W, B, V, C = (weights[x] for x in "wbvc")


def predict_label(probabilities):
    """Fall back to a family only when the model agrees across subtypes."""
    index = int(probabilities.argmax())
    category, kind = LABELS[index]
    score = float(probabilities[index])
    if score >= 0.65:
        return dict(category=category, kind=kind, score=round(score, 2))
    family = sum(
        float(p) for (group, _), p in zip(LABELS, probabilities, strict=True) if group == category
    )
    if family >= 0.90:
        return dict(category=category, score=round(family, 2))
    return {}


def classify(mask):
    mask = mask.crop(mask.getbbox())
    if min(mask.size) < 8 or mask.histogram()[255] > 0.92 * mask.width * mask.height:
        return {}
    scaled = mask.resize(
        tuple(max(1, round(22 * n / max(mask.size))) for n in mask.size), Image.Resampling.BILINEAR
    )
    canvas = Image.new("L", (24, 24))
    canvas.paste(scaled, ((24 - scaled.width) // 2, (24 - scaled.height) // 2))
    x = np.asarray(canvas, dtype="float32").flatten() / 255
    logits = np.maximum(0, x @ W + B) @ V + C
    prob = np.exp(logits - logits.max())
    prediction = predict_label(prob / prob.sum())
    if not prediction:
        return {}
    category = prediction["category"]
    # Reject conflicting silhouettes, including diagonally placed pairs and flared skirts.
    ys, xs = np.nonzero(np.asarray(mask))
    if np.std(xs) and np.std(ys) and abs(np.corrcoef(xs, ys)[0, 1]) > 0.32:
        return {}
    silhouette = np.asarray(mask) > 0
    if category == "Bag" and np.mean(silhouette != silhouette[:, ::-1]) > 0.22:
        return {}
    if category == "Dress" and np.ptp(xs[ys < mask.height * 0.3]) < 0.68 * mask.width:
        return {}
    return prediction


def components(binary):
    h, w = binary.shape
    pending = set(zip(*np.where(binary), strict=False))
    while pending:
        stack = [pending.pop()]
        blob = []
        while stack:
            y, x = stack.pop()
            blob.append((y, x))
            for point in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if point in pending:
                    pending.remove(point)
                    stack.append(point)
        if len(blob) >= max(60, h * w * 0.018):
            yield tuple(zip(*blob, strict=False))


def stripes(rgb, shape):
    # Require repeated, aligned bands in the middle of the silhouette.
    left, top, right, bottom = shape.getbbox()
    w, h = right - left, bottom - top
    center = np.s_[top + h // 4 : bottom - h // 4, left + w // 4 : right - w // 4]
    if min(w, h) < 44 or np.asarray(shape)[center].min() == 0:
        return False
    light = rgb[center].mean(axis=2)
    for view in (light, light.T):
        profile = view.mean(axis=1)
        low, high = np.percentile(profile, [15, 85])
        transitions = np.flatnonzero(np.diff(profile > (high + low) / 2))
        if high - low > 58 and len(transitions) >= 5 and view.std(axis=1).mean() < 22:
            gaps = np.diff(transitions)
            if gaps.min() >= 2 and gaps.std() < 0.45 * gaps.mean():
                return True
    return False


def analyze(image):
    photo = Image.open(BytesIO(image)).convert("RGBA")
    photo.thumbnail((1024, 1024))
    small = photo.copy()
    small.thumbnail((256, 256))
    mask = foreground(small)
    if mask is None:
        return []
    rgb = np.asarray(small, dtype="float32")[:, :, :3]
    results = []
    for coords in sorted(components(np.asarray(mask)), key=lambda c: min(c[1]))[:5]:
        region = np.zeros((mask.height, mask.width), dtype="uint8")
        region[coords] = 255
        shape = Image.fromarray(region)
        if len(coords[0]) > 0.88 * region.size:
            continue
        color_ids = ((rgb[coords][:, None, :] - RGB) ** 2).sum(axis=2).argmin(axis=1)
        fractions = np.bincount(color_ids) / len(color_ids)
        colors = [list(PALETTE)[i] for i in fractions.argsort()[::-1][:2] if fractions[i] >= 0.16]
        alpha = shape.resize(photo.size, Image.Resampling.BILINEAR)
        crop = photo.copy()
        crop.putalpha(alpha)
        out = BytesIO()
        crop.crop(alpha.getbbox()).save(out, "WEBP", quality=90)
        results.append(
            dict(
                **classify(shape),
                outline=outline(shape),
                striped=stripes(rgb, shape),
                colors=colors,
                photo=b64encode(out.getvalue()).decode(),
            )
        )
    return results


def foreground(small):
    pixels = np.asarray(small, dtype="float32")
    rgb = pixels[:, :, :3]
    edges = np.concatenate((pixels[0], pixels[-1], pixels[:, 0], pixels[:, -1]))
    opaque = pixels[:, :, 3] > 100
    if np.median(edges[:, 3]) > 100:
        background = np.median(edges[:, :3], axis=0)
        if np.percentile(abs(edges[:, :3] - background).max(axis=1), 85) > 32:
            return None
        opaque &= abs(rgb - background).max(axis=2) > 34
    mask = Image.fromarray(opaque.astype("uint8") * 255).filter(ImageFilter.MedianFilter(3))
    return mask


def outline(mask):
    """Coarse silhouette occupancy only, no RGB or source pixels."""
    if mask is None or not mask.getbbox():
        return None
    crop = mask.crop(mask.getbbox())
    if min(crop.size) < 8 or crop.histogram()[255] > 0.94 * crop.width * crop.height:
        return None
    crop.thumbnail((8, 8), Image.Resampling.BOX)
    grid = Image.new("L", (8, 8))
    grid.paste(crop, ((8 - crop.width) // 2, (8 - crop.height) // 2))
    return "".join("1" if v >= 128 else "0" for v in grid.tobytes())


def thumbnail_outline(image):
    photo = Image.open(BytesIO(image)).convert("RGBA")
    photo.thumbnail((128, 128))
    return outline(foreground(photo))
