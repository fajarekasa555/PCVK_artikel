const input = document.querySelector('#fileInput');
const dropzone = document.querySelector('#dropzone');
const preview = document.querySelector('#previewImage');
const empty = document.querySelector('#uploadEmpty');
const analyze = document.querySelector('#analyzeButton');
const resetButton = document.querySelector('#resetButton');
const selected = document.querySelector('#selectedFile');
const state = document.querySelector('#resultState');
const status = document.querySelector('#modelStatus');
const setupNotice = document.querySelector('#setupNotice');
const featureGrid = document.querySelector('#featureGrid');
const featurePlot = document.createElement('div');
featurePlot.id = 'featurePlot';
featurePlot.className = 'feature-plot';
featureGrid.before(featurePlot);
const datasetGalleryPanel = document.createElement('section');
datasetGalleryPanel.className = 'dataset-gallery';
datasetGalleryPanel.innerHTML = `
  <div class="dataset-gallery-head">
    <div><span class="dataset-gallery-kicker">DATASET / 5 KELAS</span><h3>Pilih citra untuk dianalisis</h3><p>Klik gambar dari dataset, atau unggah foto sendiri di bawah.</p></div>
    <label class="dataset-gallery-filter">Filter kelas<select id="datasetGalleryFilter"><option value="">Semua kelas</option></select></label>
  </div>
  <div id="datasetGalleryGrid" class="dataset-gallery-grid" aria-live="polite"></div>
  <div class="dataset-gallery-pager">
    <button id="datasetGalleryPrevious" type="button">Sebelumnya</button>
    <span id="datasetGalleryCount" class="dataset-gallery-count">Memuat dataset...</span>
    <button id="datasetGalleryNext" type="button">Berikutnya</button>
  </div>`;
const datasetComparisonPanel = document.createElement('section');
datasetComparisonPanel.className = 'dataset-comparison';
datasetComparisonPanel.innerHTML = `
  <div class="dataset-comparison-head">
    <div><span class="dataset-gallery-kicker">EKSPERIMEN DATASET · CHART.JS</span><h3>Perubahan fitur: 3 citra per kelas</h3><p>Bandingkan 15 citra pada satu garis kontinu; warna titik membedakan kelas.</p></div>
    <div id="datasetComparisonLegend" class="dataset-comparison-legend" aria-label="Legenda kelas"></div>
  </div>
  <div id="datasetComparisonSamples" class="dataset-comparison-samples" aria-label="15 citra percobaan"></div>
  <div id="datasetComparisonPlots" class="dataset-comparison-plots" aria-live="polite"></div>`;
document.querySelector('.lab-grid').before(datasetGalleryPanel);
datasetGalleryPanel.after(datasetComparisonPanel);
const datasetGalleryGrid = document.querySelector('#datasetGalleryGrid');
const datasetGalleryFilter = document.querySelector('#datasetGalleryFilter');
const datasetGalleryCount = document.querySelector('#datasetGalleryCount');
const datasetGalleryPrevious = document.querySelector('#datasetGalleryPrevious');
const datasetGalleryNext = document.querySelector('#datasetGalleryNext');
const datasetComparisonLegend = document.querySelector('#datasetComparisonLegend');
const datasetComparisonSamples = document.querySelector('#datasetComparisonSamples');
const datasetComparisonPlots = document.querySelector('#datasetComparisonPlots');
const datasetGalleryPageSize = 20;
let datasetGalleryItems = [];
let datasetGalleryPage = 0;
let file = null;
let modelReady = false;
let previewUrl = null;
const API_BASE = 'https://leaflab.fastapicloud.dev';
const comparisonColors = {
  'Bacterial Spot': '#54845c',
  'Yellow Leaf Curl Virus': '#c39125',
  'Early Blight': '#c46b48',
  'Late Blight': '#7959a5',
  Healthy: '#4f9a9b',
};
const comparisonClassCodes = {
  'Bacterial Spot': 'BS',
  'Yellow Leaf Curl Virus': 'YLCV',
  'Early Blight': 'EB',
  'Late Blight': 'LB',
  Healthy: 'H',
};

const heroSlides = [...document.querySelectorAll('.hero-slide')];
let activeHeroSlide = 0;
let heroTimer = null;

function showHeroSlide(index) {
  activeHeroSlide = (index + heroSlides.length) % heroSlides.length;
  heroSlides.forEach((slide, i) => slide.classList.toggle('active', i === activeHeroSlide));
}

