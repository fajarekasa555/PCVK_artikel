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

`train.py` memakai subset seimbang 2.500 citra dari dataset Kaggle: Bacterial Spot, Yellow Leaf Curl Virus, Early Blight, Late Blight, dan Healthy (500 citra per kelas secara default). Pemilihan sampel memakai seed 42 agar dapat diulang; jumlahnya dapat diubah dengan `--samples-per-class`. Dataset diunduh ke cache KaggleHub, lalu model SVM + Color Moments + GLCM disimpan ke `backend/models/m01_svm_color_glcm.joblib`. Akses Kaggle perlu tersedia jika dataset belum ada di cache. Endpoint: `GET /api/methods`, `POST /api/predict`, dan `POST /api/pipeline/{method_id}`.

Pelatihan mengevaluasi holdout stratified 80/20 (2.000 data latih, 500 data uji) sebelum melatih model final dengan semua 2.500 citra. Evaluasi saat ini memperoleh akurasi 86,2% (431/500); jalankan ulang skrip untuk mereproduksi laporan metrik dan confusion matrix. Pemilihan parameter dilakukan dengan cross-validation pada data latih; data uji terpisah hanya dipakai untuk evaluasi akhir.

Buka `http://localhost:8000` untuk antarmuka LeafLab. Tombol **Riset** membuka penjelasan metode dari artikel, urutan transformasi citra, cara menghitung Color Moments dan GLCM, contoh hitung, serta perbedaan evaluasi artikel dan reproduksi. Bagian lab menyediakan lima contoh citra yang bisa langsung dianalisis atau menerima unggahan sendiri. Hasil menampilkan prediksi, transformasi gambar (asli, kontras, grayscale), serta 14 nilai fitur yang diekstrak.
