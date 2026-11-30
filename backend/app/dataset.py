"""Download and load a reproducible 250-image tomato disease subset."""

import random
import re
from pathlib import Path

import kagglehub
import numpy as np
from PIL import Image, UnidentifiedImageError

DATASET_HANDLE = "emmarex/plantdisease"
IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}
SAMPLES_PER_CLASS = 500
RANDOM_SEED = 42

# Canonical output labels are deliberately limited to the five tomato classes
# used in the article's experiment description. Kaggle folder names vary a bit.
CLASS_ALIASES = {
    "bacterialspot": "Bacterial Spot",
    "tomatobacterialspot": "Bacterial Spot",
    "yellowleafcurlvirus": "Yellow Leaf Curl Virus",
    "tomatoyellowleafcurlvirus": "Yellow Leaf Curl Virus",
    "tomatotomatoyellowleafcurlvirus": "Yellow Leaf Curl Virus",
    "earlyblight": "Early Blight",
    "tomatoearlyblight": "Early Blight",
    "lateblight": "Late Blight",
    "tomatolateblight": "Late Blight",
    "healthy": "Healthy",
    "tomatohealthy": "Healthy",
}
TARGET_CLASSES = tuple(dict.fromkeys(CLASS_ALIASES.values()))


def _class_label(folder_name: str):
    key = re.sub(r"[^a-z0-9]", "", folder_name.lower())
    return CLASS_ALIASES.get(key)


def download_dataset() -> Path:
    """Download the requested dataset through KaggleHub's local cache."""
    return Path(kagglehub.dataset_download(DATASET_HANDLE))


def load_dataset(root: str | Path | None = None, samples_per_class: int = SAMPLES_PER_CLASS, seed: int = RANDOM_SEED):
    """Load a balanced, seeded subset from the five specified tomato classes."""
    root = Path(root) if root else download_dataset()
    candidates = {label: [] for label in TARGET_CLASSES}
    for path in root.rglob("*"):
        if not path.is_file() or path.suffix.lower() not in IMAGE_SUFFIXES:
            continue
        label = _class_label(path.parent.name)
        if label:
            candidates[label].append(path)

    unavailable = [label for label, paths in candidates.items() if len(paths) < samples_per_class]
    if unavailable:
        counts = ", ".join(f"{label}: {len(candidates[label])}" for label in unavailable)
        raise ValueError(f"Tidak cukup citra untuk mengambil {samples_per_class} per kelas ({counts}).")

    rng = random.Random(seed)
    images, labels = [], []
    for label in TARGET_CLASSES:
        selected = rng.sample(sorted(candidates[label]), samples_per_class)
        for path in selected:
            try:
                with Image.open(path) as image:
                    images.append(np.asarray(image.convert("RGB")))
                labels.append(label)
            except (UnidentifiedImageError, OSError):
                continue

    counts = {label: labels.count(label) for label in TARGET_CLASSES}
    short_classes = [label for label, count in counts.items() if count < samples_per_class]
    if short_classes:
        raise ValueError(f"Ada citra yang gagal dibaca; jumlah sampel kurang untuk: {', '.join(short_classes)}.")
    return images, np.asarray(labels)
