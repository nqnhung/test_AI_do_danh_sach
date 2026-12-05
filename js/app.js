const $ = id => document.getElementById(id);

let rows = [];
let fileName = '';
let nameEntries = []; // [{ rowIdx, name, norm }]
let foundRows = new Set();
let rowManagers = {};
let quickManagers = [];
let pinnedManager = '';
let autoPin = false;
let autoMicStep2 = true;
let mgrOn = false;

let handsFree = false;
let soundMode = 'beep'; // 'beep' | 'voice' | 'mute'
let missing = [], log = [];
let undoStack = [];
let colManual = false, hdrManual = false;
let liveFilter = 'all';

let pendingMgrRow = null;
let lastSpotlightRow = null;
let paintingRows = new Set();
let mgrPaintingRows = new Set();
let paintTimer = null, mgrPaintTimer = null, bannerTimer = null;
let manualStopMic = false;
let handsFreeTimer = null;

const PH_STUDENT = 'VD: Trần Quang Minh (hoặc Minh - Anh Tuấn)';

// === HELPERS ===
const str = v => String(v ?? '').trim();
const getEntry = r => nameEntries.find(e => e.rowIdx === r);
const rowLabel = r => { const e = getEntry(r); return e ? e.name : 'Dòng ' + (r + 1); };
const countFound = () => nameEntries.filter(e => foundRows.has(e.rowIdx)).length;
const chip = (cls, text) => { const s = document.createElement('span'); s.className = cls; s.textContent = text; return s; };
const resumeMic = ms => () => { if (handsFree && !manualStopMic) scheduleHandsFreeMic(ms); };
const setMic = on => { const m = $('mic'); m.classList.toggle('on', on); m.textContent = on ? 'Đang nghe' : '🎤'; };

const N = s => String(s == null ? '' : s)
  .replace(/[đĐ]/g, 'd')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9\s]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

function lev(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
  let p = Array.from({ length: n + 1 }, (_, j) => j), c = new Array(n + 1);
  for (let i = 1; i <= m; i++) {
    c[0] = i;
    for (let j = 1; j <= n; j++) { c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); }
    [p, c] = [c, p];
  }
  return p[n];
}

function tokenSim(a, b) {
  const ta = a.split(' ').filter(Boolean), tb = b.split(' ').filter(Boolean);
  if (!ta.length || !tb.length) return 0;
  let hits = 0;
  const used = new Set();
  ta.forEach(w => {
    let bestIdx = -1, bestSc = 0;
    tb.forEach((bw, idx) => {
      if (used.has(idx)) return;
      const sc = 1 - lev(w, bw) / Math.max(w.length, bw.length, 1);
      if (sc > bestSc) { bestSc = sc; bestIdx = idx; }
    });
    if (bestIdx >= 0 && bestSc >= 0.75) { used.add(bestIdx); hits += bestSc; }
  });
  return hits / Math.max(ta.length, tb.length);
}

// Gom các âm hay bị nghe nhầm: tr/ch, x/s, d/gi/r, l/n...
const PN = s => N(s).split(' ').map(w => w
  .replace(/^tr/, 'ch').replace(/^x/, 's').replace(/^gi/, 'd')
  .replace(/^r/, 'd').replace(/^l/, 'n').replace(/^ngh/, 'ng')
  .replace(/^k(?=[eiy])/, 'c').replace(/y/g, 'i')).join(' ');

const sim = (a, b) => {
  const f = (x, y) => Math.max(1 - lev(x, y) / Math.max(x.length, y.length, 1), tokenSim(x, y) * 0.96);
  return Math.max(f(a, b), f(PN(a), PN(b)) * 0.98);
};
// === THEME ===
(function initTheme() {
  try {
    const t = localStorage.getItem('dohsTheme');
    if (t) document.documentElement.setAttribute('data-theme', t);
  } catch (e) { }
  $('themeBtn').onclick = () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('dohsTheme', next); } catch (e) { }
  };
})();

// === WEB AUDIO BEEPS ===
let audioCtx = null;
function ensureAudioCtx() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!audioCtx) audioCtx = new AC();
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => { });
  return audioCtx;
}

