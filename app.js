/* Minimal summarizer logic (client-side)
 - smart split: split by punctuation; if text has no punctuation or sentences too long, chunk by ~20 words
 - scoring: TF-like frequency, ignore stopwords
 - mode buttons 1/2/3 map to percent picks (12%, 30%, 60%)
 - highlight chosen sentences in original text
*/
const STOPWORDS = new Set(("yang dan di ke dari untuk pada itu adalah dengan tidak ada saya kamu kita mereka ini karena agar kalau kalaunya sudah belum masih cuma juga lagi nih si sih katanya ternyata menurut selain supaya sejak setelah sebelum ketika jika dimana bagaimana siapa pun aku").split(/\s+/));
function tokenizeWords(s) {
  return s.toLowerCase().replace(/[^a-z0-9\u00C0-\u024F\s]+/gi, ' ').split(/\s+/).filter(Boolean);
}
function basicSentenceSplit(text) {
  const raw = text.replace(/\s+/g, ' ').trim();
  if (!raw) return [];
  // split by punctuation first
  let parts = raw.match(/[^.!?]+[.!?]?/g) || [raw];
  parts = parts.map(p => p.trim()).filter(Boolean);
  // if only 1 part or average too long -> chunk by words
  const avg = parts.reduce((a, b) => a + b.split(/\s+/).filter(Boolean).length, 0) / parts.length;
  if (parts.length <= 1 || avg > 28) {
    const words = raw.split(/\s+/).filter(Boolean);
    const chunk = 20;
    const chunks = [];
    for (let i = 0; i < words.length; i += chunk) {
      const seg = words.slice(i, i + chunk).join(' ');
      chunks.push(seg + (i + chunk < words.length ? '...' : ''));
    }
    return chunks;
  }
  return parts;
}
function buildFreq(sentences) {
  const freq = {};
  for (const s of sentences) {
    const words = tokenizeWords(s);
    for (const w of words) {
      if (w.length <= 2) continue;
      if (STOPWORDS.has(w)) continue;
      freq[w] = (freq[w] || 0) + 1;
    }
  }
  const values = Object.values(freq);
  const maxf = values.length ? Math.max(...values) : 1;
  for (const k in freq) freq[k] /= maxf;
  return freq;
}

function buildSentenceTokens(sentences) {
  return sentences.map((text) => {
    const tokens = tokenizeWords(text);
    const filtered = tokens.filter(w => w.length > 2 && !STOPWORDS.has(w));
    return { tokens, filtered };
  });
}

function sentenceSimilarity(a, b) {
  if (!a.filtered.length || !b.filtered.length) return 0;
  const freqA = {};
  const freqB = {};
  for (const w of a.filtered) freqA[w] = (freqA[w] || 0) + 1;
  for (const w of b.filtered) freqB[w] = (freqB[w] || 0) + 1;
  let common = 0;
  for (const w in freqA) {
    if (freqB[w]) common += Math.min(freqA[w], freqB[w]);
  }
  if (common === 0) return 0;
  const norm = Math.log(a.tokens.length + 1) + Math.log(b.tokens.length + 1);
  return norm ? common / norm : 0;
}