function startHeroRotation() {
  if (heroTimer) window.clearInterval(heroTimer);
  heroTimer = null;
  if (!document.hidden && heroSlides.length > 1) {
    heroTimer = window.setInterval(() => showHeroSlide(activeHeroSlide + 1), 5000);
  }
}

function updateDatasetGallery() {
  const selectedClass = datasetGalleryFilter.value;
  const filtered = selectedClass
    ? datasetGalleryItems.filter((item) => item.label === selectedClass)
    : datasetGalleryItems;
  const pageCount = Math.max(1, Math.ceil(filtered.length / datasetGalleryPageSize));
  datasetGalleryPage = Math.min(datasetGalleryPage, pageCount - 1);
  const start = datasetGalleryPage * datasetGalleryPageSize;
  const visible = filtered.slice(start, start + datasetGalleryPageSize);
  datasetGalleryGrid.replaceChildren(...visible.map((item) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'dataset-gallery-card dataset-image-choice';
    card.dataset.image = item.image;
    card.dataset.label = item.label;
    card.dataset.id = item.id;
    card.setAttribute('aria-label', `Pilih ${item.id}, kelas ${item.label}`);
    const image = document.createElement('img');
    image.src = item.image;
    image.alt = '';
    image.loading = 'lazy';
    const caption = document.createElement('span');
    caption.className = 'dataset-gallery-caption';
    const label = document.createElement('b');
    label.textContent = item.label;
    const id = document.createElement('small');
    id.textContent = item.id;
    caption.append(label, id);
    card.append(image, caption);
    return card;
  }));
  datasetGalleryCount.textContent = filtered.length
    ? `Menampilkan ${start + 1}-${start + visible.length} dari ${filtered.length} citra`
    : 'Tidak ada citra untuk kelas ini';
  datasetGalleryPrevious.disabled = datasetGalleryPage === 0;
  datasetGalleryNext.disabled = datasetGalleryPage >= pageCount - 1;
}

async function loadDatasetGallery() {
  const response = await fetch('/dataset-gallery/manifest.json');
  if (!response.ok) throw new Error(`Dataset galeri gagal dimuat (${response.status}).`);
  const manifest = await response.json();
  if (!Array.isArray(manifest.classes) || !Array.isArray(manifest.items)) {
    throw new Error('Format manifest galeri tidak valid.');
  }
  datasetGalleryItems = manifest.items;
  for (const label of manifest.classes) {
    const option = document.createElement('option');
    option.value = label;
    option.textContent = label;
    datasetGalleryFilter.append(option);
  }
  updateDatasetGallery();
}

function createComparisonChart(featureName, items) {
  const values = items.map((item) => {
    const feature = item.features.find((entry) => entry.name === featureName);
    if (!feature || !Number.isFinite(feature.standardized_value)) {
      throw new Error(`Nilai standar fitur ${featureName} tidak tersedia.`);
    }
    return feature.standardized_value;
  });
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const padding = Math.max((max - min) * 0.12, 0.25);
  const card = document.createElement('article');
  card.className = 'dataset-comparison-chart';
  const title = document.createElement('h4');
  title.textContent = featureName;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', `${featureName}, perbandingan z-score 15 citra`);
  card.append(title, canvas);
  new Chart(canvas, {
    type: 'line',
    data: {
      labels: items.map((item) => `${comparisonClassCodes[item.label]}-${item.trial}`),
      datasets: [{
        data: values,
        borderColor: '#536250',
        backgroundColor: '#536250',
        borderWidth: 1.5,
        tension: 0.25,
        pointRadius: 2,
        pointHoverRadius: 4,
        pointBackgroundColor: items.map((item) => comparisonColors[item.label]),
        pointBorderColor: items.map((item) => comparisonColors[item.label]),
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            title: (context) => {
              const item = items[context[0].dataIndex];
              return `${item.label} · percobaan ${item.trial}`;
            },
            label: (context) => `z-score: ${context.parsed.y.toFixed(2)}`,
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { autoSkip: true, maxTicksLimit: 5, maxRotation: 0, font: { size: 7 } },
        },
        y: {
          min: min - padding,
          max: max + padding,
          grid: { color: '#e4e9e1' },
          ticks: { maxTicksLimit: 3, font: { size: 7 } },
        },
      },
    },
  });
  return card;
}