function playTone(freq, startOffset, duration, type = 'sine', gainVal = 0.14) {
  const ctx = ensureAudioCtx();
  if (!ctx) return;
  const t0 = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(0.001, t0);
  gain.gain.exponentialRampToValueAtTime(gainVal, t0 + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

const BEEPS = {
  ok: [[880, 0, 0.09, 'triangle', 0.15], [1174.66, 0.075, 0.14, 'triangle', 0.16]],
  mgr: [[784, 0, 0.08, 'triangle', 0.14], [1046.5, 0.09, 0.13, 'triangle', 0.16]],
  miss: [[260, 0, 0.11, 'sawtooth', 0.08], [196, 0.12, 0.16, 'sawtooth', 0.08]],
  warn: [[523.25, 0, 0.09, 'sine', 0.12], [523.25, 0.11, 0.09, 'sine', 0.12]]
};
function playBeep(kind) {
  try { (BEEPS[kind] || []).forEach(t => playTone(...t)); } catch (e) { }
}

function notifyFeedback(kind, spokenText, onDone) {
  if (soundMode === 'beep') {
    playBeep(kind);
    if (onDone) setTimeout(onDone, 220);
  } else if (soundMode === 'voice') {
    say(spokenText, onDone);
  } else if (onDone) {
    setTimeout(onDone, 150);
  }
}

// === UI KẾT QUẢ ===
function showResult(cls, title, sub, btns) {
  const r = $('result');
  if (!r) return;
  r.innerHTML = '';
  const d = document.createElement('div');
  d.className = 'res ' + cls;
  d.textContent = title;
  if (sub) {
    const s = document.createElement('small');
    s.textContent = sub;
    d.appendChild(s);
  }
  if (btns && btns.length) {
    const b = document.createElement('div');
    b.className = 'btns';
    btns.forEach(([t, fn]) => {
      const x = document.createElement('button');
      x.type = 'button';
      x.textContent = t;
      x.onclick = fn;
      b.appendChild(x);
    });
    d.appendChild(b);
  }
  r.appendChild(d);
}

// === CỘT & META ===
function colLetter(idx) {
  let s = '', n = idx;
  while (n >= 0) { s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26) - 1; }
  return s;
}

const getDefaultCol = w => w > 1 ? 1 : 0;

function detectHeaderCount(colIdx) {
  if (!rows || rows.length < 2) return 1;
  const r0 = str(rows[0] && rows[0][colIdx]);
  const r1 = str(rows[1] && rows[1][colIdx]);
  if (r0 && !r1 && rows.length >= 3) return 2;
  return r0 ? 1 : 0;
}

function getColumnLayout() {
  if (!rows || !rows.length) return { dataCols: 1, mgrCol: 1, hasExistingMgrCol: false };
  let lastNonEmpty = -1;
  const sampleLimit = Math.min(rows.length, 30);
  for (let r = 0; r < sampleLimit; r++) {
    const row = rows[r] || [];
    for (let c = 0; c < row.length; c++) {
      if (str(row[c]) !== '') lastNonEmpty = Math.max(lastNonEmpty, c);
    }
  }
  const dataCols = Math.max(1, lastNonEmpty + 1);
  let existingMgr = -1;
  if (rows[0]) {
    for (let c = 0; c < dataCols; c++) {
      const hNorm = N(rows[0][c]);
      if (hNorm === 'nguoi quan ly' || hNorm === 'quan ly') { existingMgr = c; break; }
    }
  }
  return existingMgr >= 0
    ? { dataCols, mgrCol: existingMgr, hasExistingMgrCol: true }
    : { dataCols, mgrCol: dataCols, hasExistingMgrCol: false };
}

function detectMetaCols() {
  const hdr = (rows && rows[0]) || [];
  const nameCol = +$('col').value || 0;
  const { mgrCol } = getColumnLayout();
  let dob = -1, cccd = -1, addr = -1, lic = -1;
  hdr.forEach((h, idx) => {
    if (idx === nameCol || idx === mgrCol) return;
    const nh = N(h);
    if (!nh) return;
    if (dob < 0 && (nh.includes('ngay sinh') || nh === 'sinh' || nh === 'dob')) dob = idx;
    else if (cccd < 0 && (nh.includes('dinh danh') || nh.includes('cccd') || nh.includes('cmnd'))) cccd = idx;
    else if (addr < 0 && (nh.includes('cu tru') || nh.includes('dia chi') || nh.includes('noi o'))) addr = idx;
    else if (lic < 0 && (nh.includes('hang') || nh.includes('gplx') || nh.includes('bang lai'))) lic = idx;
  });
  return { dob, cccd, addr, lic, nameCol };
}

function formatShortCCCD(val) {
  const s = str(val);
  return s.length > 5 ? ('...' + s.slice(-5)) : s;
}

function buildRowMetaSummary(rowIdx) {
  const row = rows[rowIdx] || [];
  const meta = detectMetaCols();
  const parts = [];
  if (meta.dob >= 0 && row[meta.dob]) parts.push(str(row[meta.dob]));
  if (meta.cccd >= 0 && row[meta.cccd]) parts.push('CCCD ' + formatShortCCCD(row[meta.cccd]));
  if (meta.lic >= 0 && row[meta.lic]) parts.push('Hạng ' + str(row[meta.lic]));
  if (meta.addr >= 0 && row[meta.addr]) parts.push(str(row[meta.addr]));
  if (!parts.length) {
    row.forEach((v, cIdx) => {
      if (cIdx !== meta.nameCol && str(v) && parts.length < 3) parts.push(str(v));
    });
  }
  return parts.join(' · ');
}

function updateSpotlight(rowIdx) {
  const card = $('spotlightCard');
  if (rowIdx === null || rowIdx === undefined || !rows[rowIdx]) {
    card.classList.add('hide');
    return;
  }
  lastSpotlightRow = rowIdx;
  const row = rows[rowIdx] || [];
  const meta = detectMetaCols();
  const mgr = str(rowManagers[rowIdx]);

  $('spotRow').textContent = 'Dòng ' + (rowIdx + 1);
  $('spotName').textContent = str(row[meta.nameCol]) || '—';

  const badge = $('spotMgrBadge');
  if (mgr) {
    badge.textContent = 'QL: ' + mgr;
    badge.classList.remove('hide');
  } else {
    badge.classList.add('hide');
  }

  const metaWrap = $('spotMeta');
  metaWrap.innerHTML = '';
  const addItem = (label, val) => {
    if (!val) return;
    const sp = document.createElement('span');
    const b = document.createElement('b');
    b.textContent = label + ': ';
    sp.append(b, document.createTextNode(val));
    metaWrap.appendChild(sp);
  };

  if (meta.dob >= 0) addItem('Ngày sinh', str(row[meta.dob]));
  if (meta.cccd >= 0) {
    const full = str(row[meta.cccd]);
    if (full) addItem('CCCD', formatShortCCCD(full) + ' (' + full + ')');
  }
  if (meta.lic >= 0) addItem('Hạng', str(row[meta.lic]));
  if (meta.addr >= 0) addItem('Nơi cư trú', str(row[meta.addr]));

  if (!metaWrap.children.length) {
    const hdr = rows[0] || [];
    row.forEach((v, cIdx) => {
      if (cIdx !== meta.nameCol && str(v) && metaWrap.children.length < 4) {
        addItem(String(hdr[cIdx] || colLetter(cIdx)), str(v));
      }
    });
  }
  card.classList.remove('hide');
}

// === UNDO ===
function pushUndo(label) {
  undoStack.push({
    label,
    foundRows: [...foundRows],
    rowManagers: { ...rowManagers },
    missing: [...missing],
    log: log.map(l => ({ ...l })),
    pendingMgrRow,
    lastSpotlightRow
  });
  if (undoStack.length > 30) undoStack.shift();
  updateUndoBtn();
}

function updateUndoBtn() {
  $('undoBtn').disabled = undoStack.length === 0;
}

function undoLast() {
  if (!undoStack.length) return;
  const snap = undoStack.pop();
  foundRows = new Set(snap.foundRows);
  rowManagers = { ...snap.rowManagers };
  missing = [...snap.missing];
  log = snap.log;
  pendingMgrRow = snap.pendingMgrRow;
  lastSpotlightRow = snap.lastSpotlightRow;

  updateStep2UI();
  updateSpotlight(lastSpotlightRow);
  updateUndoBtn();
  save(); render(); updateLiveHighlights(); renderQuickManagers();
  showResult('wa', 'Đã hoàn tác', snap.label || 'Đã quay lại trạng thái trước đó.');
  setLiveBanner('idle', 'Đã hoàn tác thao tác vừa rồi.');
}
$('undoBtn').onclick = undoLast;
document.addEventListener('keydown', e => {
  if (e.key === 'F2') {
    e.preventDefault();
    if (!$('mic').classList.contains('hide')) $('mic').click();
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    const active = document.activeElement;
    if (active && active.tagName === 'INPUT' && active.value.trim() !== '') return;
    if (undoStack.length) { e.preventDefault(); undoLast(); }
  }
});

// --- XÓA DỮ LIỆU PHIÊN LÀM VIỆC ---
document.getElementById('btnClearSession')?.addEventListener('click', () => {
  // 1. Hiện hộp thoại hỏi xác nhận để tránh bấm nhầm mất dữ liệu
  const xacNhan = confirm('Bạn có chắc chắn muốn xóa toàn bộ dữ liệu phiên làm việc hiện tại không?');
  if (!xacNhan) return;

  // 2. Xóa các biến lưu trạng thái trên RAM (dựa theo biến trong app.js của bạn)
  if (typeof foundRows !== 'undefined') foundRows.clear();
  if (typeof mgrPaintingRows !== 'undefined') mgrPaintingRows.clear();
  if (typeof nameEntries !== 'undefined') nameEntries.length = 0;

  // 3. Chỉ xóa dữ liệu phiên dò (khóa 'dohs').
  //    Giữ lại Gemini API key, giao diện Sáng/Tối và giọng đọc đã chọn để không phải nhập lại.
  try { localStorage.removeItem('dohs'); sessionStorage.clear(); } catch (e) { }

  // 4. Tải lại trang để giao diện sạch sẽ hoàn toàn như mới mở
  location.reload();
});


// === LƯU / TẢI ===
function save() {
  try {
    localStorage.setItem('dohs', JSON.stringify({
      rows, fileName,
      col: +$('col').value, colManual,
      hdrCount: +$('hdrCount').value, hdrManual,
      foundRows: [...foundRows],
      rowManagers, quickManagers, pinnedManager,
      autoPin, autoMicStep2, handsFree, soundMode, mgrOn,
      missing, log
    }));
  } catch (e) { }
}

function updateFileUI() {
  const badge = $('fileBadge'), hint = $('noFileHint');
  const has = rows.length > 0;
  if (has) badge.textContent = (fileName || 'Danh sách đã nạp') + ' (' + nameEntries.length + ' hồ sơ)';
  badge.classList.toggle('hide', !has);
  hint.classList.toggle('hide', has);
}

function populateColSelect(savedCol) {
  if (!rows || !rows.length) return;
  const { dataCols, mgrCol, hasExistingMgrCol } = getColumnLayout();
  const sel = $('col');
  sel.innerHTML = '';
  for (let i = 0; i < dataCols; i++) {
    if (hasExistingMgrCol && i === mgrCol) continue;
    const o = document.createElement('option'); o.value = i;
    o.textContent = 'Cột ' + colLetter(i) + (rows[0] && rows[0][i] !== '' ? ' – ' + rows[0][i] : '');
    sel.appendChild(o);
  }
  const ok = savedCol !== undefined && savedCol !== null && savedCol < dataCols;
  sel.value = String(ok ? savedCol : getDefaultCol(dataCols));
  $('cfg').classList.remove('hide');
}

function buildEntries() {
  const col = +$('col').value || 0;
  const h = +$('hdrCount').value || 0;
  const { mgrCol, hasExistingMgrCol } = getColumnLayout();
  nameEntries = [];
  for (let r = h; r < rows.length; r++) {
    const raw = str(rows[r] && rows[r][col]);
    if (!raw) continue;
    nameEntries.push({ rowIdx: r, name: raw, norm: N(raw) });
    if (hasExistingMgrCol && !rowManagers[r]) {
      const existingM = str(rows[r] && rows[r][mgrCol]);
      if (existingM) {
        rowManagers[r] = existingM;
        addQuickManager(existingM, true);
      }
    }
  }
  $('prev').textContent = nameEntries.length
    ? ('(' + nameEntries.length + ' hồ sơ): ' + nameEntries.slice(0, 4).map(e => e.name).join(' · '))
    : 'Không có dữ liệu ở cột này.';
  updateFileUI();
}

function rebuildAndSave() {
  buildEntries();
  save(); render(); renderLiveTable();
}

function syncSoundModeUI() {
  $('soundMode').value = soundMode;
  $('vrow').classList.toggle('hide', soundMode !== 'voice');
}

function load() {
  try {
    const d = JSON.parse(localStorage.getItem('dohs') || 'null');
    if (!d) return;
    rows = d.rows || [];
    fileName = d.fileName || '';
    missing = d.missing || [];
    log = d.log || [];
    rowManagers = d.rowManagers || {};
    quickManagers = Array.isArray(d.quickManagers) ? d.quickManagers : [];
    pinnedManager = d.pinnedManager || '';
    autoPin = Boolean(d.autoPin);
    autoMicStep2 = d.autoMicStep2 !== undefined ? Boolean(d.autoMicStep2) : true;
    handsFree = Boolean(d.handsFree);
    mgrOn = Boolean(d.mgrOn);
    soundMode = d.soundMode || 'beep';
    colManual = Boolean(d.colManual);
    hdrManual = Boolean(d.hdrManual);

    $('pinnedMgrInput').value = pinnedManager;
    $('autoPinChk').checked = autoPin;
    $('autoMicStep2').checked = autoMicStep2;
    $('handsFreeChk').checked = handsFree;
    syncSoundModeUI();

    if (rows.length) {
      const { dataCols } = getColumnLayout();
      populateColSelect(colManual && d.col !== undefined ? d.col : getDefaultCol(dataCols));
      const initHdr = hdrManual && d.hdrCount !== undefined ? d.hdrCount : detectHeaderCount(+$('col').value || 0);
      $('hdrCount').value = String(initHdr);
      buildEntries();

      if (Array.isArray(d.foundRows)) {
        foundRows = new Set(d.foundRows);
      } else {
        foundRows = new Set();
        const okNorms = new Set(log.filter(l => l.ok).map(l => N(l.name)));
        nameEntries.forEach(e => { if (okNorms.has(e.norm)) foundRows.add(e.rowIdx); });
      }
    }
  } catch (e) { }
}

$('file').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    let wb;
    if (/\.csv$/i.test(f.name)) {
      const txt = (await f.text()).replace(/^\uFEFF/, '');
      wb = XLSX.read(txt, { type: 'string', raw: true });
    } else {
      wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
    }
    rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: false });
    fileName = f.name;
    colManual = false; hdrManual = false;
    foundRows.clear(); rowManagers = {}; pendingMgrRow = null; lastSpotlightRow = null; undoStack = [];
    updateUndoBtn(); updateSpotlight(null); updateStep2UI();
    populateColSelect();
    const autoHdr = detectHeaderCount(+$('col').value || 0);
    $('hdrCount').value = String(autoHdr);
    rebuildAndSave();
    setLiveBanner('done', 'Đã nạp ' + nameEntries.length + ' hồ sơ (Cột ' + colLetter(+$('col').value || 0) + ', bỏ qua ' + autoHdr + ' dòng đầu).');
  } catch (err) { $('msg').textContent = 'Không đọc được file này. Hãy thử lưu lại dạng .xlsx.'; }
  e.target.value = '';
});
const onColHdrChange = isCol => () => {
  if (isCol) colManual = true; else hdrManual = true;
  pendingMgrRow = null; updateStep2UI(); rebuildAndSave();
};
$('col').onchange = onColHdrChange(true);
$('hdrCount').onchange = onColHdrChange(false);