function textRankScores(sentences) {
  const tokensData = buildSentenceTokens(sentences);
  const n = tokensData.length;
  if (n === 0) return [];
  if (n === 1) return [1];

  const edges = Array.from({ length: n }, () => []);
  const weightSum = Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const sim = sentenceSimilarity(tokensData[i], tokensData[j]);
      if (sim <= 0) continue;
      edges[i].push({ idx: j, weight: sim });
      edges[j].push({ idx: i, weight: sim });
      weightSum[i] += sim;
      weightSum[j] += sim;
    }
  }

  let scores = Array(n).fill(1 / n);
  const damping = 0.85;
  const baseScore = (1 - damping) / n;
  const iterations = 40;
  const tolerance = 1e-4;

  for (let iter = 0; iter < iterations; iter++) {
    const next = Array(n).fill(baseScore);
    for (let j = 0; j < n; j++) {
      const neighbors = edges[j];
      if (!neighbors.length || weightSum[j] === 0) {
        const share = damping * scores[j] / n;
        for (let k = 0; k < n; k++) next[k] += share;
        continue;
      }
      for (const { idx, weight } of neighbors) {
        next[idx] += damping * (weight / weightSum[j]) * scores[j];
      }
    }
    let diff = 0;
    for (let k = 0; k < n; k++) diff = Math.max(diff, Math.abs(next[k] - scores[k]));
    scores = next;
    if (diff < tolerance) break;
  }

  const maxScore = Math.max(...scores);
  if (!isFinite(maxScore) || maxScore === 0) return scores.map(() => 0);
  return scores.map(s => s / maxScore);
}

function frequencyScores(sentences, freq) {
  const raw = sentences.map((s, idx) => {
    const words = tokenizeWords(s);
    let score = 0;
    for (const w of words) {
      if (w.length <= 2) continue;
      if (STOPWORDS.has(w)) continue;
      score += (freq[w] || 0);
    }
    const len = Math.max(words.length, 1);
    return { idx, score: score / Math.log(len + 1) };
  });
  const maxScore = raw.reduce((acc, cur) => Math.max(acc, cur.score), 0);
  return raw.map(({ idx, score }) => ({ idx, score: maxScore ? score / maxScore : 0 }));
}

function scoreSentences(sentences, freq) {
  const trScores = textRankScores(sentences);
  const freqScores = frequencyScores(sentences, freq);
  const n = sentences.length;
  return sentences.map((text, idx) => {
    const rank = trScores[idx] ?? 0;
    const freqScore = (freqScores[idx] && freqScores[idx].score) || 0;
    const positionBoost = n > 1 ? 1 - (idx / (n * 1.5)) : 1;
    const combined = (rank * 0.7) + (freqScore * 0.25) + (positionBoost * 0.05);
    return { idx, text, score: combined };
  });
}
function pickTop(scores, n) {
  const top = scores.slice().sort((a, b) => b.score - a.score).slice(0, n);
  top.sort((a, b) => a.idx - b.idx);
  return top;
}

function summarize(text, mode) {
  const sentences = basicSentenceSplit(text);
  if (sentences.length === 0) return { summary: '', picked: [], stats: { sentences: 0, words: 0 } };
  const freq = buildFreq(sentences);
  const scored = scoreSentences(sentences, freq);

  // map mode to percent
  let percent = 0.3;
  if (mode === 1) percent = 0.12;
  if (mode === 2) percent = 0.30;
  if (mode === 3) percent = 0.60;

  let pickCount = Math.max(1, Math.round(sentences.length * percent));
  // ensure reasonable for short texts
  if (sentences.length <= 3) {
    pickCount = Math.min(sentences.length, mode); // mode gives small number for short texts
  }
  const picked = pickTop(scored, pickCount);
  const summary = picked.map(p => p.text).join(' ').trim();
  const words = text.split(/\s+/).filter(Boolean).length;
  return { summary, picked, stats: { sentences: sentences.length, words } };
}

/* UI wiring */
const input = document.getElementById('inputText');
const summBtn = document.getElementById('summBtn');
const resultEl = document.getElementById('result');
const origEl = document.getElementById('orig');
const copyBtn = document.getElementById('copyBtn');
const downloadBtn = document.getElementById('downloadBtn');
const clearBtn = document.getElementById('clearBtn');
const clearResBtn = document.getElementById('clearResBtn');
const exampleBtn = document.getElementById('exampleBtn');
const statsEl = document.getElementById('stats');
const modeButtons = Array.from(document.querySelectorAll('.mode-pill'));
const modeDesc = document.getElementById('modeDesc');
let currentMode = 2;

