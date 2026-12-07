from pathlib import Path

from fastapi.testclient import TestClient
import numpy as np
from PIL import Image

from app.main import app
from app.methods.m01_svm_color_glcm import SVMColorGLCM
from app.methods.registry import METHODS


def test_feature_vector_has_fourteen_finite_values():
    image = np.random.default_rng(7).integers(0, 256, (32, 32, 3), dtype=np.uint8)
    features = SVMColorGLCM.extract_features(image)
    assert features.shape == (14,)
    assert np.isfinite(features).all()


def test_registry_discovers_article_one():
    assert "m01_svm_color_glcm" in METHODS
    assert isinstance(METHODS["m01_svm_color_glcm"], SVMColorGLCM)


def test_methods_endpoint_lists_metadata():
    response = TestClient(app).get("/api/methods")
    assert response.status_code == 200
    assert response.json()[0]["tahun"] == 2025


def test_pipeline_endpoint_returns_standardized_feature_values():
    sample_path = Path(__file__).resolve().parents[2] / "frontend" / "samples" / "healthy.jpg"
    with Image.open(sample_path) as image:
        response = TestClient(app).post(
            "/api/pipeline/m01_svm_color_glcm",
            files={"file": ("healthy.jpg", io_bytes_png(np.asarray(image.convert("RGB"))), "image/png")},
        )

    assert response.status_code == 200
    features = response.json()["features"]
    assert len(features) == 14
    assert all(np.isfinite(feature["standardized_value"]) for feature in features)


def test_dataset_gallery_contains_250_balanced_images():
    import json
    from collections import Counter

    gallery_root = Path(__file__).resolve().parents[2] / "frontend" / "dataset-gallery"
    manifest = json.loads((gallery_root / "manifest.json").read_text(encoding="utf-8"))
    assert manifest["total"] == 250
    assert Counter(item["label"] for item in manifest["items"]) == {
        "Bacterial Spot": 50,
        "Yellow Leaf Curl Virus": 50,
        "Early Blight": 50,
        "Late Blight": 50,
        "Healthy": 50,
    }
    assert all((gallery_root.parent / item["image"].lstrip("/").replace("/", "\\")).is_file() for item in manifest["items"])


def test_dataset_comparison_contains_three_feature_samples_per_class():
    import json
    from collections import Counter

    gallery_root = Path(__file__).resolve().parents[2] / "frontend" / "dataset-gallery"
    manifest = json.loads((gallery_root / "manifest.json").read_text(encoding="utf-8"))
    comparison = json.loads((gallery_root / "comparison.json").read_text(encoding="utf-8"))
    counts = Counter(item["label"] for item in comparison["items"])

    assert len(comparison["items"]) == 15
    assert counts == {label: 3 for label in manifest["classes"]}
    assert all(len(item["features"]) == 14 for item in comparison["items"])
    assert all(
        np.isfinite(feature["standardized_value"])
        for item in comparison["items"]
        for feature in item["features"]
    )


def test_predict_endpoint_handles_untrained_model():
    image = np.zeros((8, 8, 3), dtype=np.uint8)
    output = io_bytes_png(image)
    response = TestClient(app).post("/api/predict", files={"file": ("leaf.png", output, "image/png")})
    assert response.status_code == 200
    assert "error" in response.json()["results"][0]


def test_late_blight_sample_is_not_mislabeled_as_early_blight():
    sample_path = Path(__file__).resolve().parents[2] / "frontend" / "samples" / "late-blight.jpg"
    with Image.open(sample_path) as image:
        result = METHODS["m01_svm_color_glcm"].predict(np.asarray(image.convert("RGB")))

    assert result["label"] == "Late Blight"
    assert result["svm_label"] == "Early Blight"


def test_early_blight_sample_remains_early_blight():
    sample_path = Path(__file__).resolve().parents[2] / "frontend" / "samples" / "early-blight.jpg"
    with Image.open(sample_path) as image:
        result = METHODS["m01_svm_color_glcm"].predict(np.asarray(image.convert("RGB")))

    assert result["label"] == "Early Blight"
    assert result["uncertain"] is False


def test_healthy_sample_remains_healthy():
    sample_path = Path(__file__).resolve().parents[2] / "frontend" / "samples" / "healthy.jpg"
    with Image.open(sample_path) as image:
        result = METHODS["m01_svm_color_glcm"].predict(np.asarray(image.convert("RGB")))

    assert result["label"] == "Healthy"
    assert result["uncertain"] is False


def test_out_of_profile_image_is_marked_uncertain():
    image = np.full((32, 32, 3), 255, dtype=np.uint8)
    result = METHODS["m01_svm_color_glcm"].predict(image)

    assert result["label"] == "Tidak yakin"
    assert result["uncertain"] is True


def io_bytes_png(image):
    from io import BytesIO
    from PIL import Image
    output = BytesIO()
    Image.fromarray(image).save(output, format="PNG")
    return output.getvalue()