// === GIỌNG ĐỌC TIẾNG VIỆT (TTS) ===
let viVoices = [];
let audioFallback = null;

function once(fn) { let called = false; return () => { if (!called) { called = true; if (fn) fn(); } }; }

function playGoogleTTS(text, onDone) {
  try {
    if (audioFallback) { audioFallback.pause(); audioFallback.currentTime = 0; }
    audioFallback = new Audio('https://translate.google.com/translate_tts?ie=UTF-8&tl=vi&client=tw-ob&q=' + encodeURIComponent(text));
    const finish = once(onDone);
    audioFallback.onended = finish;
    audioFallback.onerror = finish;
    audioFallback.play().catch(finish);
    setTimeout(finish, 3500);
  } catch (e) { if (onDone) onDone(); }
}

const vScore = v => (/natural|online/i.test(v.name) ? 4 : 0) + (/google/i.test(v.name) ? 3 : 0) + (/hoaimy|namminh|linh/i.test(v.name) ? 2 : 0);

function loadVoices() {
  const sel = $('vsel'); sel.innerHTML = '';
  const optGoogle = document.createElement('option');
  optGoogle.value = 'google_online_tts';
  optGoogle.textContent = 'Giọng Google (Online)';
  sel.appendChild(optGoogle);

  if (window.speechSynthesis) {
    viVoices = speechSynthesis.getVoices()
      .filter(v => /^vi/i.test(v.lang) || /vietnamese/i.test(v.name))
      .sort((a, b) => vScore(b) - vScore(a));
    viVoices.forEach(v => {
      const o = document.createElement('option'); o.value = v.name;
      o.textContent = v.name.replace(/^Microsoft\s+/i, '').replace(/\s+-\s+Vietnamese.*$/i, '');
      sel.appendChild(o);
    });
  }
  let saved = '';
  try { saved = localStorage.getItem('dohsVoice') || ''; } catch (e) { }
  if (saved && (saved === 'google_online_tts' || viVoices.some(v => v.name === saved))) sel.value = saved;
  else sel.value = viVoices.length ? viVoices[0].name : 'google_online_tts';
}

