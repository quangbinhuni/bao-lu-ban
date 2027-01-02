import { DEFAULT, around, fullName, inline, label, locate, readPlaces, search } from './ban-do/places.js';
import { assess, blankList, blankText, hazardName, levelName, MAX_AGE } from './ban-do/risk.js';
import * as sources from './ban-do/sources.js';
import { NEEDS, coords, needName, outbox, payload, problems, send, showSos, smsLink, smsMeaning, smsText } from './ban-do/sos.js';
import { country } from './ban-do/country.js';
import { isEn, t } from './ban-do/lang.js';
import { ago, clock, when } from './ban-do/time.js';
import { forecastChart } from './ban-do/forecast.js';
import { readFavorites, toggleFavorite, LIMIT } from './ban-do/favorites.js';
import { shell } from './ban-do/khung.js';
import { advice } from './ban-do/risk.js';
import { ENDPOINT } from './config.js';

const MINUTE = 60e3; const HOUR = 60 * MINUTE;
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k != null)); return e; };
const memory = {
  get(k) { try { return JSON.parse(localStorage.getItem(`blb3-${k}`)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(`blb3-${k}`, JSON.stringify(v)); } catch { /* chế độ riêng tư hoặc hết chỗ: bỏ qua */ } },
};
async function file(path) { const res = await fetch(path); if (!res.ok) throw new Error(path); return res; }

// Danh sách 3.321 xã chỉ tải khi cần: tìm nơi, lấy vị trí hoặc xem bản đồ cả nước.
let list = null; let listJob = null;
const getList = () => (listJob ??= file('maps/xa.json').then((r) => r.json()).then((raw) => (list = readPlaces(raw))).catch((e) => { listJob = null; throw e; }));
const borders = async (pcode) => (await file(`maps/xa/${pcode}.json`)).json();

// ---------- Trạng thái ----------
// how: default (mới vào, đang ở Đồng Hới), chosen (tự chọn xã), here (theo vị trí của máy)
const saved = memory.get('noi');
let place = saved?.place?.id && saved.place.province ? saved.place : DEFAULT; let how = place === DEFAULT ? 'default' : saved.how;
let data = {}; const failed = {};
let here = null; // vị trí thật của máy, chỉ giữ khi trang còn mở
// Nơi máy đo được, dùng cho nút cầu cứu; không đổi khi xem xã khác. own: số liệu riêng của xã đó.
let spot = null; let sosOn = false; const NEAR = 3000; const HOLD = 24 * HOUR;
let floodMap = null; // phần Nước dâng, chỉ tải khi kéo tới

// ---------- Mức nguy hiểm ----------
const SOURCES = {
  official: { name: t('Lũ quét, sạt lở: Trung tâm Dự báo khí tượng thủy văn quốc gia', 'Flash floods, landslides: Vietnam National Center for Hydro-Meteorological Forecasting'), how: t('Danh sách xã có nguy cơ trong sáu giờ tới trên cả nước, cập nhật mỗi giờ.', 'Communes at risk nationwide over the next six hours, updated hourly.'), every: 20 * MINUTE },
  river: { own: true, name: t('Lũ sông: mô hình GloFAS của Copernicus, qua Open-Meteo', 'River floods: Copernicus GloFAS model, through Open-Meteo'), how: t('Mô hình toàn cầu tính mỗi ngày một lần, không phải trạm đo. Có thể lệch vài ngày, bỏ sót sông nhỏ, không biết hồ chứa xả lũ và triều cường.', 'A global model that runs once a day, not a river gauge. It can be days off, misses small rivers, and knows nothing of dam releases or high tides.'), every: 3 * HOUR },
  weather: { own: true, name: t('Mưa, gió: Open-Meteo', 'Rain, wind: Open-Meteo'), how: t('Mô hình thời tiết, tính lại nhiều lần trong ngày. Không phải máy đo tại xã.', 'A weather model recalculated several times a day, not a station in the commune.'), every: 30 * MINUTE },
  sea: { own: true, name: t('Sóng biển: Open-Meteo', 'Waves: Open-Meteo'), how: t('Mô hình sóng ngoài khơi gần xã nhất. Chỉ xét ở xã ven biển và đảo.', 'A wave model for the nearest open sea. Used only for coastal communes and islands.'), every: 3 * HOUR },
  storms: { name: t('Bão: GDACS (Liên hợp quốc và Ủy ban châu Âu)', 'Storms: GDACS (United Nations and European Commission)'), how: t('Vị trí tâm bão mới nhất. Áp thấp nhiệt đới yếu có thể chưa có trong danh sách.', 'Latest storm positions. Weak tropical depressions may be missing.'), every: HOUR },
  quakes: { name: t('Động đất: Cục Khảo sát địa chất Mỹ (USGS)', 'Earthquakes: United States Geological Survey (USGS)'), how: t('Có sau động đất vài phút tới vài chục phút. Không báo trước được động đất, chưa theo dõi sóng thần.', 'Listed minutes to tens of minutes after the event. Earthquakes cannot be predicted, and tsunamis are not tracked yet.'), every: 5 * MINUTE },
};
const FROM = { slide: 'official', river: 'river', rain: 'weather', wind: 'weather', sea: 'sea', storm: 'storms', quake: 'quakes' };
/** Nguồn nào cần cho nơi đang xem. */
const needed = (s) => !(s === 'sea' && !place.coast) && !(s === 'river' && place.far);

/** Cọc thủy chí: nước dâng tới đâu là mức tới đó. Cùng một chiều cao cho dải nước ngang thẻ. */
const staff = (level) => `<i class="tide"></i><i class="post">${level == null ? '<b>?</b>' : '<i class="in"></i>'}</i>`;
function gauge(level) {
  if ($('gauge').dataset.at !== String(level)) { $('gauge').dataset.at = String(level); $('gauge').innerHTML = staff(level); }
  $('gauge').setAttribute('aria-label', level == null ? t('Chưa có mức', 'No level yet') : t(`Mức ${level + 1} trên 4: ${levelName(level)}`, `Level ${level + 1} of 4: ${levelName(level)}`));
}

const STEP = [t('Chưa thấy', 'None seen'), levelName(1), levelName(2), levelName(3)];
function render() {
  const { risks, overall } = assess(place, data, Date.now());
  const loading = !Object.keys(data).length && !Object.keys(failed).length;
  // Trong lúc nguồn cuối cùng còn đang tải thì chưa kết luận là thiếu số liệu.
  const waiting = loading || (overall.level == null && overall.gaps.some((k) => !data[FROM[k]] && !failed[FROM[k]]));
  $('top').dataset.level = waiting ? 'wait' : overall.level ?? 'none';
  $('status-for').textContent = fullName(place);
  $('title').textContent = waiting ? t('Đang lấy số liệu', 'Loading data') : overall.title;
  $('cause').textContent = waiting ? '' : overall.level > 0 ? overall.cause.map((k) => risks[k].text).join(' ') : overall.gaps.length ? t(`Đang thiếu: ${overall.gaps.map((k) => hazardName(k).toLowerCase()).join(', ')}.`, `Missing: ${overall.gaps.map((k) => hazardName(k).toLowerCase()).join(', ')}.`) : overall.boats ? t('Riêng ngoài biển sóng cao, nguy hiểm cho thuyền nhỏ.', 'At sea, waves are high and dangerous for small boats.') : overall.blank ? blankText(data.official, Date.now()) : '';
  $('advice').textContent = waiting ? '' : overall.advice;
  const times = Object.values(data).filter(Boolean).map((s) => s.at);
  $('stamp').textContent = times.length ? t(`Số liệu lúc ${when(Math.max(...times))}`, `Updated ${when(Math.max(...times))}, Vietnam time`) : '';
  gauge(waiting ? null : overall.level);
  const open = new Set([...document.querySelectorAll('#risks > details[open]')].map((d) => d.dataset.k));
  const openCharts = new Set([...document.querySelectorAll('#risks .forecast-values[open]')].map((d) => d.closest('details[data-k]')?.dataset.k));
  $('risks').replaceChildren(...Object.entries(risks).map(([k, r]) => {
    const s = FROM[k]; const src = data[s]; const busy = !src && !failed[s];
    const word = r.level != null ? STEP[r.level] : r.state === 'none' ? t('Không theo dõi', 'Not tracked') : busy ? t('Đang lấy', 'Loading') : t('Không có số liệu', 'No data');
    const d = el('details', {}, el('summary', {},
      el('span', { className: 'steps', ariaHidden: 'true' }, ...[0, 1, 2, 3].map((i) => el('i', { className: r.level != null && i <= r.level ? `l${r.level}` : '' }))),
      el('span', { className: 'what' }, el('b', { textContent: hazardName(k) }), el('span', { textContent: busy ? t('Đang lấy số liệu.', 'Loading data.') : r.text })),
      el('strong', { className: `word w${r.level ?? 'x'}`, textContent: word })),
    el('p', { textContent: r.detail ?? '' }),
    el('p', { className: 'small', textContent: `${SOURCES[s].name}.${r.level != null && src ? t(` Lúc ${when(src.at)}, ${ago(src.at)}.`, ` ${when(src.at)}, ${ago(src.at)}.`) : ''}` }));
    if (k === 'rain' || k === 'river') {
      const chart = forecastChart(el, k, src, Date.now());
      const values = chart.querySelector('.forecast-values'); if (values) values.open = openCharts.has(k);
      d.append(chart);
    }
    d.dataset.k = k; d.open = open.has(k); return d;
  }));
  $('far-note').hidden = !place.far;
  renderSources(); renderSos(); renderMine();
}

function renderSources() {
  const row = (name, about, ok, state) => el('div', { className: `src ${ok ? 'ok' : 'off'}` }, el('b', { textContent: name }), el('span', { className: 'state', textContent: state }), el('p', { className: 'small', textContent: about }));
  const rows = Object.entries(SOURCES).filter(([s]) => needed(s)).map(([s, v]) => {
    const d = data[s]; const fresh = d && Date.now() - d.at <= MAX_AGE[s];
    return row(v.name, v.how, fresh, fresh && s === 'official' && blankList(d, Date.now()) ? t(`Đọc lúc ${when(d.at)}, không có xã nào`, `Read at ${when(d.at)}, no communes listed`) : fresh ? t(`Cập nhật ${when(d.at)}, ${ago(d.at)}`, `Updated ${when(d.at)}, ${ago(d.at)}`) : d ? t(`Quá cũ (${when(d.at)}), không dùng`, `Too old (${when(d.at)}), not used`) : failed[s] ? t('Không lấy được', 'Did not load') : t('Đang lấy', 'Loading'));
  });
  rows.push(row(t('Vệ tinh thời tiết: Himawari-9 của Cơ quan Khí tượng Nhật Bản', 'Weather satellite: Himawari-9, Japan Meteorological Agency'), t('Thấy mây và bão trên cả nước, không thấy nhà cửa hay mặt nước.', 'Sees clouds and storms over the whole country, not houses or water on the ground.'), true, t('Mười phút một ảnh, giờ chụp ghi trên bản đồ', 'An image every ten minutes; the time is shown on the map')));
  rows.push(row(t('Vệ tinh ra-đa: Sentinel-1 của Copernicus, qua Microsoft Planetary Computer', 'Radar satellite: Copernicus Sentinel-1, through Microsoft Planetary Computer'), t('Nhìn xuyên mây và ban đêm, nhưng mỗi nơi chỉ được chụp vài ngày một lần, nên không dùng để báo nước đang lên.', 'Sees through clouds and at night, but passes each place only every few days, so it is not used to warn of rising water.'), true, floodMap?.photo() ?? t('Vài ngày một ảnh, giờ chụp ghi trên bản đồ', 'An image every few days; the time is shown on the map')));
  rows.push(row(t('Vùng dễ ngập: Trung tâm Nghiên cứu chung châu Âu (JRC) và độ cao so với dòng nước (ASF)', 'Flood-prone areas: European Commission Joint Research Centre (JRC) and height above nearest drainage (ASF)'), t('Tính sẵn từ mô hình lũ sông và địa hình 30 m, không phải tình hình lúc này. Mô hình chỉ có sông lớn, nên thêm đất cao không quá 2 m so với sông suối gần nhất.', 'Computed ahead from a river flood model and 30 m terrain, not live. The model covers only large rivers, so ground within 2 m of the nearest stream is added.'), true, t('Tính tháng 12/2026', 'Computed in December 2026')));
  $('sources').replaceChildren(...rows);
}

const keyOf = (s) => (SOURCES[s].own ? place.id : 'vn');
async function refresh(force = false) {
  const p = place;
  await Promise.all(Object.entries(SOURCES).filter(([s]) => needed(s)).map(async ([s, v]) => {
    if (!force && data[s] && Date.now() - (data[s].got ?? 0) < v.every) return;
    if (force && data[s] && Date.now() - (data[s].got ?? 0) < MINUTE) return;
    try {
      const got = await (v.own ? sources[s](p, memory) : sources[s]());
      if (p !== place && v.own) return;
      data[s] = { ...got, got: Date.now() }; delete failed[s];
      memory.set(`so-${s}`, { ...data[s], key: v.own ? p.id : 'vn' });
    } catch { if (p === place || !v.own) failed[s] = true; }
    if (p === place) render();
    if (!v.own) nation.count();
  }));
}
/** Đang xem xã khác thì vẫn đọc số liệu riêng cho nơi đang đứng, để nút cầu cứu đúng. */
async function refreshSpot() {
  const s = spot; if (!s || s.place.id === place.id) return;
  await Promise.all(['river', 'weather', 'sea'].filter((k) => !(k === 'sea' && !s.place.coast) && !(k === 'river' && s.place.far)).map(async (k) => {
    if (s.own[k] && Date.now() - (s.own[k].got ?? 0) < SOURCES[k].every) return;
    try { s.own[k] = { ...await sources[k](s.place, memory), got: Date.now() }; } catch { /* giữ số cũ, risk.js tự bỏ khi quá hạn */ }
  }));
  if (spot === s) renderSos();
}
function restore() { // số liệu lần trước còn hạn thì dùng tạm; quá hạn thì risk.js tự bỏ
  for (const s in SOURCES) { if (data[s] && !SOURCES[s].own) continue; const d = memory.get(`so-${s}`); if (d?.data && d.at && d.key === keyOf(s)) data[s] = d; else delete data[s]; }
}

// ---------- Chọn nơi ----------
function setPlace(p, by) {
  place = p; how = by; memory.set('noi', { place: p, how: by });
  if (by === 'chosen') { here = null; invite(spot ? null : 'ask'); }
  for (const k in failed) if (SOURCES[k].own) delete failed[k];
  restore();
  render(); renderFavorites(); lowLine(); floodMap?.moved(); nation.paint(); refresh(); refreshSpot();
}
function openPlace(pcode) {
  $('place-find').value = ''; $('place-province').value = ''; $('place-commune').hidden = true; $('place-dialog').showModal(); listPlaces();
  getList().then(() => { fillProvinces(); listPlaces(); if (typeof pcode === 'string') { $('place-province').value = pcode; $('place-province').onchange(); $('place-commune').focus(); } }).catch(() => { $('place-hint').textContent = t('Chưa tải được danh sách xã. Kiểm tra mạng rồi thử lại.', 'The commune list did not load. Check your connection and try again.'); });
}
$('place').onclick = () => openPlace(); $('place-other').onclick = () => openPlace(); $('favorite-add').onclick = () => openPlace();
const pickPlace = (p) => { setPlace(p, 'chosen'); if ($('place-dialog').open) $('place-dialog').close(); ui.go('map'); nation.center(p); };
let favorites = readFavorites(memory.get('favorites'));
function renderFavorites() {
  const saved = favorites.some(p => p.id === place.id);
  $('favorite-toggle').textContent = saved ? t('Bỏ lưu nơi này', 'Remove this place') : t('Lưu nơi này', 'Save this place');
  $('favorite-toggle').setAttribute('aria-pressed', String(saved));
  $('favorite-toggle').disabled = !saved && favorites.length >= LIMIT;
  renderSaved(); renderMine();
  $('favorite-empty').hidden = favorites.length > 0;
}
$('favorite-toggle').onclick = () => {
  favorites = toggleFavorite(favorites, place); memory.set('favorites', favorites); renderFavorites();
};

// ---------- Các nơi đã lưu: mỗi nơi một thẻ, cùng cách tính mức như nơi đang xem ----------
const kept = {}; // số liệu riêng của từng nơi đã lưu, chỉ giữ khi trang còn mở
const ownOf = (p) => (p.id === place.id ? { river: data.river, weather: data.weather, sea: data.sea } : kept[p.id] ?? {});
function judge(p) {
  const own = ownOf(p); const { risks, overall } = assess(p, { ...data, ...own }, Date.now());
  const need = ['river', 'weather', 'sea'].filter((k) => !(k === 'sea' && !p.coast) && !(k === 'river' && p.far));
  const busy = overall.level == null && need.some((k) => !own[k]) && (p.id === place.id ? need.some((k) => !data[k] && !failed[k]) : !kept[p.id]?.tried);
  return { risks, overall, busy };
}
let keeping = false;
async function refreshSaved() {
  if (keeping) return; keeping = true;
  try {
    for (const p of [...favorites]) {
      if (p.id === place.id) continue; const k = (kept[p.id] ??= {}); let fresh = false;
      await Promise.all(['river', 'weather', 'sea'].filter((s) => !(s === 'sea' && !p.coast) && !(s === 'river' && p.far)).map(async (s) => {
        if (k[s] && Date.now() - k[s].got < SOURCES[s].every) return; fresh = true;
        try { k[s] = { ...await sources[s](p, memory), got: Date.now() }; } catch { /* giữ số cũ, risk.js tự bỏ khi quá hạn */ }
      }));
      k.tried = true; if (fresh) { renderSaved(); renderMine(); }
    }
  } finally { keeping = false; }
}
const reason = ({ risks, overall, busy }) => (busy ? t('Đang lấy số liệu.', 'Loading data.') : overall.level > 0 ? overall.cause.map((k) => risks[k].text).join(' ') : overall.level == null ? t(`Đang thiếu: ${overall.gaps.map((k) => hazardName(k).toLowerCase()).join(', ')}.`, `Missing: ${overall.gaps.map((k) => hazardName(k).toLowerCase()).join(', ')}.`) : overall.blank ? blankText(data.official, Date.now()) : '');
function renderSaved() {
  if (ui?.tab() !== 'saved') return;
  const rows = favorites.map((p) => ({ p, ...judge(p) })).sort((a, b) => (b.overall.level ?? 0.5) - (a.overall.level ?? 0.5));
  $('favorite-list').replaceChildren(...rows.map(({ p, ...j }) => {
    const level = j.busy ? null : j.overall.level; const viewing = p.id === place.id;
    const open = el('button', { type: 'button', className: 'favorite-place', onclick: () => pickPlace(p) }, el('b', { textContent: fullName(p) }), el('strong', { textContent: j.busy ? t('Đang lấy số liệu', 'Loading data') : j.overall.title }), ...(reason(j) && !j.busy ? [el('span', { textContent: reason(j) })] : []));
    if (viewing) open.setAttribute('aria-current', 'true');
    const post = el('div', { className: 'staff', ariaHidden: 'true' }); post.innerHTML = staff(level);
    const remove = el('button', { type: 'button', className: 'favorite-remove', textContent: t('Bỏ lưu', 'Remove'), onclick: () => {
      favorites = toggleFavorite(favorites, p); memory.set('favorites', favorites); renderFavorites(); $('favorite-add').focus();
    } });
    remove.setAttribute('aria-label', t('Bỏ lưu ', 'Remove ') + fullName(p));
    const li = el('li', { className: 'card' }, post, open, remove); li.dataset.level = j.busy ? 'wait' : level ?? 'none'; return li;
  }));
}
/** Mục Cảnh báo, phần của riêng mình: nơi đang xem rồi tới các nơi đã lưu. */
function renderMine() {
  if (ui?.tab() !== 'alerts' || $('scope-mine').hidden) return;
  const all = [place, ...favorites.filter((p) => p.id !== place.id)];
  $('mine').replaceChildren(...all.map((p) => {
    const j = judge(p); const hot = Object.entries(j.risks).filter(([, r]) => r.level > 0).sort((a, b) => b[1].level - a[1].level);
    return el('section', { className: 'group' }, el('h3', { textContent: fullName(p) }),
      ...(hot.length ? hot.map(([k, r]) => el('div', { className: 'hot still' }, el('i', { className: `mk m${r.level}${k === 'slide' ? ' official' : ''}` }, el('span', { textContent: '!'.repeat(r.level) })), el('span', {}, el('b', { textContent: hazardName(k) }), el('strong', { className: `word w${r.level}`, textContent: STEP[r.level] }), el('span', { className: 'why', textContent: `${r.text} ${advice(k, r.level)}` })))) : []),
      ...(hot.length && j.overall.level != null && !j.overall.gaps.length ? [] : [el('p', { textContent: j.busy ? t('Đang lấy số liệu.', 'Loading data.') : hot.length || j.overall.level == null ? reason({ ...j, overall: { ...j.overall, level: null } }) : [`${j.overall.title}.`, reason(j)].filter(Boolean).join(' ') })]));
  }));
}
function setScope(k) { seg($('scope'), { all: t('Cả nước', 'All of Vietnam'), mine: t('Nơi của tôi', 'My places') }, k, setScope); $('scope-all').hidden = k !== 'all'; $('scope-mine').hidden = k !== 'mine'; if (k === 'mine') { renderMine(); refreshSaved(); } }
function listPlaces() {
  const q = $('place-find').value.trim(); const found = list && q ? search(list, q) : [];
  $('place-hint').textContent = !list ? t('Đang tải danh sách xã.', 'Loading the commune list.') : !q || found.length ? '' : t('Không thấy xã nào có tên này. Thử gõ tên mới sau khi sắp xếp tháng 7/2025.', 'No commune has this name. Try the new name used since the July 2025 mergers.');
  $('place-list').replaceChildren(...found.map((p) => el('button', { type: 'button', onclick: () => pickPlace(p) }, el('b', { textContent: label(p) }), el('span', { textContent: p.province }))));
}
$('place-find').oninput = listPlaces;
$('place-form').onsubmit = (e) => { e.preventDefault(); $('place-list').querySelector('button')?.click(); };
function fillProvinces() {
  if ($('place-province').options.length > 1) return;
  const names = new Map(list.map((p) => [p.pcode, p.province]));
  $('place-province').append(...[...names].sort((a, b) => a[1].localeCompare(b[1], 'vi')).map(([value, textContent]) => el('option', { value, textContent })));
}
$('place-province').onchange = () => {
  const own = list.filter((p) => p.pcode === $('place-province').value).sort((a, b) => b.type - a.type || a.name.localeCompare(b.name, 'vi', { numeric: true }));
  $('place-commune').hidden = !own.length;
  $('place-commune').replaceChildren(el('option', { value: '', textContent: t('Chọn xã, phường, đặc khu', 'Choose a commune, ward or special zone') }), ...own.map((p) => el('option', { value: p.id, textContent: label(p) })));
};
$('place-commune').onchange = (e) => { const p = list.find((x) => x.id === e.target.value); if (p) pickPlace(p); };

const askPosition = () => new Promise((ok, no) => {
  if (!navigator.geolocation) { no(new Error()); return; }
  navigator.geolocation.getCurrentPosition((p) => ok({ lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy }), no, { enableHighAccuracy: true, timeout: 20000, maximumAge: 30000 });
});
/** Dải mời bật vị trí ở ngay trên bản đồ. Hộp hỏi của máy chỉ hiện sau khi người dùng bấm nút ở đây. */
function invite(state, extra = '') {
  const box = $('invite'); box.hidden = !state; $('set-place').textContent = spot ? fullName(spot.place) : t('Chưa bật', 'Off'); if (!state) return;
  const go = [t('Dùng vị trí', 'Use location'), () => useLocation()]; const choose = [t('Chọn xã', 'Choose place'), () => openPlace()]; const again = [t('Thử lại', 'Try again'), () => useLocation()]; const at = place.name;
  const [text, button] = {
    ask: [t('Bật vị trí để xem đúng nơi mình và có nút cầu cứu khi nguy hiểm.', 'Turn on location to see your area, with an SOS button when it is in danger.'), go],
    finding: [t('Đang tìm vị trí. Nếu máy hỏi, hãy bấm cho phép.', 'Finding your location. If asked, choose Allow.'), null],
    denied: [t(`Máy chưa cho lấy vị trí, nên vẫn xem ${at}. Bật lại trong cài đặt trình duyệt, hoặc chọn xã.`, `Location is off, so this still shows ${at}. Turn it on in browser settings, or choose a place.`), choose],
    failed: [t(`Chưa lấy được vị trí, nên vẫn xem ${at}.`, `Your location was not found, so this still shows ${at}.`), again],
    outside: [t(`Vị trí này ở ngoài Việt Nam, nên vẫn xem ${at}.`, `You are outside Vietnam, so this still shows ${at}.`), choose],
    vague: [t(`Vị trí chỉ gần đúng, sai số khoảng ${extra} km, nên chưa có nút cầu cứu. Bật vị trí chính xác cho trình duyệt rồi thử lại.`, `Location is only accurate to about ${extra} km, too rough for the SOS button. Turn on precise location for the browser and try again.`), again],
    rough: [t(`Vị trí chỉ gần đúng. Nếu ${inline(place)} chưa phải nơi đang đứng, hãy chọn lại.`, `Location is approximate. If you are not in ${inline(place)}, choose again.`), choose],
  }[state];
  box.replaceChildren(el('p', { textContent: text }), ...(button ? [el('button', { type: 'button', textContent: button[0], onclick: button[1] })] : []));
}
let asking = false;
/** Ghi nơi vừa đo. Sai số quá lớn thì chưa coi là biết vị trí. */
function pinpoint(p, found) {
  if (!found || p.acc > NEAR) { spot = null; return; }
  if (spot?.place.id !== found.place.id) { const last = memory.get('canh-bao'); sosOn = Boolean(last && last.id === found.place.id && Date.now() - last.at < HOLD); }
  spot = { place: found.place, lat: p.lat, lon: p.lon, acc: p.acc, at: Date.now(), own: spot?.place.id === found.place.id ? spot.own : {} };
}
/** Đo lại lặng lẽ khi đã được phép, để nút cầu cứu đi theo người đang di chuyển. */
async function follow(first = false) {
  if (asking || (!first && (!spot || Date.now() - spot.at < 5 * MINUTE))) return;
  asking = true;
  try {
    const p = await askPosition(); const found = await locate(await getList(), p, borders); if (!found) { spot = null; render(); return; }
    if (p.acc > NEAR && spot) return;
    pinpoint(p, found); if (how === 'here' && spot && place.id !== found.place.id) { here = { lat: p.lat, lon: p.lon }; setPlace(found.place, 'here'); } else { if (spot || first) invite(spot ? null : 'ask'); render(); refreshSpot(); }
  } catch { if (first && how === 'chosen') invite('ask'); } finally { asking = false; }
}
/** quiet: tự lấy lúc mở trang, nên không kéo bản đồ cả nước đi chỗ khác. */
async function useLocation(quiet = false) {
  if (asking) return; asking = true; $('locate-note').textContent = t('Đang tìm vị trí. Nếu máy hỏi, hãy bấm cho phép.', 'Finding your location. If asked, choose Allow.'); invite('finding');
  try {
    const p = await askPosition(); const found = await locate(await getList(), p, borders);
    if (!found) { invite('outside'); $('locate-note').textContent = t('Vị trí này ở ngoài Việt Nam. Hãy tự chọn xã.', 'You are outside Vietnam. Choose a commune below.'); return; }
    pinpoint(p, found); here = { lat: p.lat, lon: p.lon }; setPlace(found.place, 'here');
    if (p.acc > NEAR) invite('vague', Math.round(p.acc / 1000)); else invite(found.exact ? null : 'rough');
    $('locate-note').textContent = ''; if ($('place-dialog').open) $('place-dialog').close(); if (!quiet) nation.center(p);
  } catch (e) { const no = e?.code === 1; invite(no ? 'denied' : 'failed'); $('locate-note').textContent = no ? t('Máy chưa cho phép lấy vị trí. Hãy chọn xã ở dưới.', 'Location is off. Choose a commune below.') : t('Chưa lấy được vị trí. Hãy chọn xã ở dưới.', 'Your location was not found. Choose a commune below.'); } finally { asking = false; }
}
$('locate').onclick = () => useLocation(); $('map-locate').onclick = () => { scrollTo({ top: 0 }); useLocation(); }; $('set-locate').onclick = () => { $('settings-dialog').close(); ui.go('map'); useLocation(); };
for (const d of document.querySelectorAll('dialog')) { d.querySelector('.close').onclick = () => d.close(); d.onclick = (e) => { if (e.target === d) d.close(); }; }

// ---------- Cả nước ----------
const seg = (box, items, current, pick) => box.replaceChildren(...Object.entries(items).map(([k, name]) => { const b = el('button', { type: 'button', textContent: name, onclick: () => pick(k) }); b.setAttribute('aria-pressed', String(k === current)); return b; }));
const ui = shell({ memory, opened: (k) => { if (k === 'saved') { renderSaved(); refreshSaved(); } if (k === 'alerts') renderMine(); } });
const nation = country({ toMap: () => ui.go('map'), frame: () => ui.frame(), heard: (n) => { $('alert-count').hidden = !n; $('alert-count').textContent = n; }, el, seg, file, memory, getList, shared: () => data, failed: () => failed, current: () => here ?? place, choose: pickPlace, openPlace, locate: async (p) => locate(await getList(), p, borders) });
ui.watch(() => nation.paint()); renderFavorites(); setScope('all'); ui.start();
/** Dòng về vùng dễ ngập của xã đang xem: thông tin nền, không tính vào mức nguy hiểm. */
async function lowLine() { const p = place; if (p.far) { $('low').hidden = true; return; } const text = await nation.share(p); if (p !== place) return; $('low').hidden = !text; $('low-text').textContent = text; }
$('low-go').onclick = () => nation.showLow(place);

// ---------- Nước dâng: tải khi người xem kéo gần tới ----------
new IntersectionObserver((seen, watch) => {
  if (!seen.some((e) => e.isIntersecting)) return; watch.disconnect();
  import('./ban-do/water.js').then(({ water }) => {
    floodMap = water({ $, el, seg, file, getList, list: () => list, place: () => place, here: () => here, changed: () => { renderSources(); renderSos(); } }); floodMap.show();
  }).catch(() => { $('map-note').textContent = t('Không mở được bản đồ. Kiểm tra mạng rồi tải lại trang.', 'The map did not open. Check the connection and reload.'); });
}, { rootMargin: '500px' }).observe($('flood'));

// ---------- Cầu cứu ----------
let point = null; let realNow = false; let wasDrill = false; const box = outbox((() => { try { return localStorage; } catch { return { getItem: () => null, setItem() { throw new Error(); }, removeItem() {} }; } })());
const drill = () => wasDrill && !realNow;
function renderSos() {
  if (spot) {
    if (spot.place.id === place.id) spot.own = { river: data.river, weather: data.weather, sea: data.sea };
    const { overall } = assess(spot.place, { ...data, ...spot.own }, Date.now());
    sosOn = showSos(sosOn, true, overall);
    if (overall.level >= 2) memory.set('canh-bao', { id: spot.place.id, at: Date.now() }); else if (!sosOn) memory.set('canh-bao', null);
  }
  const show = Boolean(spot && sosOn) || Boolean(box.get()); // còn thư chờ gửi thì vẫn mở lại được
  $('sos-bar').hidden = !show; document.body.classList.toggle('sos-big', show);
  $('sos-hint').textContent = spot && spot.place.id !== place.id ? t(`Đang đứng ở ${inline(spot.place)}. Gọi 112, nhắn vị trí`, `You are in ${inline(spot.place)}. Call 112, text your location`) : t('Gọi 112, nhắn vị trí', 'Call 112, text your location');
  $('drill').hidden = !floodMap?.practising() || show;
}
/** Tên xã trong tin cầu cứu: theo tọa độ nếu có, không thì theo nơi người dùng đã chọn. Nơi mặc định không tính. */
const nearName = () => {
  if (point) { const n = list && around(list, point, 1)[0]; return n && n.d <= 20 ? `${n.place.name}, ${n.place.province}` : ''; }
  return how === 'default' ? '' : `${place.name}, ${place.province}`;
};
const signal = () => ({
  id: signal.id ??= crypto.randomUUID?.() ?? `t-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`, at: Date.now(), practice: drill(), point,
  where: $('where').value.trim(), people: Math.round(+$('people').value), phone: $('phone').value.trim(), place: nearName(),
  needs: [...document.querySelectorAll('#needs input:checked')].map((i) => i.value), website: $('website').value,
});
$('needs').append(...NEEDS.map((n, i) => el('label', { htmlFor: `need-${i}` }, el('input', { type: 'checkbox', id: `need-${i}`, value: n }), needName(n))));
function fillSos() {
  const d = drill();
  $('practice').hidden = !d; $('call').hidden = d; $('call-off').hidden = !d; $('other-calls').hidden = d;
  const text = smsText(signal()); $('sms-text').textContent = text; if (isEn()) $('sms-en').textContent = smsMeaning(signal()); $('sms').href = smsLink(text, $('to').value);
  $('sos-locate').textContent = point ? t('Lấy lại vị trí', 'Update my location') : t('Lấy vị trí của tôi', 'Get my location');
  $('sos-point').textContent = point ? t(`Đã có vị trí ${coords(point)}, sai số khoảng ${Math.round(point.acc)} m.`, `Location found: ${coords(point)}, within about ${Math.round(point.acc)} m.`) : $('sos-point').dataset.why ?? t('Vị trí chỉ lấy khi bấm nút này.', 'Your location is read only when you press this button.');
}
function openSos(practising) {
  realNow = false; wasDrill = practising; point = !practising && spot ? { lat: spot.lat, lon: spot.lon, acc: spot.acc } : null;
  $('to').value = memory.get('to') ?? ''; fillSos(); mailState(); $('sos-dialog').showModal(); $('sos-dialog').scrollTop = 0;
}
$('sos').onclick = (e) => { e.preventDefault(); openSos(false); };
$('drill').onclick = () => openSos(true);
for (const [id, d] of [['people-less', -1], ['people-more', 1]]) $(id).onclick = () => { $('people').value = Math.min(500, Math.max(1, Math.round(+$('people').value || 1) + d)); signal.id = undefined; fillSos(); };
$('share').hidden = !navigator.share; $('share').onclick = () => navigator.share({ text: $('sms-text').textContent }).catch(() => {});
$('real').onclick = () => { realNow = true; fillSos(); $('call').focus(); };
$('sos-dialog').oninput = (e) => { if (e.target.id === 'to') memory.set('to', e.target.value); signal.id = undefined; fillSos(); };
$('sos-dialog').addEventListener('close', () => { point = null; delete $('sos-point').dataset.why; }); // không giữ vị trí sau khi đóng
$('sos-locate').onclick = async () => {
  $('sos-point').textContent = t('Đang tìm vị trí. Nếu máy hỏi, hãy cho phép.', 'Finding your location. If asked, choose Allow.');
  try { point = await askPosition(); signal.id = undefined; await getList().catch(() => {}); } catch { point = null; $('sos-point').dataset.why = t('Không lấy được vị trí. Hãy ghi rõ chỗ ở vào ô dưới đây, và nói khi gọi 112.', 'Location was not found. Write where you are in the box below, and say it when you call 112.'); }
  fillSos();
};
function mailState(kind = null, extra) {
  const w = box.get(); const out = $('mail-state');
  if (!kind && w) kind = 'waiting';
  const say = (cls, title, text, ...kids) => out.replaceChildren(el('div', { className: `say ${cls}` }, el('b', { textContent: title }), el('p', { textContent: text }), ...kids));
  if (!kind) out.replaceChildren();
  if (kind === 'problems') say('bad', t('Chưa gửi', 'Not sent'), extra.join(' '));
  if (kind === 'sending') say('', t('Đang gửi', 'Sending'), t('Đừng đóng trang.', 'Keep this page open.'));
  if (kind === 'received') say('ok', t(`Hộp thư diễn tập đã nhận lúc ${clock(extra)}`, `The drill mailbox received it at ${clock(extra)}`), t('Đây chỉ là diễn tập. Không có đội cứu hộ nào đang tới. Cần cứu thật thì gọi 112.', 'This is only a drill. No rescue team is on the way. If you really need rescue, call 112.'));
  if (kind === 'refused') say('bad', t('Chưa gửi được', 'Could not send'), `${extra} ${t('Cần cứu thật thì gọi 112.', 'If you really need rescue, call 112.')}`);
  if (kind === 'off') say('bad', t('Kênh thư chưa bật', 'Email is not switched on'), t('Khi bật, hộp thư diễn tập sẽ nhận nội dung này:', 'Once it is on, the drill mailbox will receive this text:'), el('p', { className: 'quote', textContent: `[DIỄN TẬP] ${smsText({ ...signal(), practice: false }).replace('CAN CUU. ', '')}` }));
  if (kind === 'waiting') say('bad', t('Mất mạng, chưa gửi được', 'No connection, not sent'), t('Máy sẽ tự gửi lại khi có mạng nếu trang này còn mở. Đừng chờ: gọi 112 hoặc nhắn tin.', 'It will retry when the connection returns, if this page stays open. Do not wait: call 112 or send a text.'), el('button', { type: 'button', className: 'wide', textContent: t('Thôi không gửi nữa', 'Cancel sending'), onclick: () => { box.clear(); mailState(); } }));
}
async function deliver(body) {
  const r = await send(body, ENDPOINT);
  if (r.state === 'waiting') { box.put(body); mailState('waiting'); return; }
  box.clear(); if (r.state === 'received') signal.id = undefined;
  mailState(r.state, r.at ?? r.why);
}
$('mail').onclick = async () => {
  const s = signal(); const bad = problems(s); if (bad.length) { mailState('problems', bad); return; }
  $('mail').disabled = true; mailState('sending'); try { await deliver(payload(s)); } finally { $('mail').disabled = false; }
};
let retrying = false;
async function retry() { const b = box.get(); if (!b || retrying || !navigator.onLine) return; retrying = true; try { await deliver(b); } finally { retrying = false; } }

// ---------- Chạy ----------
for (const a of document.querySelectorAll('.lang')) a.addEventListener('click', () => memory.set('lang', isEn() ? 'vi' : 'en'));
function notice() {
  const n = $('notice'); n.hidden = navigator.onLine;
  n.textContent = t('Đang mất mạng. Số liệu không cập nhật được. Vẫn gọi và nhắn tin được nếu còn sóng điện thoại.', 'You are offline. Data cannot update. Calls and texts still work if you have phone signal.');
}
addEventListener('online', () => { notice(); refresh(true); nation.refresh(); retry(); });
addEventListener('offline', () => { notice(); render(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { render(); refresh(); refreshSpot(); follow(); nation.refresh(); } });
setInterval(() => { render(); if (!document.hidden) { refresh(); refreshSpot(); follow(); nation.refresh(); retry(); } }, MINUTE);
// Để trang hiện xong rồi mới tải phần giữ cho lúc mất mạng.
if ('serviceWorker' in navigator) setTimeout(() => navigator.serviceWorker.register('sw.js').catch(() => {}), 6000);
notice(); restore(); render(); refresh(); nation.refresh(); retry(); setTimeout(lowLine, 2500);
// Đã cho phép từ trước thì lấy vị trí luôn; chưa thì chỉ mời, không bật hộp hỏi khi mới vào.
{
  const p = navigator.permissions?.query({ name: 'geolocation' }); const ask = () => invite('ask');
  if (p) p.then((r) => (r.state === 'granted' ? (how === 'chosen' ? follow(true) : useLocation(true)) : r.state === 'denied' ? invite('denied') : ask())).catch(ask); else ask();
}
