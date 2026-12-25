import { DEFAULT, around, fullName, inline, label, locate, readPlaces, search } from './ban-do/places.js';
import { assess, HAZARDS, LEVELS, MAX_AGE } from './ban-do/risk.js';
import * as sources from './ban-do/sources.js';
import { AREAS, REPLAY, areaFor, cellOf, compare, decode, depthAt, stage } from './ban-do/flood.js';
import { ground, draw, clampView, DEPTHS, RIVER, SAT } from './ban-do/map.js';
import { latest, pixels } from './ban-do/satellite.js';
import { NEEDS, coords, outbox, payload, problems, send, showSos, smsLink, smsText } from './ban-do/sos.js';
import { country } from './ban-do/country.js';
import { ago, clock, dayText, vn, when } from './ban-do/time.js';
import { ENDPOINT } from './config.js';

const MINUTE = 60e3; const HOUR = 60 * MINUTE;
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k != null)); return e; };
const memory = {
  get(k) { try { return JSON.parse(localStorage.getItem(`blb3-${k}`)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(`blb3-${k}`, JSON.stringify(v)); } catch { /* chế độ riêng tư hoặc hết chỗ: bỏ qua */ } },
};
async function file(path) { const res = await fetch(path); if (!res.ok) throw new Error(`Thiếu tệp ${path}`); return res; }

// Danh sách 3.321 xã chỉ tải khi cần: tìm nơi, lấy vị trí hoặc xem bản đồ cả nước.
let list = null; let listJob = null;
const getList = () => (listJob ??= file('maps/xa.json').then((r) => r.json()).then((raw) => (list = readPlaces(raw))).catch((e) => { listJob = null; throw e; }));
const borders = async (pcode) => (await file(`maps/xa/${pcode}.json`)).json();

// ---------- Trạng thái ----------
// how: default (mới vào, đang ở Đồng Hới), chosen (tự chọn xã), here (theo vị trí của máy)
const saved = memory.get('noi');
let place = saved?.place?.id && saved.place.province ? saved.place : DEFAULT; let how = place === DEFAULT ? 'default' : saved.how;
let data = {}; const failed = {};
let area = areaFor(place) ?? 'le-thuy'; let mode = 'satellite';
let day = 13; let tryLevel = 2; let satDate = 'now'; let playing = null;
let view = { x: 0.5, y: 0.5, z: 1 }; let me = null; let here = null; // here: vị trí thật của máy, chỉ giữ khi trang còn mở
// Nơi máy đo được, dùng cho nút cầu cứu; không đổi khi xem xã khác. own: số liệu riêng của xã đó.
let spot = null; let sosOn = false; const NEAR = 3000; const HOLD = 24 * HOUR;
const grids = {}; const bases = {}; const live = {};
const STORED = { at: Date.parse('2026-12-17T11:04:33Z') };
const metres = (d) => (d < 1 ? d.toFixed(1) : (Math.round(d * 2) / 2).toFixed(1)).replace('.', ',');

// ---------- Mức nguy hiểm ----------
const SOURCES = {
  official: { name: 'Lũ quét, sạt lở: Trung tâm Dự báo khí tượng thủy văn quốc gia', how: 'Danh sách xã có nguy cơ trong sáu giờ tới trên cả nước, cập nhật mỗi giờ.', every: 20 * MINUTE },
  river: { own: true, name: 'Lũ sông: mô hình GloFAS của Copernicus, qua Open-Meteo', how: 'Mô hình toàn cầu tính mỗi ngày một lần, không phải trạm đo. Có thể lệch vài ngày, bỏ sót sông nhỏ, không biết hồ chứa xả lũ và triều cường.', every: 3 * HOUR },
  weather: { own: true, name: 'Mưa, gió: Open-Meteo', how: 'Mô hình thời tiết, tính lại nhiều lần trong ngày. Không phải máy đo tại xã.', every: 30 * MINUTE },
  sea: { own: true, name: 'Sóng biển: Open-Meteo', how: 'Mô hình sóng ngoài khơi gần xã nhất. Chỉ xét ở xã ven biển và đảo.', every: 3 * HOUR },
  storms: { name: 'Bão: GDACS (Liên hợp quốc và Ủy ban châu Âu)', how: 'Vị trí tâm bão mới nhất. Áp thấp nhiệt đới yếu có thể chưa có trong danh sách.', every: HOUR },
  quakes: { name: 'Động đất: Cục Khảo sát địa chất Mỹ (USGS)', how: 'Có sau động đất vài phút tới vài chục phút. Không báo trước được động đất, chưa theo dõi sóng thần.', every: 5 * MINUTE },
};
const FROM = { slide: 'official', river: 'river', rain: 'weather', wind: 'weather', sea: 'sea', storm: 'storms', quake: 'quakes' };
/** Nguồn nào cần cho nơi đang xem. */
const needed = (s) => !(s === 'sea' && !place.coast) && !(s === 'river' && place.far);

function gauge(level) {
  const colors = ['#5fb4cc', '#f4c430', '#ef7d22', '#c3161f']; const h = 38; const top = 12;
  const parts = [];
  if (level != null) { const y = top + (3 - level) * h + h / 2; parts.push(`<path class="water" d="M0 ${y}q11.5-7 23 0t23 0 23 0 23 0V190H0Z"/>`); }
  parts.push(`<rect class="post" x="28" y="${top - 6}" width="36" height="${h * 4 + 12}" rx="4"/>`);
  for (let i = 3; i >= 0; i--) {
    const y = top + (3 - i) * h; const on = level != null && i <= level;
    parts.push(`<rect x="32" y="${y + 1.5}" width="28" height="${h - 3}" fill="${on ? colors[i] : '#dfe5e7'}"/><text x="46" y="${y + h / 2 + 6}" class="${on && i === 3 ? 'light' : ''}">${i + 1}</text>`);
  }
  if (level == null) parts.push(`<text x="46" y="${top + 2 * h + 14}" class="ask">?</text>`);
  $('gauge').innerHTML = parts.join('');
  $('gauge').setAttribute('aria-label', level == null ? 'Chưa có mức' : `Mức ${level + 1} trên 4: ${LEVELS[level]}`);
}

const STEP = ['Chưa thấy', 'Chú ý', 'Nguy hiểm', 'Rất nguy hiểm'];
function render() {
  const t = Date.now();
  $('place-name').textContent = place.name;
  const { risks, overall } = assess(place, data, t);
  const loading = !Object.keys(data).length && !Object.keys(failed).length;
  // Trong lúc nguồn cuối cùng còn đang tải thì chưa kết luận là thiếu số liệu.
  const waiting = loading || (overall.level == null && overall.gaps.some((k) => !data[FROM[k]] && !failed[FROM[k]]));
  $('top').dataset.level = waiting ? 'wait' : overall.level ?? 'none';
  $('status-for').textContent = fullName(place);
  $('title').textContent = waiting ? 'Đang lấy số liệu' : overall.title;
  $('cause').textContent = waiting ? '' : overall.level > 0 ? overall.cause.map((k) => risks[k].text).join(' ') : overall.gaps.length ? `Đang thiếu: ${overall.gaps.map((k) => HAZARDS[k].toLowerCase()).join(', ')}.` : overall.boats ? 'Riêng ngoài biển sóng cao, nguy hiểm cho thuyền nhỏ.' : '';
  $('advice').textContent = waiting ? '' : overall.advice;
  const times = Object.values(data).filter(Boolean).map((s) => s.at);
  $('stamp').textContent = times.length ? `Số liệu lúc ${when(Math.max(...times))}` : '';
  gauge(waiting ? null : overall.level);
  const open = new Set([...document.querySelectorAll('#risks details[open]')].map((d) => d.dataset.k));
  $('risks').replaceChildren(...Object.entries(risks).map(([k, r]) => {
    const s = FROM[k]; const src = data[s]; const busy = !src && !failed[s];
    const word = r.level != null ? STEP[r.level] : r.state === 'none' ? 'Không theo dõi' : busy ? 'Đang lấy' : 'Không có số liệu';
    const d = el('details', {}, el('summary', {},
      el('span', { className: 'steps', ariaHidden: 'true' }, ...[0, 1, 2, 3].map((i) => el('i', { className: r.level != null && i <= r.level ? `l${r.level}` : '' }))),
      el('span', { className: 'what' }, el('b', { textContent: HAZARDS[k] }), el('span', { textContent: busy ? 'Đang lấy số liệu.' : r.text })),
      el('strong', { className: `word w${r.level ?? 'x'}`, textContent: word })),
    el('p', { textContent: r.detail ?? '' }),
    el('p', { className: 'small', textContent: `${SOURCES[s].name}.${r.level != null && src ? ` Lúc ${when(src.at)}, ${ago(src.at)}.` : ''}` }));
    d.dataset.k = k; d.open = open.has(k); return d;
  }));
  $('far-note').hidden = !place.far;
  renderSources(); renderSos();
}

function renderSources() {
  const row = (name, about, ok, state) => el('div', { className: `src ${ok ? 'ok' : 'off'}` }, el('b', { textContent: name }), el('span', { className: 'state', textContent: state }), el('p', { className: 'small', textContent: about }));
  const rows = Object.entries(SOURCES).filter(([s]) => needed(s)).map(([s, v]) => {
    const d = data[s]; const fresh = d && Date.now() - d.at <= MAX_AGE[s];
    return row(v.name, v.how, fresh, fresh ? `Cập nhật ${when(d.at)}, ${ago(d.at)}` : d ? `Quá cũ (${when(d.at)}), không dùng` : failed[s] ? 'Không lấy được' : 'Đang lấy');
  });
  const s = live[area] ?? STORED;
  rows.push(row('Vệ tinh thời tiết: Himawari-9 của Cơ quan Khí tượng Nhật Bản', 'Thấy mây và bão trên cả nước, không thấy nhà cửa hay mặt nước.', true, 'Mười phút một ảnh, giờ chụp ghi trên bản đồ'));
  rows.push(row('Vệ tinh ra-đa: Sentinel-1 của Copernicus, qua Microsoft Planetary Computer', 'Nhìn xuyên mây và ban đêm, nhưng mỗi nơi chỉ được chụp vài ngày một lần, nên không dùng để báo nước đang lên.', true, `Ảnh ${AREAS[area].name}: ${clock(s.at)} ngày ${dayText(s.at)}`));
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
  const a = areaFor(p); if (a) { area = a; me = null; view = { x: 0.5, y: 0.5, z: 1 }; }
  render(); showMap(); nation.paint(); refresh(); refreshSpot();
}
function openPlace(pcode) {
  $('place-find').value = ''; $('place-province').value = ''; $('place-commune').hidden = true; $('place-dialog').showModal(); listPlaces();
  getList().then(() => { fillProvinces(); listPlaces(); if (typeof pcode === 'string') { $('place-province').value = pcode; $('place-province').onchange(); $('place-commune').focus(); } }).catch(() => { $('place-hint').textContent = 'Chưa tải được danh sách xã. Kiểm tra mạng rồi thử lại.'; });
}
$('place').onclick = () => openPlace();
const pickPlace = (p) => { setPlace(p, 'chosen'); if ($('place-dialog').open) $('place-dialog').close(); $('top').scrollIntoView({ block: 'center' }); };
function listPlaces() {
  const q = $('place-find').value.trim(); const found = list && q ? search(list, q) : [];
  $('place-hint').textContent = !list ? 'Đang tải danh sách xã.' : !q ? '' : found.length ? '' : 'Không thấy xã nào có tên này. Thử gõ tên mới sau khi sắp xếp tháng 7/2025.';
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
  $('place-commune').replaceChildren(el('option', { value: '', textContent: 'Chọn xã, phường, đặc khu' }), ...own.map((p) => el('option', { value: p.id, textContent: label(p) })));
};
$('place-commune').onchange = (e) => { const p = list.find((x) => x.id === e.target.value); if (p) pickPlace(p); };

const askPosition = () => new Promise((ok, no) => {
  if (!navigator.geolocation) { no(new Error()); return; }
  navigator.geolocation.getCurrentPosition((p) => ok({ lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy }), no, { enableHighAccuracy: true, timeout: 20000, maximumAge: 30000 });
});
/** Dải mời bật vị trí ở ngay trên bản đồ. Hộp hỏi của máy chỉ hiện sau khi người dùng bấm nút ở đây. */
function invite(state, extra = '') {
  const box = $('invite'); box.hidden = !state; if (!state) return;
  const go = ['Dùng vị trí', () => useLocation()]; const choose = ['Chọn xã', () => openPlace()];
  const [text, button] = {
    ask: [`Đang xem ${place.name}. Bật vị trí để xem đúng chỗ mình và có nút cầu cứu khi nơi đó nguy hiểm.`, go],
    finding: ['Đang tìm vị trí. Nếu máy hỏi, hãy bấm cho phép.', null],
    denied: [`Máy chưa cho lấy vị trí, nên vẫn xem ${place.name}. Bật lại trong cài đặt trình duyệt, hoặc chọn xã.`, choose],
    failed: [`Chưa lấy được vị trí, nên vẫn xem ${place.name}.`, ['Thử lại', () => useLocation()]],
    outside: [`Vị trí này ở ngoài Việt Nam, nên vẫn xem ${place.name}.`, choose],
    vague: [`Vị trí chỉ gần đúng, sai số khoảng ${extra} km, nên chưa có nút cầu cứu. Bật vị trí chính xác cho trình duyệt rồi thử lại.`, ['Thử lại', () => useLocation()]],
    rough: [`Vị trí chỉ gần đúng. Nếu ${inline(place)} chưa phải nơi đang đứng, hãy chọn lại.`, choose],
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
async function useLocation() {
  if (asking) return; asking = true; $('locate-note').textContent = 'Đang tìm vị trí. Nếu máy hỏi, hãy bấm cho phép.'; invite('finding');
  try {
    const p = await askPosition(); const found = await locate(await getList(), p, borders);
    if (!found) { invite('outside'); $('locate-note').textContent = 'Vị trí này ở ngoài Việt Nam. Hãy tự chọn xã.'; return; }
    pinpoint(p, found); here = { lat: p.lat, lon: p.lon }; setPlace(found.place, 'here');
    if (cellOf(AREAS[area], p) >= 0) { me = here; paint(); }
    if (p.acc > NEAR) invite('vague', Math.round(p.acc / 1000)); else invite(found.exact ? null : 'rough');
    $('locate-note').textContent = ''; if ($('place-dialog').open) $('place-dialog').close();
  } catch (e) { const no = e?.code === 1; invite(no ? 'denied' : 'failed'); $('locate-note').textContent = no ? 'Máy chưa cho phép lấy vị trí. Hãy chọn xã ở dưới.' : 'Chưa lấy được vị trí. Hãy chọn xã ở dưới.'; } finally { asking = false; }
}
$('locate').onclick = () => useLocation();
for (const d of document.querySelectorAll('dialog')) { d.querySelector('.close').onclick = () => d.close(); d.onclick = (e) => { if (e.target === d) d.close(); }; }

// ---------- Cả nước ----------
const seg = (box, items, current, pick) => box.replaceChildren(...Object.entries(items).map(([k, name]) => { const b = el('button', { type: 'button', textContent: name, onclick: () => pick(k) }); b.setAttribute('aria-pressed', String(k === current)); return b; }));
const nation = country({ el, seg, file, memory, getList, shared: () => data, failed: () => failed, current: () => here ?? place, choose: pickPlace, openPlace });

// ---------- Bản đồ ----------
const START = { 'le-thuy': { lat: 17.224, lon: 106.789 }, 'dong-ha': { lat: 16.816, lon: 107.1 }, 'dong-hoi': { lat: 17.469, lon: 106.622 } };
const MODES = { satellite: 'Vệ tinh', replay: 'Lũ 2020', try: 'Thử nước' };
const dayMs = (i) => Date.parse(`${REPLAY.start}T05:00:00Z`) + i * 24 * HOUR;
const levelNow = () => (mode === 'replay' ? stage(AREAS[area], REPLAY[area][day]) : mode === 'try' ? tryLevel : 0);

async function grid(id) {
  if (!grids[id]) grids[id] = (async () => {
    const g = decode(await pixels(await (await file(`maps/${AREAS[id].file}.png`)).blob())); bases[id] = ground(g); return g;
  })().catch((e) => { delete grids[id]; throw e; });
  return grids[id];
}
let current = null;
const labels = (a) => { const [w, s, e, n] = a.bbox; return (list ?? [place]).filter((p) => p.lon > w && p.lon < e && p.lat > s && p.lat < n); };
async function showMap() {
  stop();
  const id = area;
  if (!me || cellOf(AREAS[id], me) < 0) { me = here && cellOf(AREAS[id], here) >= 0 ? here : cellOf(AREAS[id], place) >= 0 ? { lat: place.lat, lon: place.lon } : { ...START[id] }; }
  getList().then(() => paint()).catch(() => {});
  $('map-note').textContent = areaFor(place) ? '' : `Chưa có mô phỏng nước dâng cho ${inline(place)}, ${place.province}. Hiện chỉ có ba vùng ở Quảng Trị dưới đây.`;
  seg($('areas'), Object.fromEntries(Object.entries(AREAS).map(([k, a]) => [k, a.name])), area, (k) => { area = k; me = null; view = { x: 0.5, y: 0.5, z: 1 }; showMap(); renderSources(); });
  seg($('modes'), MODES, mode, (k) => { mode = k; showMap(); });
  buildControls();
  try { const g = await grid(id); if (id !== area) return; current = g; paint(); } catch { current = null; $('readout').textContent = 'Không mở được bản đồ. Kiểm tra mạng rồi tải lại trang.'; return; }
  if (mode === 'satellite' && !live[id]) latest(AREAS[id], current).then((r) => { live[id] = r; if (id === area) { buildControls(); paint(); renderSources(); } }).catch(() => { /* giữ ảnh kèm sẵn, có ghi ngày */ });
}

function buildControls() {
  const box = $('controls'); const s = live[area] ?? STORED;
  if (mode === 'satellite') { seg(box, { now: `Ảnh ${dayText(s.at)}`, flood: 'Lũ 18/10/2020' }, satDate, (k) => { satDate = k; buildControls(); paint(); }); box.className = 'seg'; }
  if (mode === 'replay') {
    const q = REPLAY[area]; const most = Math.max(...q);
    const bars = el('div', { className: 'bars' }, ...q.map((v, i) => { const b = el('button', { type: 'button', ariaLabel: `Ngày ${vn(dayMs(i)).getUTCDate()}/10`, onclick: () => { stop(); setDay(i); } }, el('i')); b.firstChild.style.height = `${Math.max(3, (v / most) * 100)}%`; return b; }));
    box.className = 'replay';
    box.replaceChildren(el('button', { id: 'play', type: 'button', className: 'play', textContent: playing ? 'Dừng' : 'Chạy', onclick: () => (playing ? stop() : play()) }), bars, el('p', { className: 'axis' }, el('span', { textContent: '5/10' }), el('span', { textContent: 'Nước sông mỗi ngày' }), el('span', { textContent: '24/10' })));
  }
  if (mode === 'try') {
    const r = el('input', { id: 'level', type: 'range', min: 0, max: 7, step: 0.5, value: tryLevel, oninput: (e) => { tryLevel = +e.target.value; paint(); } });
    box.className = 'try'; box.replaceChildren(el('label', { htmlFor: 'level', textContent: 'Kéo để nước sông dâng lên' }), r, el('p', { className: 'axis' }, el('span', { textContent: 'Ngày thường' }), el('span', { textContent: 'Dâng 7 m' })));
  }
}
const setDay = (i) => { day = i; paint(); };
function play() { if (day >= REPLAY[area].length - 1) day = 0; playing = setInterval(() => { if (day >= REPLAY[area].length - 1) stop(); else setDay(day + 1); }, 900); $('play').textContent = 'Dừng'; paint(); }
function stop() { clearInterval(playing); playing = null; if ($('play')) $('play').textContent = 'Chạy'; }

let practice = false; 
function paint() {
  if (!current) return;
  const a = AREAS[area]; const h = levelNow(); const sat = mode === 'satellite'; const s = live[area] ?? STORED;
  const mask = sat ? (satDate === 'now' ? live[area]?.mask ?? current.satNow : current.sat2020) : null;
  draw($('canvas'), { grid: current, base: bases[area], area: a, view, level: h, mask, places: labels(a), me });
  $('map').classList.toggle('sim', !sat);
  const date = satDate === 'now' ? s.at : Date.parse('2020-10-18T11:05:19Z');
  $('tape').textContent = sat ? `Ảnh vệ tinh ${clock(date)} ngày ${dayText(date)}` : mode === 'replay' ? `MÔ PHỎNG lũ ngày ${vn(dayMs(day)).getUTCDate()}/10/2020, không phải hiện nay` : 'MÔ PHỎNG, không phải hiện nay';
  document.querySelectorAll('.bars button').forEach((b, i) => b.classList.toggle('on', i === day));
  const i = cellOf(a, me); const d = i >= 0 ? depthAt(current, i, h) : 0;
  practice = !sat && d >= 0.5;
  $('readout').textContent = sat ? (current.river[i] ? 'Chỗ đánh dấu là sông, hồ hoặc biển.' : mask[i] ? 'Chỗ đánh dấu: vệ tinh thấy mặt nước.' : 'Chỗ đánh dấu: vệ tinh không thấy mặt nước lúc chụp. Nước dưới tán cây, giữa nhà cửa có thể bị sót.')
    : current.river[i] ? 'Chỗ đánh dấu là sông, hồ hoặc biển.' : d ? `Chỗ đánh dấu ngập khoảng ${metres(d)} m trong mô phỏng.` : 'Chỗ đánh dấu chưa ngập trong mô phỏng.';
  $('readout').dataset.deep = practice ? 'yes' : '';
  const key = (color, text, sim) => el('li', {}, Object.assign(el('i', { className: sim ? 'striped' : '' }), { style: `--c:${color}` }), text);
  $('legend').replaceChildren(key(RIVER, 'Sông, hồ, biển'), ...(sat ? [key(SAT, 'Mặt nước vệ tinh thấy thêm, gồm cả ruộng ngập')] : DEPTHS.map((k) => key(k.color, `Ngập mô phỏng ${k.text}`, true))));
  const c = mode === 'replay' && day === 13 ? compare(current, h) : null;
  $('map-source').textContent = sat ? 'Chạm vào bản đồ để đặt dấu. Ảnh ra-đa Sentinel-1, ô khoảng 120 m.'
    : `Chạm vào bản đồ để đặt dấu. ${c ? `Ngày này có ảnh vệ tinh để so: vùng mô phỏng trùm ${Math.round(c.covered * 100)}% vùng nước vệ tinh thấy, còn ${Math.round(c.confirmed * 100)}% vùng mô phỏng được vệ tinh xác nhận. ` : ''}Mực nước chỉ là ước tính từ địa hình và lượng nước sông, sai số vài mét, không dùng để quyết định ở lại hay đi.`;
  renderSos();
}

const canvas = $('canvas'); let drag = null;
const toPoint = (e) => { const r = canvas.getBoundingClientRect(); const v = clampView(view); const [w, s, ea, n] = AREAS[area].bbox; const fx = v.x + ((e.clientX - r.left) / r.width - 0.5) / v.z; const fy = v.y + ((e.clientY - r.top) / r.height - 0.5) / v.z; return { lon: w + fx * (ea - w), lat: n - fy * (n - s) }; };
canvas.onpointerdown = (e) => { drag = { x: e.clientX, y: e.clientY, view: clampView(view), moved: false }; };
canvas.onpointermove = (e) => {
  if (!drag) return; const dx = e.clientX - drag.x; const dy = e.clientY - drag.y; if (Math.hypot(dx, dy) > 8) drag.moved = true;
  if (drag.moved && view.z > 1) { const r = canvas.clientWidth; view = clampView({ z: view.z, x: drag.view.x - dx / r / view.z, y: drag.view.y - dy / r / view.z }); paint(); }
};
canvas.onpointerup = (e) => { if (drag && !drag.moved) { me = toPoint(e); paint(); } drag = null; };
canvas.onpointercancel = () => { drag = null; };
canvas.onkeydown = (e) => { const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!step) return; e.preventDefault(); const p = { lon: me.lon + step[0] * 0.003, lat: me.lat + step[1] * 0.003 }; if (cellOf(AREAS[area], p) >= 0) { me = p; paint(); } };
const zoom = (k) => { const z = Math.min(6, Math.max(1, view.z * k)); const [w, s, e, n] = AREAS[area].bbox; view = k > 1 && view.z === 1 ? clampView({ z, x: (me.lon - w) / (e - w), y: (n - me.lat) / (n - s) }) : clampView({ ...view, z }); canvas.style.touchAction = z > 1 ? 'none' : 'pan-y'; paint(); };
$('zoom-in').onclick = () => zoom(1.6); $('zoom-out').onclick = () => zoom(1 / 1.6);
new ResizeObserver(() => paint()).observe(canvas);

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
  $('sos-hint').textContent = spot && spot.place.id !== place.id ? `Đang đứng ở ${inline(spot.place)}. Gọi 112, nhắn vị trí` : 'Gọi 112, nhắn vị trí';
  $('drill').hidden = !practice || show;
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
$('needs').append(...NEEDS.map((n, i) => el('label', { htmlFor: `need-${i}` }, el('input', { type: 'checkbox', id: `need-${i}`, value: n }), n)));
function fillSos() {
  const d = drill();
  $('practice').hidden = !d; $('call').hidden = d; $('call-off').hidden = !d; $('other-calls').hidden = d;
  const text = smsText(signal()); $('sms-text').textContent = text; $('sms').href = smsLink(text, $('to').value);
  $('sos-locate').textContent = point ? 'Lấy lại vị trí' : 'Lấy vị trí của tôi';
  $('sos-point').textContent = point ? `Đã có vị trí ${coords(point)}, sai số khoảng ${Math.round(point.acc)} m.` : $('sos-point').dataset.why ?? 'Vị trí chỉ lấy khi bấm nút này.';
}
function openSos(practising) {
  realNow = false; wasDrill = practising; point = !practising && spot ? { lat: spot.lat, lon: spot.lon, acc: spot.acc } : null;
  $('to').value = memory.get('to') ?? ''; fillSos(); mailState(); $('sos-dialog').showModal(); $('sos-dialog').scrollTop = 0;
}
$('sos').onclick = (e) => { e.preventDefault(); openSos(false); };
$('drill').onclick = () => openSos(true);
$('real').onclick = () => { realNow = true; fillSos(); $('call').focus(); };
$('sos-dialog').oninput = (e) => { if (e.target.id === 'to') memory.set('to', e.target.value); signal.id = undefined; fillSos(); };
$('sos-dialog').addEventListener('close', () => { point = null; delete $('sos-point').dataset.why; }); // không giữ vị trí sau khi đóng
$('sos-locate').onclick = async () => {
  $('sos-point').textContent = 'Đang tìm vị trí. Nếu máy hỏi, hãy cho phép.';
  try { point = await askPosition(); signal.id = undefined; await getList().catch(() => {}); } catch { point = null; $('sos-point').dataset.why = 'Không lấy được vị trí. Hãy ghi rõ chỗ ở vào ô dưới đây, và nói khi gọi 112.'; }
  fillSos();
};
function mailState(kind = null, extra) {
  const w = box.get(); const out = $('mail-state');
  if (!kind && w) kind = 'waiting';
  const say = (cls, title, text, ...kids) => out.replaceChildren(el('div', { className: `say ${cls}` }, el('b', { textContent: title }), el('p', { textContent: text }), ...kids));
  if (!kind) out.replaceChildren();
  if (kind === 'problems') say('bad', 'Chưa gửi', extra.join(' '));
  if (kind === 'sending') say('', 'Đang gửi', 'Đừng đóng trang.');
  if (kind === 'received') say('ok', `Hộp thư diễn tập đã nhận lúc ${clock(extra)}`, 'Đây chỉ là diễn tập. Không có đội cứu hộ nào đang tới. Cần cứu thật thì gọi 112.');
  if (kind === 'refused') say('bad', 'Chưa gửi được', `${extra} Cần cứu thật thì gọi 112.`);
  if (kind === 'off') say('bad', 'Kênh thư chưa bật', 'Khi bật, hộp thư diễn tập sẽ nhận nội dung này:', el('p', { className: 'quote', textContent: `[DIỄN TẬP] ${smsText({ ...signal(), practice: false }).replace('CAN CUU. ', '')}` }));
  if (kind === 'waiting') say('bad', 'Mất mạng, chưa gửi được', 'Máy sẽ tự gửi lại khi có mạng nếu trang này còn mở. Đừng chờ: gọi 112 hoặc nhắn tin.', el('button', { type: 'button', className: 'wide', textContent: 'Thôi không gửi nữa', onclick: () => { box.clear(); mailState(); } }));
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
function notice() {
  const n = $('notice'); n.hidden = navigator.onLine;
  n.textContent = 'Đang mất mạng. Số liệu không cập nhật được. Vẫn gọi và nhắn tin được nếu còn sóng điện thoại.';
}
addEventListener('online', () => { notice(); refresh(true); nation.refresh(); retry(); });
addEventListener('offline', () => { notice(); render(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { render(); refresh(); refreshSpot(); follow(); nation.refresh(); } });
setInterval(() => { render(); if (!document.hidden) { refresh(); refreshSpot(); follow(); nation.refresh(); retry(); } }, MINUTE);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
notice(); restore(); render(); refresh(); nation.refresh(); showMap(); retry();
// Đã cho phép từ trước thì lấy vị trí luôn; chưa thì chỉ mời, không bật hộp hỏi khi mới vào.
{
  const p = navigator.permissions?.query({ name: 'geolocation' }); const ask = () => invite('ask');
  if (p) p.then((r) => (r.state === 'granted' ? (how === 'chosen' ? follow(true) : useLocation()) : r.state === 'denied' ? invite('denied') : ask())).catch(ask); else ask();
}