function say(t, onDone) {
  try {
    if (soundMode !== 'voice') { if (onDone) setTimeout(onDone, 150); return; }
    const selected = $('vsel').value;
    if (selected === 'google_online_tts' || !window.speechSynthesis || !viVoices.length) {
      if (window.speechSynthesis) speechSynthesis.cancel();
      playGoogleTTS(t, onDone); return;
    }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(t);
    u.lang = 'vi-VN';
    const v = viVoices.find(x => x.name === selected);
    if (v) u.voice = v;
    const finish = once(onDone);
    u.onend = finish;
    u.onerror = finish;
    speechSynthesis.speak(u);
    if (onDone) setTimeout(finish, 3500);
  } catch (e) { playGoogleTTS(t, onDone); }
}

if (window.speechSynthesis) speechSynthesis.onvoiceschanged = loadVoices;
$('vsel').onchange = () => { try { localStorage.setItem('dohsVoice', $('vsel').value); } catch (e) { } say('Dạ có rồi'); };
$('vtest').onclick = () => say('Có rồi. Trần Quang Minh có trong danh sách.');

$('soundMode').onchange = () => {
  soundMode = $('soundMode').value;
  syncSoundModeUI();
  if (soundMode === 'beep') playBeep('ok');
  save();
};

$('handsFreeChk').onchange = () => {
  handsFree = $('handsFreeChk').checked;
  save();
  if (handsFree) {
    ensureAudioCtx();
    manualStopMic = false;
    startMicOnce();
  } else {
    manualStopMic = true;
    clearTimeout(handsFreeTimer);
    if (rec) rec.stop();
  }
};

// === NGƯỜI QUẢN LÝ & BƯỚC 2 ===
function addQuickManager(name, silent) {
  const clean = str(name);
  if (!clean) return;
  if (!quickManagers.some(m => N(m) === N(clean))) {
    quickManagers.push(clean);
    if (!silent) save();
    renderQuickManagers();
  }
}

function renderQuickManagers() {
  const wrap = $('quickMgrChips');
  wrap.innerHTML = '';
  $('quickMgrEmpty').classList.toggle('hide', quickManagers.length > 0);
  quickManagers.forEach((m, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip' + (autoPin && N(pinnedManager) === N(m) ? ' active' : '');
    const del = chip('del', '×');
    del.title = 'Xóa khỏi danh sách nhanh';
    del.onclick = ev => {
      ev.stopPropagation();
      quickManagers.splice(idx, 1);
      save(); renderQuickManagers();
    };
    btn.append(chip('', m), del);
    btn.onclick = () => {
      if (pendingMgrRow !== null) {
        assignManagerToRow(pendingMgrRow, m, true);
      } else {
        // Chỉ điền vào ô Ghim, không tự bật autoPin
        pinnedManager = m;
        $('pinnedMgrInput').value = m;
        updatePinUI(); save(); renderQuickManagers();
        showResult('ok', 'Đã chọn tên: ' + m, 'Nếu muốn tự điền cho mọi thí sinh, hãy bấm nút "Ghim" hoặc tick "Chế độ nhanh".');
      }
    };
    wrap.appendChild(btn);
  });

  const counts = {};
  Object.values(rowManagers).forEach(m => {
    const c = str(m);
    if (c) counts[c] = (counts[c] || 0) + 1;
  });
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const sumEl = $('mgrSummary');
  sumEl.innerHTML = '';
  $('mgrSummaryWrap').classList.toggle('hide', !entries.length);
  entries.forEach(([m, cnt]) => {
    const s = chip('chip', m + ': ' + cnt);
    s.style.cursor = 'default';
    sumEl.appendChild(s);
  });
}

function updatePinUI() {
  const active = autoPin && Boolean(pinnedManager.trim());
  $('pinBox').classList.toggle('pin-active', active);
  $('pinToggleBtn').textContent = active ? 'Đang ghim ✓' : 'Ghim';
}

$('pinToggleBtn').onclick = () => {
  const val = $('pinnedMgrInput').value.trim();
  if (!val) { $('msg').textContent = 'Hãy nhập tên đơn vị/đầu mối muốn ghim.'; return; }
  pinnedManager = val;
  autoPin = !autoPin;
  $('autoPinChk').checked = autoPin;
  addQuickManager(val, true);
  updatePinUI(); save(); renderQuickManagers();
};
$('pinnedMgrInput').addEventListener('input', () => {
  pinnedManager = $('pinnedMgrInput').value.trim();
  updatePinUI(); save();
});
$('autoPinChk').onchange = () => {
  pinnedManager = $('pinnedMgrInput').value.trim();
  autoPin = $('autoPinChk').checked;
  if (autoPin && !pinnedManager) {
    $('msg').textContent = 'Hãy nhập tên đơn vị/đầu mối vào ô Ghim trước khi bật Chế độ nhanh.';
    autoPin = false;
    $('autoPinChk').checked = false;
    return;
  }
  if (autoPin) addQuickManager(pinnedManager, true);
  updatePinUI(); save(); renderQuickManagers();
};
$('autoMicStep2').onchange = () => { autoMicStep2 = $('autoMicStep2').checked; save(); };
$('addQuickMgrBtn').onclick = () => {
  const v = prompt('Nhập tên đơn vị/đầu mối muốn thêm vào danh sách chọn nhanh:');
  if (v && v.trim()) addQuickManager(v.trim());
};
function syncMgrUI() {
  $('mgrOn').checked = mgrOn;
  $('mgrBody').classList.toggle('hide', !mgrOn);
}
$('mgrOn').onchange = () => {
  mgrOn = $('mgrOn').checked;
  if (!mgrOn) { pendingMgrRow = null; updateStep2UI(); }
  syncMgrUI(); save();
};

function updateStep2UI() {
  const box = $('step2Box'), q = $('q');
  if (pendingMgrRow === null) {
    box.classList.add('hide');
    q.placeholder = PH_STUDENT;
    return;
  }
  const stName = rowLabel(pendingMgrRow);
  $('step2Target').textContent = stName + ' (Dòng ' + (pendingMgrRow + 1) + ')';
  box.classList.remove('hide');
  q.placeholder = 'Đọc / gõ tên đơn vị/đầu mối cho ' + stName + '...';
}

