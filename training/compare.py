"""Offline garment benchmark. No production credentials, user files or API calls."""

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

from backend.vision import LABELS, predict_label

BASE = Path(__file__).resolve().parents[1]
MODELS = ("forma96", "linear", "compact32", "wide192", "augment96")


def prepare(root, work):
    from training.train import silhouette

    train, test = [], []
    for label in range(len(LABELS)):
        raw = json.loads((root / f"{label}.json").read_text())["data"]
        rows = np.unique(np.asarray([r for r in raw if len(r) == 784], dtype=np.uint8), axis=0)
        np.random.default_rng(label).shuffle(rows)
        for i, row in enumerate(rows[:6500]):
            (test if i < 500 else train).append((silhouette(row), label))
    for name, pairs in [("train", train), ("test", test)]:
        x, y = zip(*pairs, strict=True)
        np.savez(work / f"{name}.npz", x=np.array(x), y=np.array(y))
        print(name, len(y), flush=True)


def rotate(row, degrees):
    return np.asarray(
        Image.fromarray(row.reshape(24, 24)).rotate(degrees, resample=Image.Resampling.BILINEAR)
    ).ravel()


def fit(work):
    from sklearn.linear_model import RidgeClassifier
    from sklearn.neural_network import MLPClassifier

    with np.load(work / "train.npz") as data:
        x, y = data["x"].astype("float32") / 255, data["y"]
    for name, units in [("linear", 0), ("compact32", 32), ("wide192", 192), ("augment96", 96)]:
        if name == "augment96":
            rng = np.random.default_rng(391)
            angles = rng.uniform(-20, 20, len(x))
            tilted = np.stack([rotate(row, a) for row, a in zip(x, angles, strict=True)])
            x = np.concatenate([x, tilted])
            y = np.tile(y, 2)
        if units:
            clf = MLPClassifier(
                hidden_layer_sizes=(units,), random_state=123, max_iter=45, early_stopping=True
            )
            clf.fit(x, y)
            weights = dict(
                w=clf.coefs_[0], v=clf.coefs_[1], b=clf.intercepts_[0], c=clf.intercepts_[1]
            )
        else:
            clf = RidgeClassifier(alpha=10)
            clf.fit(x, y)
            weights = dict(w=clf.coef_.T, b=clf.intercept_)
        np.savez_compressed(work / f"{name}.npz", **weights)
        print(name, getattr(clf, "n_iter_", None), flush=True)


def logits(x, model):
    hidden = x @ model["w"] + model["b"]
    if "v" not in model:
        return hidden
    return np.maximum(hidden, 0) @ model["v"] + model["c"]


def stats(scores, y, neural):
    cats = np.array([name for name, _ in LABELS])
    pred = scores.argmax(axis=1)
    ok = cats[y] == cats[pred]
    result = {
        "n": len(y),
        "correct_category": int(ok.sum()),
        "correct_kind": int((y == pred).sum()),
    }
    if neural:
        probs = np.exp(scores - scores.max(axis=1, keepdims=True))
        probs /= probs.sum(axis=1, keepdims=True)
        accepted = np.array([bool(predict_label(row)) for row in probs])
        result.update(accepted=int(accepted.sum()), correct_accepted=int(ok[accepted].sum()))
    return result


def latency(samples):
    median, p95 = np.percentile(samples, [50, 95])
    return {"median_ms": round(float(median), 5), "p95_ms": round(float(p95), 5)}


def evaluate(work, name):
    import resource
    from time import perf_counter_ns

    path = BASE / "backend/silhouette.npz" if name == "forma96" else work / f"{name}.npz"
    start = perf_counter_ns()
    with np.load(path, allow_pickle=False) as f:
        model = dict(f)
    load = (perf_counter_ns() - start) / 1e6
    with np.load(work / "test.npz") as f:
        x, y = f["x"].astype("float32") / 255, f["y"]
    # Warm up before timing single-image inference. Batch scoring is separate.
    for row in x[:100]:
        logits(row, model)
    times = []
    for row in x:
        start = perf_counter_ns()
        logits(row, model)
        times.append((perf_counter_ns() - start) / 1e6)
    scores = logits(x, model)
    report = dict(
        name=name,
        weights_bytes=path.stat().st_size,
        load_ms=round(load, 2),
        parameters_bytes=sum(a.nbytes for a in model.values()),
        core=latency(times),
        clean=stats(scores, y, "v" in model),
    )
    # Same rotations for all candidates, balanced across each class.
    rotated = np.stack([rotate(row, 15 if i % 2 else -15) for i, row in enumerate(x)])
    report["rotated"] = stats(logits(rotated, model), y, "v" in model)
    report["peak_eval_mib"] = round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024, 1)
    return report


