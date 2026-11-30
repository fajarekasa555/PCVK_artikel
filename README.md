# LeafLab Compare

Aplikasi untuk membandingkan metode identifikasi penyakit daun dari artikel ilmiah. Backend memakai dataset Kaggle `emmarex/plantdisease`, diunduh melalui KaggleHub. Dataset dan model terlatih disimpan di cache/lokal, tidak disertakan di repo.

## Backend

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python scripts/train.py
uvicorn app.main:app --reload
```

`train.py` memakai subset seimbang 250 citra dari dataset Kaggle: Bacterial Spot, Yellow Leaf Curl Virus, Early Blight, Late Blight, dan Healthy (50 citra per kelas). Pemilihan sampel memakai seed 42 agar dapat diulang. Dataset diunduh ke cache KaggleHub, lalu model SVM + Color Moments + GLCM disimpan ke `backend/models/m01_svm_color_glcm.joblib`. Akses Kaggle perlu tersedia jika dataset belum ada di cache. Endpoint: `GET /api/methods`, `POST /api/predict`, dan `POST /api/pipeline/{method_id}`.

Buka `http://localhost:8000` untuk antarmuka LeafLab. Halaman menjelaskan sumber data, empat tahap proses, rumus fitur warna/GLCM, dan menyediakan unggah citra untuk melihat prediksi beserta jejak preprocessing.
