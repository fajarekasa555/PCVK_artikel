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
let file = null;
let modelReady = false;
let previewUrl = null;
const API_BASE = 'https://leaflab.fastapicloud.dev';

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

document.addEventListener('visibilitychange', startHeroRotation);
showHeroSlide(0);
startHeroRotation();

const revealTargets = document.querySelectorAll('.step-card, .sample-card, .formula-card, .research-stats > div, .process-card');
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
  document.querySelectorAll('.sample-card').forEach((card) => card.classList.remove('selected'));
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

input.addEventListener('change', () => selectFile(input.files[0]));
resetButton.addEventListener('click', resetExperiment);
document.querySelector('#browseButton').addEventListener('click', () => input.click());
document.querySelectorAll('.sample-card').forEach((card) => {
  card.addEventListener('click', async () => {
    try {
      const response = await fetch(card.dataset.sample);
      if (!response.ok) throw new Error('Contoh gambar tidak dapat dimuat.');
      const blob = await response.blob();
      const filename = card.dataset.sample.split('/').pop();
      selectFile(new File([blob], filename, { type: blob.type || 'image/jpeg' }));
      document.querySelectorAll('.sample-card').forEach((item) => item.classList.toggle('selected', item === card));
    } catch (error) {
      showError(error.message);
    }
  });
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
    document.querySelector('#featureGrid').innerHTML = (pipelineData.features || []).map((feature) => {
      const glcm = feature.name.startsWith('GLCM');
      return `<div class="feature-value${glcm ? ' glcm' : ''}"><span>${feature.name}</span><b>${feature.value.toFixed(4)}</b></div>`;
    }).join('');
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
