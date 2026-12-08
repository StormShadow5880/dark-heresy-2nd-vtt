const PLATFORMS = ['Willhaben', 'Vinted', 'eBay Kleinanzeigen', 'Facebook Marketplace', 'Sonstige'];
const STATUS = { entwurf: 'Entwurf', aktiv: 'Aktiv', reserviert: 'Reserviert', verkauft: 'Verkauft', archiviert: 'Archiviert' };
const CONDITIONS = ['', 'Neu', 'Wie neu', 'Gut', 'Gebraucht', 'Defekt'];
const EXPIRY_WARN_DAYS = 7;

const S = { view: 'dashboard', cats: [], listings: [], f: { q: '', cat: '', status: '', platform: '', sort: 'new' }, editing: null, pending: [] };
const $ = (s, r = document) => r.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eur = (n) => (n == null ? '–' : Number(n).toLocaleString('de-AT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 }));
const dateDE = (d) => (d ? new Date(d + 'T00:00:00').toLocaleDateString('de-AT') : '');
const today = () => new Date().toISOString().slice(0, 10);
const daysUntil = (d) => Math.round((new Date(d + 'T00:00:00') - new Date(today() + 'T00:00:00')) / 864e5);

async function api(path, opts = {}) {
  const r = await fetch('/api/' + path, opts);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Fehler ' + r.status);
  return data;
}
const send = (path, method, body) => api(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 3500);
}
async function guard(fn) { try { await fn(); } catch (e) { toast(e.message); } }

async function load() {
  [S.cats, S.listings] = await Promise.all([api('categories'), api('listings')]);
  render();
}

// ---------- Ableitungen
const catName = (id) => (S.cats.find((c) => c.id === id) || {}).name || 'Ohne Kategorie';
const activePlatforms = (l) => l.platforms.filter((p) => p.status === 'aktiv');
const soldButOnline = (l) => l.status === 'verkauft' && activePlatforms(l).length > 0;
const expiring = () => S.listings.flatMap((l) => (l.status === 'aktiv' || l.status === 'reserviert') ? l.platforms
  .filter((p) => p.status === 'aktiv' && p.expires_at && daysUntil(p.expires_at) <= EXPIRY_WARN_DAYS)
  .map((p) => ({ l, p, d: daysUntil(p.expires_at) })) : []).sort((a, b) => a.d - b.d);

// ---------- Rendering
function render() {
  document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.view === S.view));
  const v = $('#view');
  v.innerHTML = { dashboard, listings, categories, backup }[S.view]();
}

function dashboard() {
  const L = S.listings, cnt = (s) => L.filter((l) => l.status === s).length;
  const sold = L.filter((l) => l.status === 'verkauft');
  const revenue = sold.reduce((a, l) => a + (l.sold_price || 0), 0);
  const profit = sold.filter((l) => l.cost != null && l.sold_price != null).reduce((a, l) => a + l.sold_price - l.cost, 0);
  const liveValue = L.filter((l) => l.status === 'aktiv').reduce((a, l) => a + (l.price || 0), 0);
  const exp = expiring(), stale = L.filter(soldButOnline), drafts = L.filter((l) => l.status === 'entwurf');
  const item = (l, extra) => `<div class="row-item"><button class="link" data-edit="${l.id}">${esc(l.title)}</button><span class="meta">${extra}</span></div>`;
  return `<h1>Übersicht</h1><p class="sub">Was jetzt Aufmerksamkeit braucht und wie es läuft.</p>
  <div class="stats">
    <div class="stat"><div class="l">Aktiv</div><div class="v">${cnt('aktiv')}</div></div>
    <div class="stat"><div class="l">Reserviert</div><div class="v">${cnt('reserviert')}</div></div>
    <div class="stat"><div class="l">Entwürfe</div><div class="v">${cnt('entwurf')}</div></div>
    <div class="stat"><div class="l">Verkauft</div><div class="v">${cnt('verkauft')}</div></div>
    <div class="stat"><div class="l">Wert aktiver Inserate</div><div class="v">${eur(liveValue)}</div></div>
    <div class="stat"><div class="l">Umsatz</div><div class="v">${eur(revenue)}</div></div>
    <div class="stat"><div class="l">Gewinn (bei erfasstem Einkaufspreis)</div><div class="v">${eur(profit)}</div></div>
  </div>
  <div class="two">
    <div><h2>Läuft bald ab (≤ ${EXPIRY_WARN_DAYS} Tage)</h2><div class="panel">${exp.length ? exp.map(({ l, p, d }) =>
      item(l, `${esc(p.platform)}: ${d < 0 ? 'abgelaufen seit ' + -d + ' Tg.' : d === 0 ? 'heute' : 'in ' + d + ' Tg.'}`)).join('') : '<div class="empty">Nichts in Sicht.</div>'}</div></div>
    <div><h2>Verkauft, aber noch online</h2><div class="panel">${stale.length ? stale.map((l) =>
      item(l, 'Entfernen auf: ' + activePlatforms(l).map((p) => esc(p.platform)).join(', '))).join('') : '<div class="empty">Alles aufgeräumt.</div>'}</div></div>
    <div><h2>Entwürfe</h2><div class="panel">${drafts.length ? drafts.map((l) => item(l, esc(catName(l.category_id)))).join('') : '<div class="empty">Keine Entwürfe.</div>'}</div></div>
    <div><h2>Aktive Inserate je Kategorie</h2><div class="panel">${S.cats.map((c) => {
      const n = L.filter((l) => l.category_id === c.id && l.status === 'aktiv').length; return `<div class="row-item"><span>${esc(c.name)}</span><strong>${n}</strong></div>`; }).join('') || '<div class="empty">Keine Kategorien.</div>'}</div></div>
  </div>`;
}