function updateModeUI(val) {
  currentMode = val;
  modeButtons.forEach(btn => {
    const btnMode = Number(btn.dataset.mode);
    btn.classList.toggle('active', btnMode === val);
  });
  modeDesc.textContent = val === 1 ? 'Pendek' : val === 2 ? 'Medium' : 'Long';
}
modeButtons.forEach(btn => {
  btn.addEventListener('click', () => {
    const val = Number(btn.dataset.mode);
    if (val !== currentMode) {
      updateModeUI(val);
    }
  });
});
updateModeUI(currentMode);

function renderOriginal(sentences, highlights) {
  origEl.innerHTML = '';
  sentences.forEach((s, i) => {
    const span = document.createElement('span');
    span.className = 'sentence';
    if (highlights.has(i)) span.classList.add('highlight');
    span.textContent = s + (s.endsWith('.') || s.endsWith('!') || s.endsWith('?') ? '' : '');
    span.title = `Kalimat ${i + 1}`;
    span.addEventListener('click', () => {
      // quick show
      alert(`Kalimat ${i + 1}:\n\n${s}`);
    });
    origEl.appendChild(span);
  });
}

function updateStats(text) {
  const sentences = basicSentenceSplit(text);
  const words = text.split(/\s+/).filter(Boolean).length;
  statsEl.textContent = `Kalimat: ${sentences.length} · Kata: ${words}`;
}

function doSummarize(trigger = 'btn') {
  const text = input.value.trim();
  if (!text) {
    resultEl.textContent = 'Tempel teks dulu, bro.';
    origEl.innerHTML = '';
    statsEl.textContent = 'Kalimat: 0 · Kata: 0';
    return;
  }
  updateStats(text);
  const mode = currentMode;
  const out = summarize(text, mode);
  resultEl.textContent = out.summary || '(Tidak ada ringkasan)';
  const pickedIdx = new Set(out.picked.map(p => p.idx));
  const sentences = basicSentenceSplit(text);
  renderOriginal(sentences, pickedIdx);
}

summBtn.addEventListener('click', () => doSummarize('btn'));
copyBtn.addEventListener('click', async () => {
  const txt = resultEl.textContent || '';
  if (!txt) { alert('Belum ada ringkasan'); return; }
  try {
    await navigator.clipboard.writeText(txt);
    copyBtn.textContent = 'Copied';
    setTimeout(() => copyBtn.textContent = 'Copy', 900);
  } catch (e) { alert('Gagal copy'); }
});
downloadBtn.addEventListener('click', () => {
  const txt = resultEl.textContent || '';
  if (!txt) { alert('Belum ada ringkasan'); return; }
  const blob = new Blob([txt], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'summary.txt';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
});
clearBtn.addEventListener('click', () => {
  input.value = '';
  resultEl.textContent = 'Hasil ringkasan muncul di sini setelah tekan Ringkas.';
  origEl.innerHTML = '';
  statsEl.textContent = 'Kalimat: 0 · Kata: 0';
});
clearResBtn.addEventListener('click', () => {
  resultEl.textContent = '';
  origEl.innerHTML = '';
});

exampleBtn.addEventListener('click', () => {
  input.value = `Indonesia merupakan negara kepulauan terbesar di dunia dengan beragam budaya, bahasa, dan kekayaan alam. Pembangunan terus berjalan walau tantangan seperti ketimpangan dan perubahan iklim masih ada. Investasi infrastruktur, pendidikan, dan ekonomi digital menjadi fokus untuk pemerataan dan kemajuan.`;
  doSummarize('example');
});

document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault();
    doSummarize('kbd');
  }
});

// auto-update stats while typing (debounced)
let timer = null;
input.addEventListener('input', () => {
  updateStats(input.value);
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    // auto summarize small preview only for medium mode to avoid noise
    if (currentMode === 2 && input.value.trim().length > 50) doSummarize('auto');
  }, 700);
});
