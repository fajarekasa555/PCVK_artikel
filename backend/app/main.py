import io
from pathlib import Path

import numpy as np
from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, UnidentifiedImageError
from fastapi.staticfiles import StaticFiles

from .methods.registry import METHODS

MAX_IMAGE_BYTES = 10 * 1024 * 1024
FRONTEND_DIR = Path(__file__).resolve().parents[2] / "frontend"
MODEL_PATH = Path(__file__).resolve().parents[1] / "models" / "m01_svm_color_glcm.joblib"
app = FastAPI(title="LeafLab Compare API", version="0.1.0")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173"], allow_origin_regex=r"https://.*\.vercel\.app", allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

if MODEL_PATH.is_file():
    METHODS["m01_svm_color_glcm"].load(MODEL_PATH)


def decode_image(content: bytes):
    if len(content) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Ukuran gambar melebihi batas 10 MB.")
    try:
        image = Image.open(io.BytesIO(content)).convert("RGB")
        return np.asarray(image)
    except (UnidentifiedImageError, OSError):
        raise HTTPException(status_code=400, detail="File tidak dapat dibaca sebagai gambar.")


@app.get("/api/methods")
def list_methods():
    return [{"id": method.meta["id"], **method.meta, "ready": method.model is not None} for method in METHODS.values()]


@app.post("/api/predict")
async def predict(file: UploadFile = File(...), methods: str | None = Query(default=None)):
    content = await file.read(MAX_IMAGE_BYTES + 1)
    image = decode_image(content)
    requested = [item.strip() for item in methods.split(",") if item.strip()] if methods else list(METHODS)
    unknown = sorted(set(requested) - METHODS.keys())
    if unknown:
        raise HTTPException(status_code=404, detail=f"Metode tidak ditemukan: {', '.join(unknown)}")
    results = []
    for method_id in requested:
        method = METHODS[method_id]
        try:
            results.append({"method_id": method_id, "nama": method.meta["nama"], **method.predict(image)})
        except RuntimeError as error:
            results.append({"method_id": method_id, "nama": method.meta["nama"], "error": str(error)})
    labels = [result["label"] for result in results if "label" in result]
    return {"results": results, "agreement": "sepakat" if len(labels) > 1 and len(set(labels)) == 1 else ("tidak sepakat" if len(set(labels)) > 1 else "belum dapat dibandingkan")}


@app.post("/api/pipeline/{method_id}")
async def pipeline(method_id: str, file: UploadFile = File(...)):
    if method_id not in METHODS:
        raise HTTPException(status_code=404, detail="Metode tidak ditemukan.")
    image = decode_image(await file.read(MAX_IMAGE_BYTES + 1))
    method = METHODS[method_id]
    result = {"method_id": method_id, "steps": method.pipeline_steps(image)}
    if hasattr(method, "feature_details"):
        result["features"] = method.feature_details(image)
    return result


app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")
