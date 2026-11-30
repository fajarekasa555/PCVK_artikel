"""Download emmarex/plantdisease, fit the article method, and save its model."""

import argparse
from pathlib import Path
import sys

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.dataset import load_dataset
from app.methods.registry import METHODS
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix
from sklearn.model_selection import train_test_split

MODEL_PATH = BACKEND_DIR / "models" / "m01_svm_color_glcm.joblib"


def main():
    parser = argparse.ArgumentParser(description="Latih dan evaluasi SVM pada subset PlantVillage.")
    parser.add_argument("--dataset-dir", type=Path, help="Folder dataset yang sudah diunduh (opsional).")
    parser.add_argument("--samples-per-class", type=int, default=500, help="Jumlah citra per kelas (default: 500).")
    args = parser.parse_args()
    images, labels = load_dataset(root=args.dataset_dir, samples_per_class=args.samples_per_class)
    print(f"Dataset terpilih: {len(images)} citra, {len(set(labels))} kelas")
    for label in sorted(set(labels)):
        print(f"  {label}: {(labels == label).sum()} citra")

    method = METHODS["m01_svm_color_glcm"]
    train_images, test_images, train_labels, test_labels = train_test_split(
        images, labels, test_size=0.2, random_state=42, stratify=labels
    )
    print(f"\nEvaluasi holdout: {len(train_images)} data latih, {len(test_images)} data uji")
    method.fit(train_images, train_labels)
    predictions = [method.predict(image)["label"] for image in test_images]
    class_order = sorted(set(labels))
    print(f"Akurasi data uji: {accuracy_score(test_labels, predictions):.3f}")
    print("\nLaporan per kelas:")
    print(classification_report(test_labels, predictions, labels=class_order, zero_division=0))
    print("Confusion matrix (baris = label aktual, kolom = prediksi):")
    print(f"Urutan kelas: {class_order}")
    print(confusion_matrix(test_labels, predictions, labels=class_order))

    print(f"\nMelatih ulang model final menggunakan seluruh {len(images)} citra...")
    method.fit(images, labels)
    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    method.save(MODEL_PATH)
    print(f"Model tersimpan di: {MODEL_PATH}")


if __name__ == "__main__":
    main()