def demo(work):
    from io import BytesIO
    from time import perf_counter_ns
    from unittest.mock import patch

    from backend import vision

    # Ground truth from prototype/src/data.ts. Sunglasses are out of vocabulary.
    assets = {
        "denim": ["Top", "Top", "Bottom", "Bag", "Footwear", "Accessory"],
        "closet": ["Outerwear", "Top", "Bottom", "Outerwear", "Bottom", "Footwear"],
    }
    models = {}
    for name in MODELS:
        path = BASE / "backend/silhouette.npz" if name == "forma96" else work / f"{name}.npz"
        with np.load(path, allow_pickle=False) as f:
            models[name] = dict(f)
    cases = []
    for sheet, labels in assets.items():
        with Image.open(BASE / f"prototype/src/assets/{sheet}.webp") as src:
            for i, label in enumerate(labels):
                x, y = i % 3 * 512, i // 3 * 512
                tile = src.crop((x, y, x + 512, y + 512)).convert("RGBA")
                for scene in ("transparent", "plain", "striped"):
                    image = tile
                    if scene != "transparent":
                        bg = np.full((512, 512, 3), 245, dtype=np.uint8)
                        if scene == "striped":
                            bg[:, ::2] = [100, 145, 180]
                            bg = np.repeat(bg[:, :16], 32, axis=1)
                        image = Image.alpha_composite(Image.fromarray(bg).convert("RGBA"), tile)
                    buf = BytesIO()
                    image.save(buf, "WEBP", quality=87)
                    cases.append((scene, f"{sheet}-{i}", label, buf.getvalue()))
    results = []
    original = vision.classify
    for scene, item, label, photo in cases:
        features = []
        filtered = {}

        def capture(mask, features=features, filtered=filtered):
            for key, m in models.items():
                if "v" in m:
                    with patch.multiple(vision, W=m["w"], B=m["b"], V=m["v"], C=m["c"]):
                        filtered[key] = original(mask).get("category")
            mask = mask.crop(mask.getbbox())
            crop = mask.resize(
                tuple(max(1, round(22 * n / max(mask.size))) for n in mask.size),
                Image.Resampling.BILINEAR,
            )
            canvas = Image.new("L", (24, 24))
            canvas.paste(crop, ((24 - crop.width) // 2, (24 - crop.height) // 2))
            features.append(np.asarray(canvas, dtype="float32").ravel() / 255)
            return original(mask)

        with patch.object(vision, "classify", capture):
            regions = vision.analyze(photo)
        raw = {}
        if len(features) == 1:
            raw = {
                key: LABELS[int(logits(features[0], m).argmax())][0] for key, m in models.items()
            }
        times = []
        for _ in range(3):
            start = perf_counter_ns()
            vision.analyze(photo)
            times.append((perf_counter_ns() - start) / 1e6)
        results.append(
            dict(
                scene=scene,
                item=item,
                expected=label,
                regions=len(regions),
                prediction=regions[0].get("category") if len(regions) == 1 else None,
                raw=raw,
                filtered=filtered if len(regions) == 1 else {},
                ms=[round(v, 3) for v in times],
            )
        )
    return results


def main():
    import resource
    import subprocess

    if sys.argv[1] == "score":
        print(json.dumps(evaluate(Path(sys.argv[2]), sys.argv[3])))
        return
    root, work = map(Path, sys.argv[1:3])
    if work.resolve().is_relative_to(BASE):
        raise ValueError("Keep models and datasets outside the repository")
    work.mkdir(parents=True, exist_ok=True)
    if "--reuse" not in sys.argv:
        prepare(root, work)
        fit(work)
        return subprocess.run(
            [sys.executable, "-m", "training.compare", str(root), str(work), "--reuse"], check=True
        )
    scores = [
        json.loads(
            subprocess.check_output(
                [sys.executable, "-m", "training.compare", "score", str(work), name]
            )
        )
        for name in MODELS
    ]
    data = {
        "models": scores,
        "demo": demo(work),
        "peak_demo_mib": round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024, 1),
    }
    (work / "report.json").write_text(json.dumps(data, indent=2))
    print(json.dumps(scores))


if __name__ == "__main__":
    main()