function filtered() {
  const f = S.f, q = f.q.trim().toLowerCase();
  let r = S.listings.filter((l) =>
    (!q || (l.title + ' ' + l.description + ' ' + l.notes).toLowerCase().includes(q)) &&
    (!f.cat || String(l.category_id) === f.cat) &&
    (!f.status || l.status === f.status) &&
    (!f.platform || l.platforms.some((p) => p.platform === f.platform)));
  const sorters = { new: (a, b) => b.id - a.id, old: (a, b) => a.id - b.id, up: (a, b) => (a.price ?? 0) - (b.price ?? 0), down: (a, b) => (b.price ?? 0) - (a.price ?? 0) };
  return r.sort(sorters[f.sort]);
}

function listings() {
  const f = S.f, opt = (v, t, cur) => `<option value="${esc(v)}"${String(cur) === String(v) ? ' selected' : ''}>${esc(t)}</option>`;
  return `<h1>Inserate</h1><p class="sub">${S.listings.length} insgesamt.</p>
  <div class="filters">
    <input id="fq" type="search" placeholder="Suchen …" aria-label="Suchen" value="${esc(f.q)}">
    <select id="fcat" aria-label="Kategorie">${opt('', 'Alle Kategorien', f.cat)}${S.cats.map((c) => opt(c.id, c.name, f.cat)).join('')}</select>
    <select id="fstatus" aria-label="Status">${opt('', 'Alle Status', f.status)}${Object.entries(STATUS).map(([k, v]) => opt(k, v, f.status)).join('')}</select>
    <select id="fplat" aria-label="Plattform">${opt('', 'Alle Plattformen', f.platform)}${PLATFORMS.map((p) => opt(p, p, f.platform)).join('')}</select>
    <select id="fsort" aria-label="Sortierung">${opt('new', 'Neueste zuerst', f.sort)}${opt('old', 'Älteste zuerst', f.sort)}${opt('up', 'Preis aufsteigend', f.sort)}${opt('down', 'Preis absteigend', f.sort)}</select>
  </div><div id="grid" class="grid">${cards()}</div>`;
}

function cards() {
  const r = filtered();
  if (!r.length) return '<div class="empty">Keine Inserate für diese Auswahl.</div>';
  return r.map((l) => `<button class="card ${l.status === 'verkauft' ? 'sold' : ''}" data-edit="${l.id}">
    <div class="thumb">${l.photos[0] ? `<img src="/photos/${esc(l.photos[0].filename)}" alt="" loading="lazy">` : 'Kein Foto'}</div>
    <div class="b"><div class="tags"><span class="tag ${l.status}">${STATUS[l.status]}</span><span class="tag">${esc(catName(l.category_id))}</span></div>
    <div class="t">${esc(l.title)}</div>
    <div class="price">${eur(l.status === 'verkauft' && l.sold_price != null ? l.sold_price : l.price)}${l.negotiable && l.status !== 'verkauft' ? ' VB' : ''}</div>
    <div class="tags">${l.platforms.map((p) => `<span class="tag ${p.status}">${esc(p.platform)}</span>`).join('') || '<span class="meta">Auf keiner Plattform</span>'}</div>
    ${soldButOnline(l) ? '<div class="warnline">Verkauft: noch online bei ' + activePlatforms(l).map((p) => esc(p.platform)).join(', ') + '</div>' : ''}
    </div></button>`).join('');
}

