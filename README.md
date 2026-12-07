# LeafLab Compare

Aplikasi untuk membandingkan metode identifikasi penyakit daun dari artikel ilmiah. Backend memakai dataset Kaggle `emmarex/plantdisease`, diunduh melalui KaggleHub. Dataset dan model terlatih disimpan di cache/lokal, tidak disertakan di repo.

## Panduan Presentasi

### Tujuan aplikasi

LeafLab memperagakan klasifikasi citra daun tomat menggunakan Support Vector Machine (SVM) dengan gabungan fitur warna dan tekstur. Aplikasi memprediksi satu dari lima kelas: Bacterial Spot, Early Blight, Healthy, Late Blight, dan Yellow Leaf Curl Virus. Sistem mengklasifikasikan seluruh gambar; sistem tidak memotong daun atau menandai lokasi bercak.

Metode direkonstruksi dari artikel Ibrahim et al., *Support Vector Machine (SVM) for Tomato Leaf Disease Detection*, AGRIVITA 47(2), 2025 ([DOI](https://doi.org/10.17503/agrivita.v47i2.3746)).

### Alur pemrosesan dan ekstraksi fitur

```text
Foto RGB
  -> sesuaikan kontras per kanal RGB
  -> hitung 3 Color Moments pada tiap kanal (9 fitur warna)
  -> ubah citra menjadi grayscale 8-bit
  -> hitung GLCM pada jarak 1 piksel dari 4 arah (5 fitur tekstur)
  -> gabungkan menjadi vektor 14 fitur
  -> standarisasi fitur
  -> klasifikasi SVM RBF
  -> tampilkan kelas, skor, penjelasan fitur, dan jejak pemrosesan
```

**Color Moments** merangkum distribusi intensitas pada setiap kanal warna:

- **Mean**: rata-rata intensitas kanal.
- **Standar deviasi**: seberapa besar variasi intensitas.
- **Skewness**: kemencengan distribusi intensitas.

Tiga ukuran tersebut dihitung pada kanal R, G, dan B, sehingga menghasilkan `3 kanal x 3 ukuran = 9 fitur warna`.

**GLCM (Gray-Level Co-occurrence Matrix)** menghitung frekuensi pasangan tingkat keabuan piksel bertetangga. Matriks dihitung pada jarak 1 piksel dan arah 0, 45, 90, serta 135 derajat. Lima ukuran tekstur dirata-ratakan dari keempat arah:

- **Contrast**: besar perbedaan intensitas piksel bertetangga.
- **Correlation**: keterkaitan pola intensitas pada pasangan piksel.
- **Energy**: konsentrasi atau keteraturan pasangan intensitas.
- **Homogeneity**: kecenderungan pasangan piksel memiliki intensitas serupa.
- **Entropy**: keragaman atau ketidakteraturan pola tekstur.

Gabungan 9 fitur warna dan 5 fitur tekstur menjadi **14 angka per gambar**. Fitur warna merangkum tampilan warna secara statistik, sedangkan GLCM merangkum pola tekstur. Keduanya tidak secara langsung mengenali atau menunjukkan lokasi gejala tertentu.

### Klasifikasi dan keluaran

Ke-14 fitur distandarisasi menggunakan `StandardScaler`, lalu diberikan ke SVM dengan kernel RBF. Model memakai strategi one-vs-rest untuk membedakan lima kelas. Parameter SVM dipilih dengan cross-validation pada data latih. Aplikasi menampilkan kelas prediksi, skor SVM, nilai fitur, ringkasan pembanding fitur, serta gambar asli, hasil penyesuaian kontras, dan grayscale. Jika label Early Blight dikoreksi menjadi Late Blight berdasarkan profil fitur, skor yang ditampilkan adalah skor prediksi awal SVM; ringkasan juga menyebutkan skor SVM untuk Late Blight. Skor tidak dinaikkan agar sesuai label koreksi.

Implementasi juga memiliki aturan tambahan untuk pasangan Early Blight/Late Blight: jika SVM memprediksi Early Blight tetapi profil fitur Late Blight lebih cocok dengan selisih yang ditentukan, label dapat dikoreksi menjadi Late Blight. Skor yang ditampilkan adalah skor probabilitas keluaran model, bukan jaminan diagnosis.

Jika kurang dari 3 dari 14 fitur berada dalam rentang tengah (Q1-Q3) kelas kandidat, aplikasi menandai hasil sebagai **Tidak yakin** dan tetap memperlihatkan skor SVM mentah. Ini mencegah gambar yang sangat berbeda dari profil data latih dipastikan sebagai salah satu penyakit; aturan ini adalah pengaman berbasis profil fitur, bukan kelas keenam yang dilatih.

### Dataset dan hasil

| Eksperimen | Jumlah data | Hasil yang dilaporkan |
| --- | ---: | --- |
| Artikel Ibrahim et al. | 250 gambar, 50 per kelas | Akurasi rata-rata 96%; sensitivity 90%; specificity 97,5% |
| Reproduksi aplikasi | 2.500 gambar, 500 per kelas | Holdout stratified 80:20; akurasi 86,2% (431 dari 500 gambar uji); macro-F1 86,2% |

Data aplikasi diambil dari Kaggle `emmarex/plantdisease` dengan seed 42. Pembagian evaluasi menggunakan 2.000 gambar latih dan 500 gambar uji. Pada evaluasi tersebut, jumlah prediksi benar per kelas adalah Bacterial Spot 87/100, Early Blight 84/100, Healthy 98/100, Late Blight 72/100, dan Yellow Leaf Curl Virus 90/100. Late Blight paling sering tertukar dengan Early Blight (20 gambar uji).

Angka 96% dari artikel dan 86,2% dari aplikasi berasal dari eksperimen, jumlah data, dan protokol yang berbeda. Protokol evaluasi artikel tidak dijelaskan rinci, sehingga kedua angka tersebut **bukan perbandingan langsung**. Kesalahan klasifikasi dapat dipengaruhi kemiripan pola antar-kelas dan variasi latar, pencahayaan, sudut, atau kualitas foto.

### Urutan demo yang disarankan

1. Jelaskan tujuan: mengklasifikasikan citra ke salah satu dari lima kelas.
2. Tunjukkan tiga tahap citra: asli, penyesuaian kontras, dan grayscale.
3. Jelaskan pembentukan 14 fitur: 9 Color Moments dan 5 GLCM.
4. Jalankan analisis contoh Healthy atau Late Blight; tunjukkan label, skor, fitur, dan jejak pemrosesan.
5. Tutup dengan akurasi reproduksi 86,2%, perbedaannya dari hasil artikel, dan batasan bahwa hasil model bukan diagnosis pasti.

**Naskah singkat:** “Foto daun disiapkan dan diringkas menjadi 14 fitur warna dan tekstur. Fitur tersebut distandarisasi, lalu diklasifikasikan oleh SVM RBF ke salah satu dari lima kelas. Pada evaluasi holdout aplikasi, model memperoleh akurasi 86,2%. Prediksi ini merupakan hasil klasifikasi citra, bukan diagnosis pasti, dan hasil artikel 96% berasal dari eksperimen yang berbeda.”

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

Buka `http://localhost:8000` untuk antarmuka LeafLab. Tombol **Riset** membuka penjelasan metode dari artikel, urutan transformasi citra, cara menghitung Color Moments dan GLCM, contoh hitung, serta perbedaan evaluasi artikel dan reproduksi. Bagian lab menyediakan galeri 250 thumbnail seimbang (50 per kelas) dengan filter dan paginasi; klik gambar galeri untuk memakainya sebagai citra analisis, atau unggah foto sendiri. Panel eksperimen memakai tab per kelas; tiap tab membandingkan tiga citra pada satu grafik garis Chart.js: sumbu X menunjukkan 14 fitur, sumbu Y menunjukkan nilai fitur terstandarisasi (z-score), dan satu garis interaktif mewakili tiap citra. Tooltip menampilkan nilai z-score dan legenda dapat digunakan untuk menyembunyikan atau menampilkan garis. Hasil analisis unggahan tetap menampilkan prediksi, transformasi gambar (asli, kontras, grayscale), serta 14 grafik nilai fitur.