$('skipMgrBtn').onclick = () => {
  pendingMgrRow = null;
  updateStep2UI();
  $('q').value = '';
  setLiveBanner('idle', 'Đã bỏ qua gán quản lý — mời đọc thí sinh tiếp theo.');
  resumeMic(250)();
};

function scheduleHandsFreeMic(delayMs = 220) {
  clearTimeout(handsFreeTimer);
  if (manualStopMic) return;
  handsFreeTimer = setTimeout(() => {
    if (!manualStopMic && !rec) startMicOnce();
  }, delayMs);
}

function assignManagerToRow(rowIdx, mgrName, speakFeedback, skipUndo = false) {
  const clean = str(mgrName);
  if (!clean) return;
  if (!skipUndo) pushUndo('Gán quản lý ' + clean);
  rowManagers[rowIdx] = clean;
  addQuickManager(clean, true);

  if (pendingMgrRow === rowIdx) pendingMgrRow = null;
  updateStep2UI();
  $('q').value = '';
  save(); render(); renderQuickManagers();
  updateSpotlight(rowIdx);
  animateManagerForRow(rowIdx, clean);
  showResult('ok', 'Đã tô & gán tên đơn vị/đầu mối', rowLabel(rowIdx) + '  →  ' + clean);
  if (speakFeedback) notifyFeedback('mgr', 'Đã ghi tên đơn vị/đầu mối ' + clean, resumeMic(200));
}

// === TÌM & TÔ THÍ SINH ===
function addLog(name, ok) { log.unshift({ name, ok }); if (log.length > 500) log.pop(); }
function addMissing(name) { if (!missing.some(m => N(m) === N(name))) missing.push(name); }

function unmarkRow(rowIdx) {
  pushUndo('Bỏ tô màu dòng ' + (rowIdx + 1));
  foundRows.delete(rowIdx);
  if (pendingMgrRow === rowIdx) { pendingMgrRow = null; updateStep2UI(); }
  save(); render(); updateLiveHighlights();
  if (lastSpotlightRow === rowIdx) updateSpotlight(rowIdx);
  setLiveBanner('idle', 'Đã bỏ tô màu: ' + rowLabel(rowIdx));
}

function splitStudentAndManager(raw) {
  if (!mgrOn) return { student: raw.trim(), inlineMgr: '' };
  const m1 = raw.match(/^(.+?)\s*(?:-|–|\/|\|)\s*(.+)$/);
  if (m1) return { student: m1[1].trim(), inlineMgr: m1[2].trim() };
  const m2 = raw.match(/^(.+?)\s+(?:tên đơn vị|đầu mối)\s+(.+)$/i);
  if (m2) return { student: m2[1].trim(), inlineMgr: m2[2].trim() };
  return { student: raw.trim(), inlineMgr: '' };
}

function checkOrAssignFromSpeech(alts) {
  if (!alts || !alts.length) return;
  if (pendingMgrRow !== null) {
    const skipAlt = alts.find(a => ['bo qua', 'huy', 'khong co'].includes(N(a)));
    checkOrAssign(skipAlt || alts[0], true);
    return;
  }
  // Ưu tiên phương án khớp chính xác
  for (const alt of alts) {
    const n = N(splitStudentAndManager(alt).student);
    if (n && nameEntries.some(e => e.norm === n)) {
      $('q').value = alt;
      checkOrAssign(alt, true);
      return;
    }
  }
  // Nếu không, chọn phương án giống nhất
  let bestAlt = alts[0], bestScore = -1;
  for (const alt of alts) {
    const n = N(splitStudentAndManager(alt).student);
    if (!n) continue;
    for (const e of nameEntries) {
      const sc = sim(n, e.norm);
      if (sc > bestScore) { bestScore = sc; bestAlt = alt; }
    }
  }
  $('q').value = bestAlt;
  checkOrAssign(bestAlt, true);
}

function checkOrAssign(raw, viaMic = false) {
  const text = str(raw);
  if (!text) return;

  if (pendingMgrRow !== null) {
    if (['bo qua', 'huy', 'khong co'].includes(N(text))) {
      $('skipMgrBtn').click();
      return;
    }
    assignManagerToRow(pendingMgrRow, text, true);
    return;
  }

  if (!nameEntries.length) { $('msg').textContent = 'Hãy import danh sách trước.'; return; }
  $('msg').textContent = '';

  // Nhiều tên một câu -> AI tách; lỗi thì quay về dò thường
  if (window.aiShouldBatch && aiShouldBatch(text)) {
    aiMatch(text, viaMic, () => localMatch(text, viaMic, false));
    return;
  }
  localMatch(text, viaMic, true);
}

function localMatch(text, viaMic, allowAI) {
  const { student, inlineMgr } = splitStudentAndManager(text);
  const n = N(student);
  if (!n) return;

  const exactMatches = nameEntries.filter(e => e.norm === n);
  if (exactMatches.length === 1) {
    completeStudentMatch(exactMatches[0].rowIdx, inlineMgr, viaMic);
    return;
  }

  // Trùng tên: hiện hộp chọn kèm Ngày sinh, CCCD, Nơi cư trú
  if (exactMatches.length > 1) {
    const btns = exactMatches.map(e => {
      const metaText = buildRowMetaSummary(e.rowIdx);
      return [
        'Dòng ' + (e.rowIdx + 1) + ': ' + e.name + (metaText ? (' · ' + metaText) : '') + (foundRows.has(e.rowIdx) ? ' [Đã tô]' : ''),
        () => completeStudentMatch(e.rowIdx, inlineMgr, viaMic)
      ];
    });
    btns.push(['Không phải ai trong số này → thêm vào thiếu', () => markMissing(student)]);
    notifyFeedback('warn', 'Có ' + exactMatches.length + ' hồ sơ trùng tên, vui lòng chọn đúng người');
    showResult('wa', 'Có ' + exactMatches.length + ' hồ sơ trùng tên “' + exactMatches[0].name + '”', 'Kiểm tra Ngày sinh / CCCD bên dưới để chọn đúng người:', btns);
    return;
  }

  // Không khớp chính xác -> nhờ AI sửa lỗi nghe nhầm (nếu bật)
  if (allowAI && window.aiEnabled && aiEnabled()) {
    aiMatch(text, viaMic, () => localMatch(text, viaMic, false));
    return;
  }

  const cand = nameEntries
    .map(e => [sim(n, e.norm), e])
    .filter(x => x[0] >= 0.68)
    .sort((a, b) => b[0] - a[0])
    .slice(0, 4);

  if (cand.length) {
    const btns = cand.map(([sc, e]) => {
      const metaText = buildRowMetaSummary(e.rowIdx);
      return [
        e.name + ' (Dòng ' + (e.rowIdx + 1) + ' · ' + Math.round(sc * 100) + '%' + (metaText ? (' · ' + metaText) : '') + ')',
        () => completeStudentMatch(e.rowIdx, inlineMgr, viaMic)
      ];
    });
    btns.push(['Không phải ai trong số này → thêm vào thiếu', () => markMissing(student)]);
    notifyFeedback('warn', 'Gần giống, bạn xác nhận giúp');
    showResult('wa', 'Gần giống, bạn xác nhận giúp', 'Nghe / nhận được: “' + student + '”', btns);
    return;
  }

  markMissing(student);
}

