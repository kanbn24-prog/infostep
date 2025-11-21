/* app.js — исправленная версия с локализацией и защитой ошибок */
const DATA_URL = 'offline-data.json';

const packsListEl = document.getElementById('packsList');
const searchInput = document.getElementById('searchInput');
const btnSync = document.getElementById('btnSync');
const articleSection = document.getElementById('articleSection');
const packsSection = document.getElementById('packsSection');
const articleTitle = document.getElementById('articleTitle');
const articleContent = document.getElementById('articleContent');
const backBtn = document.getElementById('backBtn');
const langSelect = document.getElementById('langSelect');

let DATA = { packs: [] };
let cachedPacks = {}; // id -> array of articles
let DICT = {}; // localization dictionary
let CURRENT_LANG = localStorage.getItem('infostep_lang') || 'ru';

/* ---- localization loader ---- */
async function loadLocale(lang) {
  try {
    const res = await fetch(`lang/${lang}.json`);
    if (!res.ok) throw new Error('Locale fetch error');
    DICT = await res.json();
  } catch (e) {
    console.warn('Не удалось загрузить язык', lang, e);
    if (lang !== 'ru') return loadLocale('ru');
    DICT = {};
  }
  applyLocale();
}

function t(key) {
  return DICT[key] || key;
}

function applyLocale() {
  if (document.getElementById('appTitle')) document.getElementById('appTitle').textContent = t('app.title');
  if (document.getElementById('subtitle')) document.getElementById('subtitle').textContent = t('app.subtitle');
  if (document.getElementById('searchInput')) document.getElementById('searchInput').placeholder = t('ui.search_placeholder');
  if (document.getElementById('btnSync')) document.getElementById('btnSync').textContent = t('ui.update_button');
  if (document.getElementById('packsHeader')) document.getElementById('packsHeader').textContent = t('ui.packs_header');
  if (document.getElementById('howHeader')) document.getElementById('howHeader').textContent = t('ui.how_header');
  if (document.getElementById('how1')) document.getElementById('how1').textContent = t('ui.how_1');
  if (document.getElementById('how2')) document.getElementById('how2').textContent = t('ui.how_2');
  if (document.getElementById('how3')) document.getElementById('how3').textContent = t('ui.how_3');
  if (document.getElementById('footerText')) document.getElementById('footerText').textContent = t('ui.footer');
}

/* ---- loading offline-data.json ---- */
async function loadData() {
  try {
    const res = await fetch(DATA_URL);
    if (res.ok) DATA = await res.json();
    else throw new Error('offline-data fetch not ok');
  } catch (e) {
    console.warn('Не удалось загрузить remote data, пробуем из кэша', e);
    try {
      const cache = await caches.open('infostep-data');
      const match = await cache.match(DATA_URL);
      if (match) DATA = await match.json();
    } catch (err) {
      console.warn('Ошибка чтения JSON из кэша', err);
    }
  }
}

/* ---- render packs ---- */
function getLocalizedString(value) {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object') {
    return value[CURRENT_LANG] || value['ru'] || Object.values(value)[0] || '';
  }
  return String(value);
}

function renderPacks(filter = '') {
  packsListEl.innerHTML = '';
  if (!DATA.packs) DATA.packs = [];
  DATA.packs.forEach(pack => {
    const title = getLocalizedString(pack.title);
    const description = getLocalizedString(pack.description);
    if (filter && !title.toLowerCase().includes(filter.toLowerCase()) && !description.toLowerCase().includes(filter.toLowerCase())) return;
    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = `
      <h4>${escapeHtml(title)}</h4>
      <p>${escapeHtml(description)}</p>
      <div class="actions">
        <button class="btn btn-primary" data-pack="${escapeHtml(pack.id)}" data-act="download">${escapeHtml(t('ui.download'))}</button>
        <button class="btn btn-ghost" data-pack="${escapeHtml(pack.id)}" data-act="view">${escapeHtml(t('ui.view'))}</button>
      </div>
    `;
    packsListEl.appendChild(card);
  });
}

/* ---- download / view pack ---- */
async function downloadPack(id) {
  const pack = DATA.packs.find(p => p.id === id);
  if (!pack) return alert(t('errors.pack_not_found'));
  try {
    const res = await fetch(pack.url);
    if (!res.ok) throw new Error('Network response not ok');
    const articles = await res.json();
    cachedPacks[id] = (articles.articles || []).map(x => x);
    const cache = await caches.open('infostep-data');
    await cache.put(pack.url, new Response(JSON.stringify(articles)));
    alert(t('messages.pack_downloaded'));
  } catch (e) {
    console.error('Ошибка downloadPack', e);
    alert(t('errors.download_failed'));
  }
}

