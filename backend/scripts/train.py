"""Download emmarex/plantdisease, fit the article method, and save its model."""

from pathlib import Path
import sys

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.dataset import load_dataset
from app.methods.registry import METHODS

MODEL_PATH = BACKEND_DIR / "models" / "m01_svm_color_glcm.joblib"


def main():
    images, labels = load_dataset()
    print(f"Dataset terpilih: {len(images)} citra, {len(set(labels))} kelas")
    for label in sorted(set(labels)):
        print(f"  {label}: {(labels == label).sum()} citra")
    method = METHODS["m01_svm_color_glcm"]
    method.fit(images, labels)
    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    method.save(MODEL_PATH)
    print(f"Model tersimpan di: {MODEL_PATH}")


if __name__ == "__main__":
    main()
