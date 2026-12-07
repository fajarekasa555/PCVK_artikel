import base64
import io
import time
from pathlib import Path

import joblib
import numpy as np
from PIL import Image
from skimage import color, exposure, util
from skimage.feature import graycomatrix, graycoprops
from sklearn.model_selection import GridSearchCV, StratifiedKFold
from sklearn.multiclass import OneVsRestClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

from .base import BaseMethod


class SVMColorGLCM(BaseMethod):
    MIN_PROFILE_SUPPORT = 3
    meta = {
        "id": "m01_svm_color_glcm",
        "nama": "SVM + Color Moments + GLCM",
        "artikel": "Support Vector Machine (SVM) for Tomato Leaf Disease Detection",
        "penulis": "Ibrahim et al.",
        "tahun": 2025,
        "catatan": "Rekonstruksi: paper tidak menjelaskan rasio train/test, kernel, atau parameter SVM.",
    }

    def __init__(self):
        self.model = None
        self.classes_ = None
        self.class_profiles_ = {}

    @staticmethod
    def _rgb(image):
        arr = np.asarray(image)
        if arr.ndim == 2:
            arr = np.stack([arr] * 3, axis=-1)
        if arr.shape[-1] == 4:
            arr = arr[..., :3]
        if arr.ndim != 3 or arr.shape[-1] != 3:
            raise ValueError("Citra harus memiliki kanal RGB.")
        return util.img_as_float32(arr)

    @classmethod
    def extract_features(cls, image):
        rgb = cls._rgb(image)
        enhanced = np.stack([exposure.rescale_intensity(rgb[..., c], in_range="image", out_range=(0, 1)) for c in range(3)], axis=-1)
        features = []
        for channel in range(3):
            values = enhanced[..., channel].ravel().astype(np.float64)
            mean = values.mean()
            std = values.std()
            skewness = np.mean((values - mean) ** 3) / (std ** 3) if std > 1e-12 else 0.0
            features.extend([mean, std, skewness])
        gray = color.rgb2gray(enhanced)
        gray8 = util.img_as_ubyte(gray)
        glcm = graycomatrix(gray8, distances=[1], angles=np.deg2rad([0, 45, 90, 135]), levels=256, symmetric=True, normed=True)
        features.extend(float(graycoprops(glcm, prop).mean()) for prop in ("contrast", "correlation", "energy", "homogeneity"))
        probabilities = glcm[:, :, 0, :]
        entropies = -np.sum(np.where(probabilities > 0, probabilities * np.log2(np.maximum(probabilities, 1e-12)), 0), axis=(0, 1))
        features.append(float(entropies.mean()))
        return np.asarray(features, dtype=np.float64)

    @staticmethod
    def _steps(image):
        rgb = SVMColorGLCM._rgb(image)
        enhanced = np.stack([exposure.rescale_intensity(rgb[..., c], in_range="image", out_range=(0, 1)) for c in range(3)], axis=-1)
        gray = color.rgb2gray(enhanced)
        return [("Citra asli", rgb), ("Contrast adjustment", enhanced), ("Grayscale", gray)]

    @staticmethod
    def _image_base64(array):
        arr = np.asarray(np.clip(array * (255 if array.max() <= 1 else 1), 0, 255), dtype=np.uint8)
        if arr.ndim == 2:
            pil = Image.fromarray(arr, mode="L")
        else:
            pil = Image.fromarray(arr, mode="RGB")
        output = io.BytesIO()
        pil.save(output, format="PNG")
        return "data:image/png;base64," + base64.b64encode(output.getvalue()).decode("ascii")

    def pipeline_steps(self, image):
        return [{"name": name, "image_base64": self._image_base64(array)} for name, array in self._steps(image)]

    def feature_details(self, image):
        """Return named feature values for the explanatory UI."""
        values = self.extract_features(image)
        names = [f"{channel} {stat}" for channel in "RGB" for stat in ("mean", "std", "skewness")]
        names.extend(["GLCM contrast", "GLCM correlation", "GLCM energy", "GLCM homogeneity", "GLCM entropy"])
        details = [{"name": name, "value": float(value)} for name, value in zip(names, values)]
        if self.model is not None:
            scaler = self.model.named_steps["scaler"]
            standardized = scaler.transform(values.reshape(1, -1))[0]
            for item, value in zip(details, standardized):
                item["standardized_value"] = float(value)
        return details

    def fit(self, images, labels) -> None:
        X = np.vstack([self.extract_features(image) for image in images])
        y = np.asarray(labels)
        estimator = Pipeline([("scaler", StandardScaler()), ("classifier", OneVsRestClassifier(SVC(kernel="rbf", probability=True)))])
        counts = np.unique(y, return_counts=True)[1]
        folds = min(3, int(counts.min()))
        if folds < 2:
            estimator.set_params(classifier__estimator__C=1.0, classifier__estimator__gamma="scale")
            self.model = estimator.fit(X, y)
        else:
            cv = StratifiedKFold(n_splits=folds, shuffle=True, random_state=42)
            search = GridSearchCV(estimator, {"classifier__estimator__C": [0.1, 1, 10], "classifier__estimator__gamma": ["scale", 0.01, 0.1]}, cv=cv, scoring="f1_macro", n_jobs=1)
            self.model = search.fit(X, y).best_estimator_
        self.classes_ = self.model.classes_
        self.class_profiles_ = {
            str(label): {
                "q1": np.percentile(X[y == label], 25, axis=0),
                "median": np.median(X[y == label], axis=0),
                "q3": np.percentile(X[y == label], 75, axis=0),
            }
            for label in self.classes_
        }

    def predict(self, image) -> dict:
        if self.model is None:
            raise RuntimeError("Model belum dilatih. Jalankan benchmark setelah menyiapkan dataset.")
        start = time.perf_counter()
        features = self.extract_features(image).reshape(1, -1)
        probabilities = self.model.predict_proba(features)[0]
        svm_label = str(self.model.predict(features)[0])
        scores = {str(c): float(p) for c, p in zip(self.classes_, probabilities)}
        profile_supports = {
            class_name: int(np.sum((features[0] >= profile["q1"]) & (features[0] <= profile["q3"])))
            for class_name, profile in self.class_profiles_.items()
        }
        label = svm_label
        profile_support = None
        if svm_label == "Early Blight":
            if "Early Blight" in profile_supports and "Late Blight" in profile_supports:
                early_support = profile_supports["Early Blight"]
                late_support = profile_supports["Late Blight"]
                # Ignore small overlaps; only correct a clear profile mismatch.
                if late_support >= early_support + 3:
                    label = "Late Blight"
                    profile_support = (early_support, late_support)

        candidate_label = label
        uncertain = (
            candidate_label in profile_supports
            and profile_supports[candidate_label] < self.MIN_PROFILE_SUPPORT
        )
        if uncertain:
            explanation = self.explain_features(
                features[0], candidate_label, scores[candidate_label]
            )
            support = profile_supports[candidate_label]
            explanation["summary"] = (
                f"SVM memberi skor tertinggi untuk {svm_label} ({scores[svm_label]:.1%}), "
                f"tetapi hanya {support} dari 14 fitur berada dalam rentang tengah "
                f"profil {candidate_label} (batas minimum {self.MIN_PROFILE_SUPPORT}). "
                "Hasil ditandai Tidak yakin karena gambar kurang cocok dengan data latih."
            )
            label = "Tidak yakin"
        else:
            explanation = self.explain_features(features[0], str(label), scores[str(label)])
        if profile_support and not uncertain:
            early_support, late_support = profile_support
            explanation["summary"] = (
                f"SVM memilih Early Blight ({scores['Early Blight']:.1%}), tetapi kecocokan profil fitur "
                f"lebih kuat untuk Late Blight ({late_support} dari 14 fitur berada dalam rentang tengah, "
                f"dibanding {early_support} untuk Early Blight). Prediksi dikoreksi ke Late Blight; "
                f"skor SVM kelas terpilih {scores['Late Blight']:.1%}."
            )
        return {
            "label": str(label),
            "svm_label": svm_label,
            "uncertain": uncertain,
            "scores": scores,
            "explanation": explanation,
            "latency_ms": (time.perf_counter() - start) * 1000,
        }

    def explain_features(self, features, label, score):
        names = [f"{channel} {stat}" for channel in "RGB" for stat in ("mean", "std", "skewness")]
        names.extend(["GLCM contrast", "GLCM correlation", "GLCM energy", "GLCM homogeneity", "GLCM entropy"])
        profile = self.class_profiles_.get(label)
        if profile is None:
            return {"summary": f"Skor SVM tertinggi adalah untuk kelas {label} ({score:.1%}). Rincian profil fitur belum tersedia." , "features": []}

        q1, median, q3 = profile["q1"], profile["median"], profile["q3"]
        width = np.maximum(q3 - q1, 1e-6)
        deviation = np.abs(features - median) / width
        closest = np.argsort(deviation)[:3]
        in_range = int(np.sum((features >= q1) & (features <= q3)))
        items = [{
            "name": names[i],
            "value": float(features[i]),
            "q1": float(q1[i]),
            "q3": float(q3[i]),
            "within_range": bool(q1[i] <= features[i] <= q3[i]),
        } for i in closest]
        return {
            "summary": f"Kombinasi fitur mendapat skor SVM tertinggi untuk {label} ({score:.1%}). {in_range} dari 14 fitur berada dalam rentang tengah sampel latih kelas ini.",
            "features": items,
        }

    def save(self, path: str | Path) -> None:
        joblib.dump({"model": self.model, "classes": self.classes_, "class_profiles": self.class_profiles_}, path)

    def load(self, path: str | Path) -> None:
        artifact = joblib.load(path)
        self.model, self.classes_ = artifact["model"], artifact["classes"]
        self.class_profiles_ = artifact.get("class_profiles", {})
