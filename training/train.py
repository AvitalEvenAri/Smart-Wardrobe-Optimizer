"""Offline only. Run from root with the extracted fashion-mnist 1.1.0 clothes dir."""

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from sklearn.neural_network import MLPClassifier


def silhouette(x):
    im = Image.fromarray((x.reshape(28, 28) > 25).astype("uint8") * 255)
    im = im.crop(im.getbbox())
    im = im.resize(
        tuple(max(1, round(22 * n / max(im.size))) for n in im.size), Image.Resampling.BILINEAR
    )
    canvas = Image.new("L", (24, 24))
    canvas.paste(im, ((24 - im.width) // 2, (24 - im.height) // 2))
    return np.asarray(canvas).flatten()


def main():
    train, test = [], []
    for label in range(10):
        data = np.array(
            [
                row
                for row in json.loads((Path(sys.argv[1]) / f"{label}.json").read_text())["data"]
                if len(row) == 784
            ],
            dtype=np.uint8,
        )
        unique = np.unique(data, axis=0)
        np.random.default_rng(label).shuffle(unique)
        for i, row in enumerate(unique[:6500]):
            (test if i < 500 else train).append((silhouette(row), label))
    x, y = map(np.array, zip(*train, strict=False))
    model = MLPClassifier(
        hidden_layer_sizes=(96,), random_state=123, max_iter=45, early_stopping=True
    )
    model.fit(x.astype("float32") / 255, y)
    np.savez_compressed(
        "backend/silhouette.npz",
        w=model.coefs_[0],
        v=model.coefs_[1],
        b=model.intercepts_[0],
        c=model.intercepts_[1],
    )
    x, y = map(np.array, zip(*test, strict=False))
    p = model.predict_proba(x.astype("float32") / 255)
    categories = np.array([0, 1, 0, 2, 3, 4, 0, 4, 5, 4])
    correct = categories[p.argmax(axis=1)] == categories[y]
    print(len(train), len(test), model.n_iter_, correct.mean(), (p.argmax(axis=1) == y).mean())
    for threshold in [0.65, 0.85]:
        mask = p.max(axis=1) >= threshold
        print(threshold, mask.sum(), correct[mask].mean())


if __name__ == "__main__":
    main()