async function loadDatasetComparison() {
  if (typeof Chart === 'undefined') throw new Error('Plugin grafik Chart.js tidak berhasil dimuat.');
  const response = await fetch('/dataset-gallery/comparison.json');
  if (!response.ok) throw new Error(`Data grafik percobaan gagal dimuat (${response.status}).`);
  const comparison = await response.json();
  if (!Array.isArray(comparison.classes) || !Array.isArray(comparison.items) || comparison.items.length !== 15) {
    throw new Error('Data grafik percobaan tidak valid.');
  }
  datasetComparisonLegend.replaceChildren(...comparison.classes.map((label) => {
    const item = document.createElement('span');
    item.className = 'dataset-comparison-legend-item';
    item.style.setProperty('--class-color', comparisonColors[label]);
    item.textContent = label;
    return item;
  }));
  datasetComparisonSamples.replaceChildren(...comparison.items.map((item) => {
    const sample = document.createElement('button');
    sample.type = 'button';
    sample.className = 'dataset-comparison-sample dataset-image-choice';
    sample.dataset.image = item.image;
    sample.dataset.label = item.label;
    sample.dataset.id = item.id;
    sample.title = `${item.label} — percobaan ${item.trial} (${item.id})`;
    sample.setAttribute('aria-label', sample.title);
    const image = document.createElement('img');
    image.src = item.image;
    image.alt = '';
    image.loading = 'lazy';
    const caption = document.createElement('span');
    caption.textContent = `${comparisonClassCodes[item.label]}-${item.trial}`;
    sample.append(image, caption);
    return sample;
  }));
  const featureNames = comparison.items[0].features.map((feature) => feature.name);
  datasetComparisonPlots.replaceChildren(...featureNames.map((name) => createComparisonChart(name, comparison.items)));
}

document.addEventListener('visibilitychange', startHeroRotation);
showHeroSlide(0);
startHeroRotation();
loadDatasetGallery().catch((error) => {
  datasetGalleryGrid.textContent = error.message;
  datasetGalleryCount.textContent = 'Galeri tidak tersedia';
});
loadDatasetComparison().catch((error) => {
  datasetComparisonPlots.textContent = error.message;
  datasetComparisonPlots.setAttribute('role', 'status');
});

const revealTargets = document.querySelectorAll('.step-card, .formula-card, .research-stats > div, .process-card');
if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });
  revealTargets.forEach((element, index) => {
    element.classList.add('reveal-item');
    element.style.transitionDelay = `${(index % 5) * 55}ms`;
    revealObserver.observe(element);
  });
} else {
  revealTargets.forEach((element) => element.classList.add('is-visible'));
}

async function checkModel() {
  try {
    const response = await fetch(`${API_BASE}/api/methods`);
    if (!response.ok) throw new Error('API tidak tersedia');
    const methods = await response.json();
    const ready = methods.some((method) => method.id === 'm01_svm_color_glcm' && method.ready);
    modelReady = ready;
    status.className = `model-status ${ready ? 'ready' : 'error'}`;
    status.querySelector('span').textContent = ready ? 'Model siap digunakan' : 'Model belum dilatih';
    setupNotice.hidden = ready;
    analyze.disabled = !ready || !file;
  } catch {
    modelReady = false;
    status.className = 'model-status error';
    status.querySelector('span').textContent = 'API belum terhubung';
    setupNotice.hidden = false;
    setupNotice.querySelector('div').innerHTML = 'Jalankan backend dengan <code>uvicorn app.main:app --reload</code> dari folder <code>backend</code>.';
  }
}

function selectFile(candidate) {
  if (!candidate) return;
  if (!candidate.type.startsWith('image/')) {
    showError('File harus berupa citra (JPG atau PNG).');
    return;
  }
  if (candidate.size > 10 * 1024 * 1024) {
    showError('Ukuran gambar melebihi batas 10 MB.');
    return;
  }
  file = candidate;
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = URL.createObjectURL(file);
  preview.src = previewUrl;
  preview.hidden = false;
  empty.hidden = true;
  selected.textContent = file.name;
  analyze.disabled = !modelReady;
  resetButton.disabled = false;
  document.querySelectorAll('.dataset-image-choice.selected').forEach((card) => card.classList.remove('selected'));
  clearResult();
}

function resetExperiment() {
  file = null;
  input.value = '';
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = null;
  preview.removeAttribute('src');
  preview.hidden = true;
  empty.hidden = false;
  selected.textContent = 'Belum ada gambar dipilih';
  analyze.disabled = !modelReady;
  resetButton.disabled = true;
  document.querySelectorAll('.dataset-image-choice.selected').forEach((card) => card.classList.remove('selected'));
  clearResult();
  state.textContent = 'MENUNGGU CITRA';
}

