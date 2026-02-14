const MOODS = [
  { emoji: '😊', label: 'Happy' },
  { emoji: '😌', label: 'Calm' },
  { emoji: '😐', label: 'Neutral' },
  { emoji: '😔', label: 'Sad' },
  { emoji: '😤', label: 'Frustrated' },
  { emoji: '🥰', label: 'Loved' },
  { emoji: '😴', label: 'Tired' },
  { emoji: '🤩', label: 'Excited' },
];

let entries = [];
let selectedMood = null;
let filterMood = null;
let editingId = null;

// ── Storage ────────────────────────────────────────────────────────────
async function loadEntries() {
  try {
    const r = await window.storage.get('diary-entries');
    entries = r ? JSON.parse(r.value) : [];
  } catch { entries = []; }
}

async function saveEntries() {
  try { await window.storage.set('diary-entries', JSON.stringify(entries)); } catch(e) { console.error(e); }
}

// ── Init ───────────────────────────────────────────────────────────────
async function init() {
  await loadEntries();
  renderMoodSelector();
  renderMoodFilter();
  updateDate();
  updateStats();
  renderEntries();
  document.getElementById('entryBody').addEventListener('input', updateWordCount);
}

function updateDate() {
  const now = new Date();
  const opts = { weekday:'long', year:'numeric', month:'long', day:'numeric' };
  document.getElementById('currentDate').textContent = now.toLocaleDateString('en-US', opts);
}

// ── Mood ───────────────────────────────────────────────────────────────
function renderMoodSelector() {
  const el = document.getElementById('moodSelector');
  el.innerHTML = MOODS.map(m => `
    <button class="mood-btn" title="${m.label}" onclick="selectMood('${m.emoji}')" id="mood-${m.emoji}">${m.emoji}</button>
  `).join('');
}

function selectMood(emoji) {
  if (selectedMood === emoji) { selectedMood = null; }
  else { selectedMood = emoji; }
  document.querySelectorAll('.mood-btn').forEach(b => b.classList.remove('selected'));
  if (selectedMood) document.getElementById('mood-' + selectedMood)?.classList.add('selected');
}

function renderMoodFilter() {
  const el = document.getElementById('moodFilter');
  const usedMoods = [...new Set(entries.map(e => e.mood).filter(Boolean))];
  if (!usedMoods.length) { el.innerHTML = ''; return; }
  el.innerHTML = `<span class="filter-label">Filter:</span>` +
    usedMoods.map(m => `<button class="mood-filter-btn ${filterMood===m?'active':''}" onclick="setMoodFilter('${m}')" title="${MOODS.find(x=>x.emoji===m)?.label||m}">${m}</button>`).join('') +
    `<button class="mood-filter-btn clear-btn" onclick="setMoodFilter(null)">All</button>`;
}

function setMoodFilter(m) { filterMood = m; renderMoodFilter(); renderEntries(); }

// ── Stats ──────────────────────────────────────────────────────────────
function updateStats() {
  const streak = computeStreak();
  const total = entries.length;
  const thisWeek = entries.filter(e => {
    const d = new Date(e.date);
    const now = new Date();
    const weekAgo = new Date(now); weekAgo.setDate(now.getDate() - 7);
    return d >= weekAgo;
  }).length;

  const bar = document.getElementById('statsBar');
  bar.innerHTML = [
    { icon:'🔥', label:'Day Streak', val: streak },
    { icon:'📝', label:'Total Entries', val: total },
    { icon:'📅', label:'This Week', val: thisWeek },
  ].map(s => `<div class="stat-pill"><span class="icon">${s.icon}</span><strong>${s.val}</strong> ${s.label}</div>`).join('');
}

function computeStreak() {
  if (!entries.length) return 0;
  const dates = [...new Set(entries.map(e => e.date.slice(0,10)))].sort().reverse();
  const today = new Date().toISOString().slice(0,10);
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0,10);
  if (dates[0] !== today && dates[0] !== yesterday) return 0;
  let streak = 1;
  for (let i = 1; i < dates.length; i++) {
    const prev = new Date(dates[i-1]);
    const curr = new Date(dates[i]);
    const diff = (prev - curr) / 86400000;
    if (diff === 1) streak++;
    else break;
  }
  return streak;
}

// ── Editor ─────────────────────────────────────────────────────────────
function updateWordCount() {
  const words = document.getElementById('entryBody').value.trim().split(/\s+/).filter(Boolean).length;
  document.getElementById('wordCount').textContent = words + ' word' + (words !== 1 ? 's' : '');
}

function clearEditor() {
  document.getElementById('entryTitle').value = '';
  document.getElementById('entryBody').value = '';
  selectedMood = null;
  editingId = null;
  document.querySelectorAll('.mood-btn').forEach(b => b.classList.remove('selected'));
  updateWordCount();
}