function categories() {
  return `<h1>Kategorien</h1><p class="sub">Eigene Kategorien anlegen, umbenennen oder löschen. Inserate einer gelöschten Kategorie bleiben erhalten.</p>
  <div class="inline"><input id="newCat" placeholder="Neue Kategorie" aria-label="Neue Kategorie"><button class="btn primary" id="addCat">Hinzufügen</button></div>
  <div class="panel">${S.cats.map((c) => {
    const n = S.listings.filter((l) => l.category_id === c.id).length;
    return `<div class="row-item"><span>${esc(c.name)} <span class="meta">(${n})</span></span><span><button class="btn" data-rencat="${c.id}">Umbenennen</button> <button class="btn danger" data-delcat="${c.id}">Löschen</button></span></div>`;
  }).join('') || '<div class="empty">Noch keine Kategorien.</div>'}</div>`;
}

function backup() {
  return `<h1>Backup</h1><p class="sub">Die Daten liegen in der Datenbank auf deinem Gerät/NAS. Hier kannst du sie zusätzlich exportieren.</p>
  <div class="panel"><p><strong>JSON-Export</strong> (vollständig, ohne Bilddateien):</p><button class="btn primary" id="expJson">JSON herunterladen</button>
  <p><strong>CSV-Export</strong> (für Excel/Numbers):</p><button class="btn" id="expCsv">CSV herunterladen</button>
  <p class="meta">Die Fotos liegen im Ordner <code>data/photos</code>. Sichere den Ordner <code>data</code> komplett, dann ist alles enthalten.</p></div>`;
}

function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; document.body.append(a); a.click(); a.remove();
}
function toCsv() {
  const cols = ['ID', 'Titel', 'Kategorie', 'Status', 'Preis', 'VB', 'Zustand', 'Einkauf', 'Verkaufspreis', 'Verkauft am', 'Plattformen'];
  const cell = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const rows = S.listings.map((l) => [l.id, l.title, catName(l.category_id), STATUS[l.status], l.price, l.negotiable ? 'ja' : '', l.condition, l.cost, l.sold_price, l.sold_at,
    l.platforms.map((p) => p.platform + (p.status === 'entfernt' ? ' (entfernt)' : '')).join('; ')]);
  return '﻿' + [cols, ...rows].map((r) => r.map(cell).join(';')).join('\r\n');
}