function completeStudentMatch(rowIdx, inlineMgr, viaMic) {
  const entry = getEntry(rowIdx);
  if (!entry) return;
  pushUndo('Tô màu ' + entry.name + ' (Dòng ' + (rowIdx + 1) + ')');
  foundRows.add(rowIdx);
  addLog(entry.name, true);
  missing = missing.filter(m => N(m) !== entry.norm);
  $('q').value = '';
  save(); render();

  updateSpotlight(rowIdx);
  animatePaintForRow(rowIdx);
  if (!mgrOn) {
    const mt = buildRowMetaSummary(rowIdx);
    showResult('ok', 'CÓ: ' + entry.name + (mt ? (' (' + mt + ')') : ''), 'Đã tô vàng Dòng ' + (rowIdx + 1));
    setLiveBanner('done', 'Đã tô ' + entry.name + ' (Dòng ' + (rowIdx + 1) + ').');
    notifyFeedback('ok', 'Có rồi', resumeMic(200));
    return;
  }
  if (inlineMgr) {
    assignManagerToRow(rowIdx, inlineMgr, false, true);
    notifyFeedback('mgr', 'Có rồi, đã ghi tên đơn vị/đầu mối ' + inlineMgr, resumeMic(200));
    return;
  }

  const pinVal = pinnedManager.trim() || $('pinnedMgrInput').value.trim();
  if (autoPin && pinVal) {
    assignManagerToRow(rowIdx, pinVal, false, true);
    notifyFeedback('mgr', 'Có rồi, ' + pinVal, resumeMic(200));
    return;
  }

  pendingMgrRow = rowIdx;
  updateStep2UI();
  const metaText = buildRowMetaSummary(rowIdx);
  showResult('ok', 'CÓ: ' + entry.name + (metaText ? (' (' + metaText + ')') : ''), 'Mời đọc hoặc chọn tên Người quản lý cho hồ sơ Dòng ' + (rowIdx + 1));
  setLiveBanner('waiting-mgr', 'Đã tô ' + entry.name + ' (Dòng ' + (rowIdx + 1) + ') — Đang chờ tên Người quản lý...');

  notifyFeedback('ok', 'Có rồi. Mời đọc tên người quản lý', () => {
    if ((handsFree || (viaMic && autoMicStep2)) && !manualStopMic && pendingMgrRow === rowIdx) {
      scheduleHandsFreeMic(200);
    }
  });
}

function markMissing(q) {
  pushUndo('Thêm vào DS thiếu: ' + q);
  addMissing(q); addLog(q, false);
  $('q').value = ''; save(); render();
  showResult('no', 'KHÔNG CÓ', 'Đã thêm “' + q + '” vào danh sách thiếu');
  notifyFeedback('miss', 'Dạ Không có', resumeMic(250));
}

// === RENDER DANH SÁCH ===
function render() {
  $('sList').textContent = nameEntries.length;
  $('sOk').textContent = countFound();
  $('sMgr').textContent = nameEntries.filter(e => str(rowManagers[e.rowIdx])).length;
  $('sMiss').textContent = missing.length;

  const ml = $('missList'); ml.innerHTML = '';
  missing.forEach((m, i) => {
    const li = document.createElement('li');
    const x = document.createElement('button'); x.className = 'x'; x.textContent = 'Xóa';
    x.onclick = () => { pushUndo('Xóa tên thiếu: ' + m); missing.splice(i, 1); save(); render(); };
    li.append(chip('', (i + 1) + '. ' + m), x); ml.appendChild(li);
  });
  $('missEmpty').classList.toggle('hide', missing.length > 0);

  const ll = $('logList'); ll.innerHTML = '';
  log.slice(0, 30).forEach(l => {
    const li = document.createElement('li');
    li.append(chip('', l.name), chip('tag ' + (l.ok ? 'ok' : 'no'), l.ok ? 'Có' : 'Thiếu'));
    ll.appendChild(li);
  });
  $('logEmpty').classList.toggle('hide', log.length > 0);

  updateProgressBar();
}

function updateProgressBar() {
  const total = nameEntries.length;
  const doneCount = total ? countFound() : 0;
  const pct = total ? Math.round((doneCount / total) * 100) : 0;
  $('liveProgressBar').style.width = pct + '%';
  $('liveProgressText').textContent = doneCount + ' / ' + total + ' (' + pct + '%)';
  $('liveCountHint').textContent = rows.length ? (rows.length + ' dòng · Tên ở Cột ' + colLetter(+$('col').value || 0)) : 'Chưa có bảng';
}

// === BẢNG LIVE ===
function setLiveBanner(state, text) {
  const b = $('liveBanner'), dot = $('liveDot'), badge = $('livePaintBadge');
  b.classList.remove('painting', 'done', 'waiting-mgr');
  dot.classList.remove('busy');
  badge.classList.add('hide');
  $('liveBannerText').textContent = text;
  if (state === 'painting' || state === 'waiting-mgr') {
    b.classList.add(state);
    dot.classList.add('busy');
    badge.textContent = state === 'painting' ? 'ĐANG TÔ' : 'CHỜ QUẢN LÝ';
    badge.classList.remove('hide');
  } else if (state === 'done') {
    b.classList.add('done');
  }
}

function editManagerCell(r, cellVal) {
  const next = prompt('Nhập tên Người quản lý cho "' + cellVal + '" (để trống để xóa):', rowManagers[r] || '');
  if (next === null) return;
  if (next.trim() === '') {
    pushUndo('Xóa quản lý dòng ' + (r + 1));
    delete rowManagers[r];
    if (lastSpotlightRow === r) updateSpotlight(r);
    save(); render(); updateLiveHighlights(); renderQuickManagers();
  } else {
    assignManagerToRow(r, next.trim(), false);
  }
}