function clearResult() {
  document.querySelector('#resultContent').hidden = true;
  document.querySelector('#resultError').hidden = true;
  document.querySelector('#resultEmpty').hidden = false;
  state.textContent = 'MENUNGGU ANALISIS';
  state.className = 'result-state';
}

function showError(message) {
  const error = document.querySelector('#resultError');
  document.querySelector('#resultEmpty').hidden = true;
  document.querySelector('#resultContent').hidden = true;
  error.textContent = message;
  error.hidden = false;
  state.textContent = 'GAGAL';
  state.className = 'result-state';
}

function renderFeaturePlot(features) {
  if (!features.length || features.some((feature) => !Number.isFinite(feature.standardized_value))) {
    featurePlot.textContent = 'Plot membutuhkan nilai terstandarisasi dari backend. Perbarui backend lalu coba lagi.';
    featurePlot.setAttribute('role', 'status');
    featureGrid.hidden = false;
    return;
  }

  const maxZ = 4;
  const center = 120;
  const halfWidth = 104;
  const ticks = [-4, -2, 0, 2, 4];
  featurePlot.innerHTML = features.map((feature, index) => {
    const z = Number(feature.standardized_value);
    const clampedZ = Math.max(-maxZ, Math.min(maxZ, z));
    const position = center + (clampedZ / maxZ) * halfWidth;
    const color = feature.name.startsWith('GLCM') ? '#b77b50' : '#648650';
    const axis = ticks.map((tick) => {
      const x = center + (tick / maxZ) * halfWidth;
      return `<line x1="${x}" y1="23" x2="${x}" y2="33" stroke="${tick === 0 ? '#99a58f' : '#dfe5da'}"/><text x="${x}" y="48" text-anchor="middle" fill="#82907d" font-size="8">${tick > 0 ? '+' : ''}${tick}</text>`;
    }).join('');
    return `<article class="feature-chart-card${feature.name.startsWith('GLCM') ? ' texture' : ''}"><div class="feature-chart-heading"><b>${feature.name}</b><span>${Number(feature.value).toFixed(4)}</span></div><svg role="img" aria-label="${feature.name}, z-score ${z.toFixed(2)}" viewBox="0 0 240 54"><line x1="${center - halfWidth}" y1="28" x2="${center + halfWidth}" y2="28" stroke="#e5e9e0" stroke-width="2"/>${axis}<line x1="${center}" y1="28" x2="${position}" y2="28" stroke="${color}" stroke-width="4" stroke-linecap="round"/><circle cx="${position}" cy="28" r="5" fill="${color}"><title>${feature.name}: z-score ${z.toFixed(2)}</title></circle></svg><small>Z-score: ${z > 0 ? '+' : ''}${z.toFixed(2)} · 0 = rata-rata data latih</small></article>`;
  }).join('');
  featureGrid.hidden = true;
  document.querySelector('.feature-results .pipeline-title span:first-child').textContent = 'PLOT 14 FITUR';
  document.querySelector('.feature-results .pipeline-title span:last-child').textContent = '1 grafik per fitur';
}

input.addEventListener('change', () => selectFile(input.files[0]));
resetButton.addEventListener('click', resetExperiment);
document.querySelector('#browseButton').addEventListener('click', () => input.click());
async function selectDatasetImage(card) {
  try {
    const response = await fetch(card.dataset.image);
    if (!response.ok) throw new Error('Citra dataset tidak dapat dimuat.');
    const blob = await response.blob();
    const filename = card.dataset.image.split('/').pop();
    selectFile(new File([blob], filename, { type: blob.type || 'image/jpeg' }));
    document.querySelectorAll('.dataset-image-choice').forEach((item) => {
      item.classList.toggle('selected', item.dataset.id === card.dataset.id);
    });
  } catch (error) {
    showError(error.message);
  }
}
datasetGalleryGrid.addEventListener('click', async (event) => {
  const card = event.target.closest('.dataset-gallery-card');
  if (!card) return;
  await selectDatasetImage(card);
});
datasetComparisonSamples.addEventListener('click', async (event) => {
  const card = event.target.closest('.dataset-comparison-sample');
  if (!card) return;
  await selectDatasetImage(card);
});
datasetGalleryFilter.addEventListener('change', () => {
  datasetGalleryPage = 0;
  updateDatasetGallery();
});
datasetGalleryPrevious.addEventListener('click', () => {
  datasetGalleryPage -= 1;
  updateDatasetGallery();
});
datasetGalleryNext.addEventListener('click', () => {
  datasetGalleryPage += 1;
  updateDatasetGallery();
});
dropzone.addEventListener('click', (event) => {
  if (event.target.closest('button')) return;
  input.click();
});
for (const eventName of ['dragenter', 'dragover']) dropzone.addEventListener(eventName, (event) => {
  event.preventDefault(); dropzone.classList.add('dragging');
});
for (const eventName of ['dragleave', 'drop']) dropzone.addEventListener(eventName, (event) => {
  event.preventDefault(); dropzone.classList.remove('dragging');
});
dropzone.addEventListener('drop', (event) => selectFile(event.dataTransfer.files[0]));