async function saveEntry() {
  const title = document.getElementById('entryTitle').value.trim();
  const body = document.getElementById('entryBody').value.trim();
  if (!body) { showToast('Write something first ✏️'); return; }

  if (editingId) {
    const idx = entries.findIndex(e => e.id === editingId);
    if (idx !== -1) {
      entries[idx] = { ...entries[idx], title: title || 'Untitled', body, mood: selectedMood, updatedAt: new Date().toISOString() };
    }
    editingId = null;
  } else {
    entries.unshift({
      id: Date.now().toString(),
      date: new Date().toISOString(),
      title: title || 'Untitled',
      body,
      mood: selectedMood,
    });
  }

  await saveEntries();
  clearEditor();
  updateStats();
  renderMoodFilter();
  renderEntries();
  showToast('Entry saved 🖊️');
}

// ── Entries List ───────────────────────────────────────────────────────
function renderEntries() {
  const q = document.getElementById('searchInput').value.toLowerCase();
  let filtered = entries;
  if (q) filtered = filtered.filter(e => e.title.toLowerCase().includes(q) || e.body.toLowerCase().includes(q));
  if (filterMood) filtered = filtered.filter(e => e.mood === filterMood);

  const el = document.getElementById('entriesList');
  if (!filtered.length) {
    el.innerHTML = `<div class="empty"><div class="empty-icon">📭</div>${entries.length ? 'No entries match your search.' : 'No entries yet.<br/>Start writing!'}</div>`;
    return;
  }

  el.innerHTML = filtered.map(e => {
    const date = new Date(e.date).toLocaleDateString('en-US', { month:'short', day:'numeric', year:'numeric' });
    const preview = e.body.substring(0, 80) + (e.body.length > 80 ? '…' : '');
    return `
      <div class="entry-card" onclick="viewEntry('${e.id}')">
        <div class="entry-card-top">
          <div>
            <div class="entry-card-title">${escHtml(e.title)}</div>
            <div class="entry-card-date">${date}${e.updatedAt ? ' · edited' : ''}</div>
          </div>
          <span class="entry-card-mood">${e.mood || ''}</span>
        </div>
        <div class="entry-card-preview">${escHtml(preview)}</div>
        <div class="entry-card-actions">
          <button class="icon-btn" onclick="editEntry('${e.id}', event)" title="Edit">✏️</button>
          <button class="icon-btn delete" onclick="deleteEntry('${e.id}', event)" title="Delete">🗑️</button>
        </div>
      </div>
    `;
  }).join('');
}

function viewEntry(id) {
  const e = entries.find(x => x.id === id);
  if (!e) return;
  document.getElementById('entries-list-view').style.display = 'none';
  const date = new Date(e.date).toLocaleDateString('en-US', { weekday:'long', year:'numeric', month:'long', day:'numeric' });
  const words = e.body.trim().split(/\s+/).filter(Boolean).length;
  document.getElementById('entry-detail-view').innerHTML = `
    <div class="entry-detail">
      <div class="detail-header">
        <button class="detail-back" onclick="backToList()">←</button>
        <div class="detail-title">${escHtml(e.title)}</div>
        <div class="detail-meta">
          ${e.mood ? `<span>${e.mood}</span>` : ''}
          <span>${date}</span>
          <span>${words} words</span>
        </div>
      </div>
      <div class="detail-body">${escHtml(e.body)}</div>
    </div>
  `;
  document.getElementById('entry-detail-view').style.display = 'block';
}

function backToList() {
  document.getElementById('entry-detail-view').style.display = 'none';
  document.getElementById('entries-list-view').style.display = 'block';
}

function editEntry(id, evt) {
  evt.stopPropagation();
  const e = entries.find(x => x.id === id);
  if (!e) return;
  switchTab('write');
  document.getElementById('entryTitle').value = e.title;
  document.getElementById('entryBody').value = e.body;
  selectedMood = e.mood || null;
  editingId = id;
  document.querySelectorAll('.mood-btn').forEach(b => b.classList.remove('selected'));
  if (selectedMood) document.getElementById('mood-' + selectedMood)?.classList.add('selected');
  updateWordCount();
  showToast('Editing entry — save when done 📝');
}

async function deleteEntry(id, evt) {
  evt.stopPropagation();
  if (!confirm('Delete this entry? This cannot be undone.')) return;
  entries = entries.filter(e => e.id !== id);
  await saveEntries();
  updateStats();
  renderMoodFilter();
  renderEntries();
  showToast('Entry deleted 🗑️');
}

// ── Tabs ───────────────────────────────────────────────────────────────
function switchTab(tab) {
  document.getElementById('view-write').style.display = tab === 'write' ? 'block' : 'none';
  document.getElementById('view-entries').style.display = tab === 'entries' ? 'block' : 'none';
  document.getElementById('tab-write').className = 'tab' + (tab === 'write' ? ' active' : '');
  document.getElementById('tab-entries').className = 'tab' + (tab === 'entries' ? ' active' : '');
  if (tab === 'entries') { backToList(); renderEntries(); renderMoodFilter(); }
}

// ── Toast ──────────────────────────────────────────────────────────────
let toastTimer;
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
}

// ── Util ───────────────────────────────────────────────────────────────
function escHtml(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

init();