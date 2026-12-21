"""Run as python -m training.evaluate_categories PATH_TO_CLOTHES, without retraining."""

import json
import sys
from pathlib import Path

import numpy as np

from backend.vision import LABELS, B, C, V, W, predict_label
from training.train import silhouette


def validation_rows(root):
    # Reproduce the held-out split from training.train, before photo segmentation.
    for label, (category, _) in enumerate(LABELS):
        rows = json.loads((root / f"{label}.json").read_text())["data"]
        unique = np.unique(np.asarray([r for r in rows if len(r) == 784], dtype=np.uint8), axis=0)
        np.random.default_rng(label).shuffle(unique)
        for row in unique[:500]:
            yield silhouette(row), category


def main(root):
    images, expected = zip(*validation_rows(root), strict=True)
    x = np.asarray(images, dtype="float32") / 255
    logits = np.maximum(0, x @ W + B) @ V + C
    p = np.exp(logits - logits.max(axis=1, keepdims=True))
    probabilities = p / p.sum(axis=1, keepdims=True)
    print("Validation size", len(images))
    for group, specific in [("Subtype accepted", True), ("Family only", False)]:
        matches = []
        for scores, category in zip(probabilities, expected, strict=True):
            result = predict_label(scores)
            if result and ("kind" in result) == specific:
                matches.append(result["category"] == category)
        print(group, "correct categories", sum(matches), "of", len(matches))


if __name__ == "__main__":
    main(Path(sys.argv[1]))