analyze.addEventListener('click', async () => {
  if (!file) return;
  analyze.disabled = true;
  resetButton.disabled = true;
  analyze.innerHTML = 'Memproses… <span>◌</span>';
  state.textContent = 'MENGHITUNG FITUR';
  state.className = 'result-state';
  document.querySelector('#resultEmpty').hidden = true;
  document.querySelector('#resultError').hidden = true;
  try {
    const form = new FormData();
    form.append('file', file);
    const [predictionResponse, pipelineResponse] = await Promise.all([
      fetch(`${API_BASE}/api/predict?methods=m01_svm_color_glcm`, { method: 'POST', body: form }),
      fetch(`${API_BASE}/api/pipeline/m01_svm_color_glcm`, { method: 'POST', body: form }),
    ]);
    const predictionData = await predictionResponse.json();
    const pipelineData = await pipelineResponse.json();
    if (!predictionResponse.ok) throw new Error(predictionData.detail || 'Prediksi gagal diproses.');
    if (!pipelineResponse.ok) throw new Error(pipelineData.detail || 'Tahap pemrosesan gagal ditampilkan.');
    const result = predictionData.results?.[0];
    if (!result || result.error) throw new Error(result?.error || 'Model tidak menghasilkan prediksi.');
    const svmLabel = result.svm_label || result.label;
    const labelWasCorrected = !result.uncertain && svmLabel !== result.label;
    const confidence = result.scores?.[svmLabel] ?? Math.max(...Object.values(result.scores || {}));
    document.querySelector('#predictedLabel').textContent = result.label.replaceAll('_', ' ');
    document.querySelector('.confidence-line span').textContent = result.uncertain
      ? `Skor SVM tertinggi (${svmLabel})`
      : labelWasCorrected
        ? `Skor SVM sebelum koreksi (${svmLabel})`
        : 'Skor SVM pada kelas terpilih';
    document.querySelector('#confidenceValue').textContent = `${(confidence * 100).toFixed(1)}%`;
    document.querySelector('#confidenceBar').style.width = `${Math.max(0, Math.min(100, confidence * 100))}%`;
    const explanation = result.explanation || {};
    document.querySelector('#reasonSummary').textContent = explanation.summary || 'Prediksi dihasilkan dari gabungan 14 fitur warna dan tekstur.';
    document.querySelector('#reasonFeatures').innerHTML = (explanation.features || []).map((feature) => `<div class="reason-feature"><span>${feature.name}</span><b>${feature.value.toFixed(3)}</b><small>Rentang kelas: ${feature.q1.toFixed(3)} - ${feature.q3.toFixed(3)} · ${feature.within_range ? 'sesuai' : 'di luar'}</small></div>`).join('');
    document.querySelector('#latencyValue').textContent = `${result.latency_ms.toFixed(1)} ms`;
    const steps = pipelineData.steps || [];
    document.querySelector('#pipelineCount').textContent = `${steps.length} tahap`;
    document.querySelector('#pipelineSteps').innerHTML = steps.map((step) => `<div class="pipeline-step"><img src="${step.image_base64}" alt="${step.name}"><span>${step.name}</span></div>`).join('');
    const extractedFeatures = pipelineData.features || [];
    renderFeaturePlot(extractedFeatures);
    featureGrid.innerHTML = extractedFeatures.map((feature) =>
      `<div class="feature-value"><span>${feature.name}</span><b>${feature.value.toFixed(4)}</b></div>`
    ).join('');
    document.querySelector('#resultContent').hidden = false;
    state.textContent = 'SELESAI';
    state.className = 'result-state success';
  } catch (error) {
    showError(error.message || 'Tidak dapat terhubung ke backend.');
  } finally {
    analyze.innerHTML = 'Jalankan analisis <span>↗</span>';
    analyze.disabled = !file || !modelReady;
    resetButton.disabled = !file;
  }
});

checkModel();