// ---------- Editor
const form = () => $('#form');
function optionList(sel, items, cur) {
  sel.innerHTML = items.map(([v, t]) => `<option value="${esc(v)}"${String(cur ?? '') === String(v) ? ' selected' : ''}>${esc(t)}</option>`).join('');
}
function platformRow(p = {}) {
  const row = document.createElement('div'); row.className = 'plat';
  row.innerHTML = `<label>Plattform<select data-k="platform">${PLATFORMS.map((n) => `<option${n === p.platform ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
  <label>Link zum Inserat<input data-k="url" value="${esc(p.url)}" placeholder="https://…"></label>
  <label>Status<select data-k="status"><option value="aktiv"${p.status !== 'entfernt' ? ' selected' : ''}>Online</option><option value="entfernt"${p.status === 'entfernt' ? ' selected' : ''}>Entfernt</option></select></label>
  <label>Veröffentlicht<input type="date" data-k="published_at" value="${esc(p.published_at)}"></label>
  <label>Läuft ab<input type="date" data-k="expires_at" value="${esc(p.expires_at)}"></label>
  <button type="button" class="btn x" aria-label="Plattform entfernen">×</button>`;
  $('button', row).onclick = () => row.remove();
  return row;
}
function renderPhotos() {
  const l = S.editing;
  $('#photoList').innerHTML = (l ? l.photos : []).map((p) => `<div class="ph"><img src="/photos/${esc(p.filename)}" alt=""><button type="button" data-delphoto="${p.id}" aria-label="Foto löschen">×</button></div>`).join('');
}
function openEditor(id) {
  const l = id ? S.listings.find((x) => x.id === id) : null;
  S.editing = l; S.pending = [];
  const f = form(); f.reset();
  $('#dlgTitle').textContent = l ? 'Inserat bearbeiten' : 'Neues Inserat';
  optionList(f.category_id, [['', 'Ohne Kategorie'], ...S.cats.map((c) => [c.id, c.name])], l?.category_id);
  optionList(f.condition, CONDITIONS.map((c) => [c, c || '–']), l?.condition);
  optionList(f.status, Object.entries(STATUS), l?.status || 'entwurf');
  for (const k of ['title', 'description', 'location', 'notes', 'sold_at']) f[k].value = l?.[k] ?? '';
  for (const k of ['price', 'cost', 'sold_price']) f[k].value = l?.[k] == null ? '' : String(l[k]).replace('.', ',');
  f.negotiable.checked = !!l?.negotiable;
  $('#platformList').replaceChildren(...(l ? l.platforms : []).map(platformRow));
  $('#deleteBtn').style.display = l ? '' : 'none';
  $('#photoInput').value = '';
  syncSold(); renderPhotos();
  $('#editor').showModal();
}
function syncSold() { $('#soldFields').classList.toggle('on', form().status.value === 'verkauft'); if (form().status.value === 'verkauft' && !form().sold_at.value) form().sold_at.value = today(); }
function formData() {
  const f = form();
  return {
    title: f.title.value, description: f.description.value, category_id: f.category_id.value || null,
    condition: f.condition.value, price: f.price.value, negotiable: f.negotiable.checked, location: f.location.value,
    notes: f.notes.value, cost: f.cost.value, status: f.status.value, sold_price: f.sold_price.value, sold_at: f.sold_at.value,
    platforms: [...document.querySelectorAll('#platformList .plat')].map((r) =>
      Object.fromEntries([...r.querySelectorAll('[data-k]')].map((e) => [e.dataset.k, e.value])))
  };
}
function listingText() {
  const d = formData();
  const lines = [d.title, '', d.description.trim(), ''];
  if (d.price) lines.push('Preis: ' + Number(String(d.price).replace(',', '.')).toLocaleString('de-AT') + ' €' + (d.negotiable ? ' VB' : ''));
  if (d.condition) lines.push('Zustand: ' + d.condition);
  if (d.location) lines.push('Abholung: ' + d.location);
  return lines.join('\n').trim();
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); } catch {
    const t = document.createElement('textarea'); t.value = text; document.body.append(t); t.select(); document.execCommand('copy'); t.remove();
  }
  toast('Text kopiert');
}
async function uploadPhotos(id, files) {
  for (const file of files) {
    await api(`listings/${id}/photos`, { method: 'POST', headers: { 'X-Filename': encodeURIComponent(file.name) }, body: file });
  }
}
async function save() {
  const data = formData();
  const saved = S.editing ? await send('listings/' + S.editing.id, 'PUT', data) : await send('listings', 'POST', data);
  if (S.pending.length) await uploadPhotos(saved.id, S.pending);
  $('#editor').close();
  await load();
  if (saved.status === 'verkauft' && saved.platforms.some((p) => p.status === 'aktiv')) toast('Verkauft: bitte noch auf den anderen Plattformen entfernen.');
  else toast('Gespeichert');
}

// ---------- Events
document.addEventListener('click', (e) => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.view) { S.view = t.dataset.view; render(); }
  else if (t.dataset.edit) openEditor(Number(t.dataset.edit));
  else if (t.id === 'addCat') guard(async () => { const n = $('#newCat').value.trim(); if (n) { await send('categories', 'POST', { name: n }); await load(); } });
  else if (t.dataset.rencat) guard(async () => { const c = S.cats.find((x) => x.id == t.dataset.rencat); const n = prompt('Neuer Name', c.name); if (n && n.trim()) { await send('categories/' + c.id, 'PUT', { name: n }); await load(); } });
  else if (t.dataset.delcat) guard(async () => { if (confirm('Kategorie wirklich löschen?')) { await api('categories/' + t.dataset.delcat, { method: 'DELETE' }); await load(); } });
  else if (t.id === 'expJson') guard(async () => download('inserate-' + today() + '.json', JSON.stringify(await api('export'), null, 2), 'application/json'));
  else if (t.id === 'expCsv') download('inserate-' + today() + '.csv', toCsv(), 'text/csv;charset=utf-8');
  else if (t.dataset.delphoto) guard(async () => { await api('photos/' + t.dataset.delphoto, { method: 'DELETE' }); await load(); S.editing = S.listings.find((l) => l.id === S.editing.id); renderPhotos(); });
});
document.addEventListener('input', (e) => {
  const id = e.target.id, map = { fq: 'q', fcat: 'cat', fstatus: 'status', fplat: 'platform', fsort: 'sort' };
  if (map[id]) { S.f[map[id]] = e.target.value; $('#grid').innerHTML = cards(); }
});
$('#newBtn').onclick = () => openEditor(null);
$('#closeBtn').onclick = () => $('#editor').close();
$('#addPlatform').onclick = () => $('#platformList').append(platformRow({ published_at: today() }));
$('#copyBtn').onclick = () => copyText(listingText());
$('#deleteBtn').onclick = () => guard(async () => {
  if (confirm('Dieses Inserat samt Fotos endgültig löschen?')) { await api('listings/' + S.editing.id, { method: 'DELETE' }); $('#editor').close(); await load(); toast('Gelöscht'); }
});
$('#form').addEventListener('change', (e) => { if (e.target.name === 'status') syncSold(); });
$('#form').addEventListener('submit', (e) => { e.preventDefault(); guard(save); });
$('#photoInput').onchange = (e) => {
  S.pending = [...e.target.files];
  if (S.pending.length) toast(S.pending.length + ' Foto(s) werden beim Speichern hochgeladen.');
};
guard(load);
