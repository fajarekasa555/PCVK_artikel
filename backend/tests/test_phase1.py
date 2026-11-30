from fastapi.testclient import TestClient
import numpy as np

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


def test_predict_endpoint_handles_untrained_model():
    image = np.zeros((8, 8, 3), dtype=np.uint8)
    output = io_bytes_png(image)
    response = TestClient(app).post("/api/predict", files={"file": ("leaf.png", output, "image/png")})
    assert response.status_code == 200
    assert "error" in response.json()["results"][0]


def io_bytes_png(image):
    from io import BytesIO
    from PIL import Image
    output = BytesIO()
    Image.fromarray(image).save(output, format="PNG")
    return output.getvalue()
