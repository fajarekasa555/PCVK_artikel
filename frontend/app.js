const input = document.querySelector('#fileInput');
const dropzone = document.querySelector('#dropzone');
const preview = document.querySelector('#previewImage');
const empty = document.querySelector('#uploadEmpty');
const analyze = document.querySelector('#analyzeButton');
const selected = document.querySelector('#selectedFile');
const state = document.querySelector('#resultState');
const status = document.querySelector('#modelStatus');
const setupNotice = document.querySelector('#setupNotice');
let file = null;

async function checkModel() {
  try {
    const response = await fetch('/api/methods');
    if (!response.ok) throw new Error('API tidak tersedia');
    const methods = await response.json();
    const ready = methods.some((method) => method.id === 'm01_svm_color_glcm' && method.ready);
    status.className = `model-status ${ready ? 'ready' : 'error'}`;
    status.querySelector('span').textContent = ready ? 'Model siap digunakan' : 'Model belum dilatih';
    setupNotice.hidden = ready;
    analyze.disabled = !ready || !file;
  } catch {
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
  preview.src = URL.createObjectURL(file);
  preview.hidden = false;
  empty.hidden = true;
  selected.textContent = file.name;
  analyze.disabled = status.classList.contains('error');
  clearResult();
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
document.querySelector('#browseButton').addEventListener('click', () => input.click());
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
  analyze.innerHTML = 'Memproses… <span>◌</span>';
  state.textContent = 'MENGHITUNG FITUR';
  state.className = 'result-state';
  document.querySelector('#resultEmpty').hidden = true;
  document.querySelector('#resultError').hidden = true;
  try {
    const form = new FormData();
    form.append('file', file);
    const [predictionResponse, pipelineResponse] = await Promise.all([
      fetch('/api/predict?methods=m01_svm_color_glcm', { method: 'POST', body: form }),
      fetch('/api/pipeline/m01_svm_color_glcm', { method: 'POST', body: form }),
    ]);
    const predictionData = await predictionResponse.json();
    const pipelineData = await pipelineResponse.json();
    if (!predictionResponse.ok) throw new Error(predictionData.detail || 'Prediksi gagal diproses.');
    const result = predictionData.results?.[0];
    if (!result || result.error) throw new Error(result?.error || 'Model tidak menghasilkan prediksi.');
    const confidence = Math.max(...Object.values(result.scores || {}));
    document.querySelector('#predictedLabel').textContent = result.label.replaceAll('_', ' ');
    document.querySelector('#confidenceValue').textContent = `${(confidence * 100).toFixed(1)}%`;
    document.querySelector('#confidenceBar').style.width = `${Math.max(0, Math.min(100, confidence * 100))}%`;
    document.querySelector('#latencyValue').textContent = `${result.latency_ms.toFixed(1)} ms`;
    const steps = pipelineData.steps || [];
    document.querySelector('#pipelineCount').textContent = `${steps.length} tahap`;
    document.querySelector('#pipelineSteps').innerHTML = steps.map((step) => `<div class="pipeline-step"><img src="${step.image_base64}" alt="${step.name}"><span>${step.name}</span></div>`).join('');
    document.querySelector('#resultContent').hidden = false;
    state.textContent = 'SELESAI';
    state.className = 'result-state success';
  } catch (error) {
    showError(error.message || 'Tidak dapat terhubung ke backend.');
  } finally {
    analyze.innerHTML = 'Jalankan analisis <span>↗</span>';
    analyze.disabled = !file || status.classList.contains('error');
  }
});

checkModel();