async function viewPack(id) {
  let articles = cachedPacks[id];
  const pack = DATA.packs.find(p => p.id === id);
  if (!pack) return alert(t('errors.pack_not_found'));
  if (!articles) {
    const cache = await caches.open('infostep-data');
    const match = await cache.match(pack.url);
    if (match) {
      try {
        const json = await match.json();
        articles = json.articles || [];
      } catch (err) { console.warn('Ошибка чтения пакета из кэша', err); }
    } else {
      try {
        const res = await fetch(pack.url);
        const json = await res.json();
        articles = json.articles || [];
      } catch (err) {
        console.warn('Невозможно получить пакет — нет сети и нет кэша', err);
        return alert(t('errors.open_offline'));
      }
    }
    cachedPacks[id] = articles;
  }
  showArticlesList(id, articles);
}

/* ---- show list and article ---- */
function showArticlesList(packId, articles) {
  articleSection.classList.remove('hidden');
  packsSection.classList.add('hidden');
  articleTitle.textContent = t('ui.pack_contents');
  articleContent.innerHTML = '';
  (articles || []).forEach(a => {
    const title = getLocalizedString(a.title);
    const excerpt = getLocalizedString(a.excerpt);
    const el = document.createElement('div'); el.className = 'card';
    el.style.marginBottom = '8px';
    el.innerHTML = ` 
      <h4>${escapeHtml(title)}</h4>
      <p>${escapeHtml(excerpt)}</p>
      <div class="actions">
        <button class="btn btn-primary" data-pack-id="${escapeHtml(packId)}" data-article-id="${escapeHtml(a.id)}">${escapeHtml(t('ui.open'))}</button>
      </div>`;
    articleContent.appendChild(el);
  });
}

function showArticleById(packId, articleId) {
  const articles = cachedPacks[packId] || [];
  const a = articles.find(x => x.id === articleId);
  if (!a) return alert(t('errors.article_not_found'));
  showArticle(a);
}

function showArticle(a) {
  const title = getLocalizedString(a.title);
  const content = getLocalizedString(a.content);
  articleTitle.textContent = title;
  articleContent.innerHTML = `<div class="card"><h4>${escapeHtml(title)}</h4><p>${escapeHtml(content)}</p></div>`;
}

/* ---- event listeners ---- */
packsListEl.addEventListener('click', async (e) => {
  const btn = e.target.closest('button'); if (!btn) return;
  const act = btn.dataset.act; const id = btn.dataset.pack;
  if (act === 'download') await downloadPack(id);
  if (act === 'view') await viewPack(id);
});

articleContent.addEventListener('click', (e) => {
  const btn = e.target.closest('button'); if (!btn) return;
  const packId = btn.dataset.packId;
  const articleId = btn.dataset.articleId;
  if (articleId && packId) showArticleById(packId, articleId);
});

backBtn.addEventListener('click', () => {
  articleSection.classList.add('hidden');
  packsSection.classList.remove('hidden');
});

searchInput.addEventListener('input', () => renderPacks(searchInput.value));
btnSync.addEventListener('click', async () => {
  try {
    await loadData();
    const cache = await caches.open('infostep-data');
    try {
      const res = await fetch(DATA_URL);
      if (res.ok) await cache.put(DATA_URL, res.clone());
    } catch (e) { /* возможно offline */ }
    renderPacks(searchInput.value);
    alert(t('messages.data_updated'));
  } catch (e) {
    console.error('Ошибка btnSync', e);
    alert(t('errors.update_failed'));
  }
});

langSelect.value = CURRENT_LANG;
langSelect.addEventListener('change', async (e) => {
  CURRENT_LANG = e.target.value;
  localStorage.setItem('infostep_lang', CURRENT_LANG);
  await loadLocale(CURRENT_LANG);
  renderPacks(searchInput.value);
});

/* ---- helpers ---- */
function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/* ---- init ---- */
async function init() {
  await loadLocale(CURRENT_LANG);
  await loadData();
  renderPacks();
  if ('serviceWorker' in navigator) {
    try { await navigator.serviceWorker.register('sw.js'); console.log('SW registered'); }
    catch (e) { console.warn('SW error', e); }
  }
}

init();