function renderLiveTable() {
  const table = $('excelTable'), empty = $('excelEmpty');
  if (!rows || !rows.length) {
    table.classList.add('hide'); empty.classList.remove('hide');
    updateProgressBar(); return;
  }
  empty.classList.add('hide'); table.classList.remove('hide');

  const col = +$('col').value || 0;
  const h = +$('hdrCount').value || 0;
  const { dataCols, mgrCol, hasExistingMgrCol } = getColumnLayout();
  const totalCols = hasExistingMgrCol ? dataCols : (dataCols + 1);
  const searchQ = N($('liveSearch').value);

  const frag = document.createDocumentFragment();

  const thead = document.createElement('thead');
  const htr = document.createElement('tr');
  const corner = document.createElement('th'); corner.className = 'corner'; corner.textContent = '#';
  htr.appendChild(corner);
  for (let c = 0; c < totalCols; c++) {
    const th = document.createElement('th');
    if (c === mgrCol) {
      th.textContent = colLetter(c) + ' – Người quản lý';
      th.classList.add('col-mgr');
    } else {
      th.textContent = colLetter(c);
      if (c === col) th.classList.add('col-selected');
    }
    htr.appendChild(th);
  }
  thead.appendChild(htr);
  frag.appendChild(thead);

  const tbody = document.createElement('tbody');
  let visibleCount = 0;

  for (let r = 0; r < rows.length; r++) {
    const row = rows[r] || [];
    const isHdrRow = r < h;
    const cellVal = str(row[col]);
    const mgrVal = str(rowManagers[r]);
    const isFound = !isHdrRow && foundRows.has(r);

    if (!isHdrRow) {
      if (liveFilter === 'found' && !isFound) continue;
      if (liveFilter === 'unfound' && (isFound || !cellVal)) continue;
      if (searchQ && !(row.some(v => N(v).includes(searchQ)) || N(mgrVal).includes(searchQ))) continue;
    }

    visibleCount++;
    const tr = document.createElement('tr');
    tr.dataset.rowIdx = String(r);
    if (isHdrRow) tr.classList.add('is-header-row');
    if (isFound) tr.classList.add('row-found');

    const rth = document.createElement('th'); rth.className = 'row-num'; rth.textContent = String(r + 1);
    tr.appendChild(rth);

    for (let c = 0; c < totalCols; c++) {
      const td = document.createElement('td');

      if (c === mgrCol) {
        if (isHdrRow) {
          td.textContent = (r === 0) ? (str(row[c]) || 'Người quản lý') : '';
        } else {
          td.classList.add('is-mgr-col');
          td.dataset.rowIdx = String(r);
          td.textContent = mgrVal || (cellVal ? '+ Chọn / nhập QL' : '');
          if (!mgrVal) td.style.opacity = cellVal ? '0.55' : '0.2';
          else td.classList.add('has-mgr');
          if (mgrPaintingRows.has(r)) {
            td.classList.add('is-mgr-painting');
            td.appendChild(chip('mgr-chip-inline', 'Đang điền'));
          }
          if (cellVal) {
            td.title = 'Bấm để sửa hoặc gán người quản lý cho ' + cellVal;
            td.onclick = () => editManagerCell(r, cellVal);
          }
        }
        tr.appendChild(td);
        continue;
      }

      const val = String(row[c] ?? '');
      td.textContent = val;
      td.title = val;
      if (c === col && !isHdrRow) {
        td.classList.add('is-name-col');
        td.dataset.rowIdx = String(r);
        if (isFound) {
          td.classList.add('is-found');
          td.appendChild(chip('done-chip', '✓'));
        }
        if (paintingRows.has(r)) {
          td.classList.add('is-painting');
          td.appendChild(chip('paint-chip', 'Đang tô'));
        }
        if (cellVal) {
          td.onclick = () => {
            if (foundRows.has(r)) unmarkRow(r);
            else completeStudentMatch(r, '', false);
          };
        }
      }
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }

  if (visibleCount === 0) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = totalCols + 1;
    td.style.textAlign = 'center'; td.style.padding = '24px';
    td.className = 'mut';
    td.textContent = 'Không có dòng nào phù hợp bộ lọc hiện tại.';
    tr.appendChild(td); tbody.appendChild(tr);
  }

  frag.appendChild(tbody);
  table.innerHTML = '';
  table.appendChild(frag);
  updateProgressBar();
}

function updateLiveHighlights() {
  if (liveFilter !== 'all') { renderLiveTable(); return; }
  const table = $('excelTable');
  if (table.classList.contains('hide')) return;

  table.querySelectorAll('tbody tr').forEach(tr => {
    if (tr.classList.contains('is-header-row')) return;
    const r = Number(tr.dataset.rowIdx);
    const td = tr.querySelector('td.is-name-col');
    const mtd = tr.querySelector('td.is-mgr-col');
    const isFound = foundRows.has(r);
    const isPainting = paintingRows.has(r);

    tr.classList.toggle('row-found', isFound);

    if (td) {
      td.classList.toggle('is-found', isFound);
      td.classList.toggle('is-painting', isPainting);
      td.querySelectorAll('.done-chip,.paint-chip').forEach(el => el.remove());
      if (isPainting) td.appendChild(chip('paint-chip', 'Đang tô'));
      else if (isFound) td.appendChild(chip('done-chip', '✓'));
    }

    if (mtd) {
      const mgrVal = str(rowManagers[r]);
      const hasEntry = Boolean(getEntry(r));
      mtd.textContent = mgrVal || (hasEntry ? '+ Chọn / nhập QL' : '');
      mtd.style.opacity = mgrVal ? '1' : (hasEntry ? '0.55' : '0.2');
      mtd.classList.toggle('has-mgr', Boolean(mgrVal));
      const painting = mgrPaintingRows.has(r);
      mtd.classList.toggle('is-mgr-painting', painting);
      if (painting) mtd.appendChild(chip('mgr-chip-inline', 'Đang điền'));
    }
  });
  updateProgressBar();
}

function scrollToCell(sel) {
  const cell = $('excelTable').querySelector(sel);
  if (cell) cell.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
}

function animatePaintForRow(rowIdx) {
  paintingRows.clear();
  paintingRows.add(rowIdx);
  updateLiveHighlights();
  scrollToCell('td.is-name-col[data-row-idx="' + rowIdx + '"]');

  clearTimeout(paintTimer);
  paintTimer = setTimeout(() => {
    paintingRows.delete(rowIdx);
    updateLiveHighlights();
  }, 1400);
}

function animateManagerForRow(rowIdx, mgrName) {
  mgrPaintingRows.clear();
  mgrPaintingRows.add(rowIdx);
  updateLiveHighlights();
  setLiveBanner('done', 'Đã tô ' + rowLabel(rowIdx) + ' & điền Người quản lý: ' + mgrName);
  scrollToCell('td.is-mgr-col[data-row-idx="' + rowIdx + '"]');

  clearTimeout(mgrPaintTimer);
  clearTimeout(bannerTimer);
  mgrPaintTimer = setTimeout(() => {
    mgrPaintingRows.delete(rowIdx);
    updateLiveHighlights();
    bannerTimer = setTimeout(() => {
      if (pendingMgrRow === null) setLiveBanner('idle', 'Sẵn sàng — đọc tên thí sinh tiếp theo hoặc bấm trực tiếp vào bảng.');
    }, 2500);
  }, 1400);
}

document.querySelectorAll('.seg button').forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll('.seg button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    liveFilter = btn.dataset.filter;
    renderLiveTable();
  };
});
$('liveSearch').addEventListener('input', renderLiveTable);

const submitQuery = () => { ensureAudioCtx(); checkOrAssign($('q').value, false); };
$('go').onclick = submitQuery;
$('q').addEventListener('keydown', e => { if (e.key === 'Enter') submitQuery(); });

$('reset').onclick = () => {
  if (!confirm('Xóa toàn bộ trạng thái tô màu, người quản lý đã gán, danh sách thiếu và lịch sử? Danh sách gốc vẫn giữ.')) return;
  missing = []; log = []; foundRows.clear(); rowManagers = {}; undoStack = [];
  pendingMgrRow = null; lastSpotlightRow = null; paintingRows.clear(); mgrPaintingRows.clear();
  $('result').innerHTML = '';
  updateUndoBtn(); updateSpotlight(null);
  updateStep2UI(); save(); render(); renderLiveTable(); renderQuickManagers();
  setLiveBanner('idle', 'Đã làm mới trạng thái tô màu và người quản lý.');
};

// === XUẤT FILE ===
function downloadBlob(buf, filename, successMsg) {
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([buf], { type: 'application/octet-stream' }));
    a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    $('msg').textContent = successMsg;
  } catch (err) {
    $('msg').textContent = 'Không lưu được file.';
  }
}

const cellStyle = (rgb, extra = {}) => ({
  fill: { fgColor: { rgb } },
  font: { color: { rgb: '000000' }, bold: true },
  alignment: { vertical: 'center' },
  ...extra
});

function exportHighlightedExcel() {
  alert('Tính năng Xuất Excel bảng đối chiếu chỉ có ở bản Pro. Vui lòng liên hệ để nâng cấp!');
  if (!rows || !rows.length) {
    $('msg').textContent = 'Chưa có danh sách gốc để xuất.'; return;
  }
  const col = +$('col').value || 0;
  const h = +$('hdrCount').value || 0;
  const { dataCols, mgrCol, hasExistingMgrCol } = getColumnLayout();

  const outRows = rows.map((r, idx) => {
    const copy = Array.isArray(r) ? r.slice() : [];
    while (copy.length <= mgrCol) copy.push('');
    if (idx === 0 && !hasExistingMgrCol) copy[mgrCol] = 'Tên Đơn Vị/Đầu Mối';
    else if (idx >= h && rowManagers[idx]) copy[mgrCol] = rowManagers[idx];
    return copy;
  });
  const DEMO_LIMIT = 5;
  if (outRows.length > h + DEMO_LIMIT) {
    outRows.length = h + DEMO_LIMIT; // Cắt trực tiếp giữ lại tiêu đề + 5 dòng đầu (không lỗi const)
    const noteRow = Array(mgrCol + 1).fill('');
    noteRow[col] = '--- BẢN DEMO: Vui lòng nâng cấp bản Pro để xuất đầy đủ danh sách ---';
    outRows.push(noteRow);
  }

  const ws = XLSX.utils.aoa_to_sheet(outRows);

  if (outRows.length && !hasExistingMgrCol) {
    const hdrRef = XLSX.utils.encode_cell({ r: 0, c: mgrCol });
    if (ws[hdrRef]) {
      ws[hdrRef].s = {
        fill: { fgColor: { rgb: 'D9F2EE' } },
        font: { color: { rgb: '0F5132' }, bold: true },
        alignment: { vertical: 'center', horizontal: 'center' }
      };
    }
  }

  for (let r = h; r < outRows.length; r++) {
    const val = outRows[r][col];
    if (val && foundRows.has(r)) {
      const ref = XLSX.utils.encode_cell({ r, c: col });
      if (!ws[ref]) ws[ref] = { t: 's', v: val };
      ws[ref].s = cellStyle('FFFF00');
    }
    if (rowManagers[r]) {
      const ref = XLSX.utils.encode_cell({ r, c: mgrCol });
      if (!ws[ref]) ws[ref] = { t: 's', v: rowManagers[r] };
      ws[ref].s = cellStyle('E6F4F1');
    }
  }

  ws['!cols'] = Array.from({ length: Math.max(dataCols, mgrCol + 1) }, (_, cIdx) => {
    let maxLen = cIdx === mgrCol ? 18 : 10;
    outRows.forEach(r => { const len = String(r[cIdx] || '').length; if (len > maxLen) maxLen = len; });
    return { wch: Math.min(maxLen + 4, 42) };
  });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Danh sách đã dò');
  downloadBlob(XLSX.write(wb, { bookType: 'xlsx', type: 'array' }), 'danh-sach-da-do.xlsx', 'Đã xuất file danh sách gốc có bôi vàng và cột tên đơn vị/đầu mối.');
}
// Gắn sự kiện an toàn: nút nào bị xóa khỏi HTML thì bỏ qua, không làm hỏng cả trang
const onClick = (id, fn) => { const el = $(id); if (el) el.onclick = fn; };
onClick('expChecked', exportHighlightedExcel);
onClick('liveExpBtn', exportHighlightedExcel);

onClick('exp', () => {
  if (!missing.length) { $('msg').textContent = 'Chưa có tên thiếu để xuất.'; return; }
  const ws = XLSX.utils.aoa_to_sheet([['STT', 'Họ tên'], ...missing.map((m, i) => [i + 1, m])]);
  ws['!cols'] = [{ wch: 6 }, { wch: 36 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Thiếu');
  downloadBlob(XLSX.write(wb, { bookType: 'xlsx', type: 'array' }), 'ten-thieu.xlsx', 'Đã xuất file danh sách thiếu.');
});

// === MICROPHONE ===
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;

function startMicOnce() {
  if (!SR || rec) return;
  ensureAudioCtx();
  manualStopMic = false;
  const cur = new SR();
  rec = cur;
  cur.lang = 'vi-VN'; cur.interimResults = false; cur.maxAlternatives = 5;
  const release = () => { if (rec === cur) { rec = null; setMic(false); } };

  cur.onstart = () => {
    if (rec !== cur) return;
    setMic(true);
    $('msg').textContent = pendingMgrRow !== null
      ? 'Đang nghe… hãy đọc tên Tên Đơn Vị/Đầu Mối.'
      : 'Đang nghe… hãy đọc tên thí sinh.';
  };
  cur.onresult = e => {
    const alts = [];
    const res0 = e.results[0];
    for (let i = 0; i < res0.length; i++) {
      const tr = str(res0[i].transcript);
      if (tr && !alts.includes(tr)) alts.push(tr);
    }
    release();
    if (alts.length) checkOrAssignFromSpeech(alts);
  };
  cur.onerror = e => {
    release();
    const c = e.error || 'unknown';
    if (c === 'not-allowed' || c === 'service-not-allowed') {
      let framed = false; try { framed = window.self !== window.top; } catch (x) { framed = true; }
      $('handsFreeChk').checked = false; handsFree = false; save();
      $('msg').textContent = framed
        ? 'Micro bị chặn (' + c + '). Trang đang chạy trong khung nhúng.'
        : 'Micro bị chặn (' + c + '). Bấm ổ khóa cạnh thanh địa chỉ, bật Micro rồi tải lại trang.';
    } else if (c === 'no-speech') {
      if (handsFree && !manualStopMic) {
        $('msg').textContent = 'Chưa nghe rõ, đang mở lại micro (Chế độ rảnh tay)...';
        scheduleHandsFreeMic(350);
      } else {
        $('msg').textContent = 'Không nghe thấy tiếng, thử lại gần micro hơn.';
      }
    } else if (c !== 'aborted') {
      $('msg').textContent = 'Lỗi micro (' + c + '), thử lại hoặc gõ tên.';
      if (handsFree && !manualStopMic) scheduleHandsFreeMic(700);
    }
  };
  cur.onend = release;
  try { cur.start(); } catch (e) { release(); }
}

if (!SR) {
  $('mic').classList.add('hide');
  $('handsFreeChk').closest('label').classList.add('hide');
} else {
  $('mic').onclick = () => {
    ensureAudioCtx();
    if (rec) {
      manualStopMic = true;
      clearTimeout(handsFreeTimer);
      rec.stop();
      return;
    }
    startMicOnce();
  };
}

// === KHỞI TẠO ===
load(); syncMgrUI(); updatePinUI(); updateStep2UI(); updateUndoBtn(); render(); renderLiveTable(); renderQuickManagers(); loadVoices();