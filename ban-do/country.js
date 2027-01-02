// Màn hình đầu: bản đồ Việt Nam tả tình hình lúc này, tờ tin của từng vùng, và lớp ảnh vệ tinh.
import { around, fullName, inline } from './places.js';
import { join, t } from './lang.js';
import { blankText, hazardName, levelName, advice } from './risk.js';
import { HOME, clamp, draw, fit, project, readOutline, tileStore, unproject } from './vnmap.js';
import { cloud, daylight, frames, radar, radarTime } from './sky.js';
import { causes, hotspots, ranked, regions, samples, summary } from './hot.js';
import { riversAt, seasAt, weatherAt } from './sources.js';
import { CAUTION, FAR, pointText, probe, proneLayer, shareText } from './prone.js';
import { byProvince, cover, coverText, drawFires, group, history, historyText, inVietnam, mwText, pickFire, recent, seenText, sureText } from './fire.js';
import { ago, moment, when } from './time.js';

const MINUTE = 60e3; const HOUR = 60 * MINUTE; const $ = (id) => document.getElementById(id);
const LAYERS = { now: t('Tình hình', 'Warnings'), sky: t('Vệ tinh', 'Satellite'), prone: t('Dễ ngập', 'Flood-prone'), fire: t('Điểm nóng', 'Hot spots') };
const KINDS = { storm: t('Mây dông', 'Storm clouds'), day: t('Ban ngày', 'Daylight'), radar: t('Mặt đất', 'Ground') };
/** Tên ngắn để ghi ngay trên bản đồ. */
const SHORT = { slide: t('Sạt lở, lũ quét', 'Landslide, flash flood'), river: t('Nước sông lên', 'River rising'), rain: t('Mưa to', 'Heavy rain'), wind: t('Gió mạnh', 'Strong wind'), sea: t('Sóng lớn', 'High waves'), storm: t('Bão', 'Storm'), quake: t('Động đất', 'Earthquake') };
const WORD = [0, 1, 2, 3].map((n) => levelName(n).toLowerCase());
const UNTIL = { slide: (w) => t(`Tới khoảng ${when(w.at + 6 * HOUR)}.`, `Until about ${when(w.at + 6 * HOUR)}.`), river: () => t('Trong ba ngày tới.', 'Over the next three days.'), rain: () => t('Tính cả 24 giờ qua và 24 giờ tới.', 'Counting the past 24 hours and the next 24.'), wind: () => t('Trong 24 giờ tới.', 'Over the next 24 hours.'), sea: () => t('Trong 24 giờ tới.', 'Over the next 24 hours.'), storm: () => t('Theo vị trí bão lúc này.', 'Based on where the storm is now.'), quake: () => t('Trong 24 giờ qua.', 'In the past 24 hours.') };

/** Mỗi lớp một câu nói nó cho biết điều gì, hiện dưới tên lớp. */
const ABOUT = { now: t('Mức nguy hiểm từng tỉnh, từng đảo', 'Danger level by province and island'), sky: t('Mây, mưa dông và ảnh ra-đa', 'Clouds, storms and radar'), prone: t('Nơi lũ có thể tràn tới', 'Where floods can reach'), fire: t('Chỗ vệ tinh thấy nóng', 'Where satellites see heat') };
const night = globalThis.matchMedia?.('(prefers-color-scheme:dark)');

/** app: { el, seg, file, memory, getList, shared, failed, current, choose, openPlace, toMap, frame, heard } */
export function country(app) {
  const { el, seg, memory } = app; const canvas = $('sky');
  let layerName = 'now'; let kind = 'storm'; let list = null; let listBad = false; let outline = null; let started = false; let asked = false;
  let view = { ...HOME, z: 0 }; let shots = []; let shotsAt = 0; let shotsBad = false; let film = null; let still = null;
  let earth = null; let earthBad = false; let earthAt = null;
  let fire = null; let fireJob = null; let fireBad = false; let borders = null; // điểm nóng từ hôm qua, đã gộp; borders: ranh giới tỉnh dạng gốc
  let low = null; let lowJob = null; // vùng dễ ngập: danh sách ô ảnh và phần trăm đất của từng xã
  const own = {}; let hot = { spots: [], gaps: [] }; let map = null; let info = {}; let islands = [];
  const tiles = tileStore(() => paint());

  const size = () => [canvas.clientWidth || 340, canvas.clientHeight || 374];
  const sky = () => layerName === 'sky';
  const prone = () => layerName === 'prone';
  const hotspot = () => layerName === 'fire';
  const maxZoom = () => (sky() && kind === 'radar' ? 13 : prone() || hotspot() ? 11.5 : 9.5);
  const pad = () => app.frame().pad;
  const free = () => view.z > fit(...size(), pad()) + 0.05;
  let low0 = null; // độ phóng khi thấy trọn cả nước ở lần vẽ trước: đang ở đó thì khung đổi cỡ vẫn thấy trọn
  const keep = () => { const all = fit(...size(), pad()); if (low0 != null && view.z <= low0 + 0.02) view = { ...view, z: 0 }; low0 = all; view = clamp(view, ...size(), maxZoom(), pad()); canvas.style.touchAction = free() ? 'none' : 'pan-y'; };
  const shot = () => film?.now ?? (kind === 'day' ? daylight(shots).at(-1) : shots.at(-1));
  function layer() {
    if (!sky()) return null;
    if (kind === 'radar') return earth && view.z >= 7.4 ? earth : null;
    const s = shot(); return s ? cloud(s, kind) : null;
  }
  function tape() {
    const s = shot();
    if (kind === 'radar') return earthBad ? t('Không mở được ảnh mặt đất', 'The ground image did not open') : view.z < 7.4 ? t('Phóng to vào một vùng để xem ảnh mặt đất', 'Zoom in to an area to see the ground') : earthAt === null ? t('Đang tìm giờ chụp', 'Finding when it was taken') : earthAt ? t(`Giữa khung chụp lúc ${moment(earthAt)}, ${ago(earthAt)}`, `Centre taken ${moment(earthAt)}, ${ago(earthAt)}`) : t('Hai tuần nay chưa có ảnh ở giữa khung', 'No image of the centre in the past two weeks');
    if (!s) return shotsBad ? t('Không lấy được ảnh mây', 'Cloud images did not load') : kind === 'day' && shots.length ? t('Chưa có ảnh ban ngày', 'No daylight image yet') : t('Đang lấy ảnh mây', 'Loading cloud images');
    const late = Date.now() - s.at > HOUR && kind === 'storm' && !film; const time = `${when(s.at)}, ${ago(s.at)}`;
    return `${kind === 'day' ? t(`Ảnh ban ngày lúc ${time}`, `Daylight image, ${time}`) : t(`Mây lúc ${time}`, `Clouds at ${time}`)}${late ? t('. Ảnh đang chậm', '. Images are running late') : ''}`;
  }
  /** Tối đa bốn nơi nặng nhất được ghi chữ trên bản đồ; toàn mức Chú ý thì ba. */
  const calls = () => { if (!map || view.z >= 7.3) return []; const top = ranked(map); return top.slice(0, top[0]?.level > 1 ? 4 : 3).map((r) => ({ key: r.key, place: r.lead, name: r.name, level: r.level, text: `${SHORT[r.why[0].kind]}: ${WORD[r.level]}` })); };
  function paint() {
    if (!started) return;
    keep();
    const plain = prone() || hotspot(); const fires = hotspot() ? fire?.spots : null;
    info = draw(canvas, { view, dark: Boolean(night?.matches), blocked: app.frame().blocked, layer: layer(), prone: prone() && low ? proneLayer(low, view.z) : hotspot() ? { z: 6, url: () => null } : null, tiles, outline, regions: plain ? null : map, spots: plain ? [] : hot.spots, calls: plain ? [] : calls(), islands: plain ? [] : islands, storms: plain ? [] : (app.shared().storms?.data ?? []).filter((s) => s.lat > 0 && s.lat < 32 && s.lon > 95 && s.lon < 135), me: app.current(), places: list, heat: fires && ((c, v) => drawFires(c, fires, { ...v, round: fire.round })) }) ?? info;
    const bar = $('sky-tape'); bar.hidden = layerName === 'now'; if (sky()) bar.textContent = tape(); if (hotspot()) bar.textContent = fireTape(); if (prone()) bar.textContent = !low ? (lowJob ? t('Đang mở bản đồ vùng dễ ngập', 'Opening the flood-prone map') : t('Không mở được bản đồ vùng dễ ngập', 'The flood-prone map did not open')) : t('Nơi nước lũ có thể tới, không phải tình hình lúc này', 'Where floods can reach, not the situation now');
    bar.classList.toggle('wait', info.want > 0 && info.have + info.bad < info.want);
  }

  // ---------- Lớp ảnh vệ tinh, tắt khi mới vào ----------
  async function loadShots() {
    if (!sky() || Date.now() - shotsAt < 4 * MINUTE) return;
    shotsAt = Date.now();
    try { shots = await frames(); shotsBad = false; } catch { shotsBad = !shots.length; shotsAt = 0; }
    paint();
  }
  async function loadEarth() { if (!earth) { try { earth = await radar(); earthBad = false; } catch { earthBad = true; } } paint(); askTime(); }
  function askTime() {
    if (!sky() || kind !== 'radar' || view.z < 7.4) return;
    clearTimeout(still); earthAt = null;
    still = setTimeout(async () => { const p = unproject(view); try { earthAt = (await radarTime(p)) ?? false; } catch { earthAt = false; } paint(); }, 500);
  }
  function setLayer(k) {
    stop(); layerName = k; seg($('layers'), LAYERS, k, setLayer);
    [...$('layers').children].forEach((b, i) => { const id = Object.keys(LAYERS)[i]; b.dataset.k = id; b.append(el('small', { textContent: ABOUT[id] })); });
    $('sky-box').hidden = !sky(); $('legend-now').hidden = layerName !== 'now'; $('prone-box').hidden = !prone(); $('fire-box').hidden = !hotspot(); $('tap-now').hidden = layerName !== 'now';
    if (sky()) setKind(kind); else { if (prone()) loadLow(); if (hotspot()) loadFires(); paint(); }
  }
  function setKind(k) {
    stop(); kind = k; seg($('sky-kinds'), KINDS, kind, setKind);
    $('sky-play').hidden = kind !== 'storm';
    $('sky-help').textContent = {
      storm: t('Chỗ xanh, vàng, đỏ là đỉnh mây rất cao, dễ có mưa dông. Mười phút có một ảnh mới, xem được cả ban đêm. Nguồn: vệ tinh Himawari-9, Cơ quan Khí tượng Nhật Bản.', 'Blue, yellow and red mark very high cloud tops, where thunderstorms are likely. A new image comes every ten minutes, day and night. Source: Himawari-9, Japan Meteorological Agency.'),
      day: t('Nhìn như mắt thường từ trên cao. Ban đêm thì hiện ảnh cuối buổi chiều. Nguồn: vệ tinh Himawari-9, Cơ quan Khí tượng Nhật Bản.', 'What the eye would see from above. At night you see the last afternoon image. Source: Himawari-9, Japan Meteorological Agency.'),
      radar: t('Vệ tinh nhìn xuyên mây; chỗ tối thường là mặt nước. Mỗi nơi vài ngày mới có một ảnh, nên đây không phải lúc này. Nguồn: Sentinel-1 của Copernicus, qua Microsoft Planetary Computer.', 'Radar sees through clouds; dark areas are usually water. Each place gets an image only every few days, so this is not live. Source: Copernicus Sentinel-1, through Microsoft Planetary Computer.'),
    }[kind];
    if (kind === 'radar') { if (view.z < 9) view = { ...project(app.current()), z: 9.5 }; loadEarth(); } else loadShots();
    paint();
  }
  /** Chạy lại ba giờ mây, mỗi khung cách 30 phút. Chờ khung tải xong mới sang khung sau. */
  function play() {
    if (film) { stop(); paint(); return; }
    const last = shots.at(-1); if (!last) return;
    const run = shots.filter((s) => last.at - s.at <= 3 * HOUR && (last.at - s.at) % (30 * MINUTE) === 0); if (run.length < 2) return;
    let i = 0; let waited = 0; film = { now: run[0], timer: 0 }; $('sky-play').textContent = t('Dừng', 'Stop');
    const step = () => {
      if (info.have + info.bad < info.want && waited < 8) { waited++; paint(); return; }
      waited = 0; if (i === run.length - 1) { stop(); paint(); return; } film.now = run[++i]; paint();
    };
    paint(); film.timer = setInterval(step, 700);
  }
  function stop() { if (film) clearInterval(film.timer); film = null; $('sky-play').textContent = t('Xem mây ba giờ qua', 'Play the past three hours'); }
  $('sky-play').onclick = play;

  // ---------- Tình hình ----------
  const pack = (r) => ({ at: r.at, data: r.data.map(({ place, ...x }) => ({ id: place.id, ...x })) });
  const unpack = (r) => { const by = new Map(list.map((p) => [p.id, p])); return { at: r.at, data: r.data.map(({ id, ...x }) => ({ place: by.get(id), ...x })).filter((x) => x.place) }; };
  const tried = {};
  async function pull(key, every, run) {
    if (!own[key]) { const old = memory.get(`vn-${key}`); if (old?.data) { own[key] = unpack(old); count(); } }
    if (own[key] && Date.now() - own[key].at < every) { tried[key] = true; return; }
    if (tried[key] && Date.now() - tried[key] < 5 * MINUTE) return;
    try { own[key] = await run(samples(list)); memory.set(`vn-${key}`, pack(own[key])); } catch { /* giữ số cũ; quá hạn thì hot.js tự bỏ */ }
    tried[key] = Date.now(); count();
  }
  function count() {
    if (!list) { say(); return; }
    const s = app.shared(); hot = hotspots(list, { official: s.official, storms: s.storms, quakes: s.quakes, weather: own.weather, rivers: own.rivers, seas: own.seas }, Date.now());
    map = regions(list, hot); say(); listHot(); paint();
  }
  /** Còn nguồn đang trên đường về thì chưa kết luận là an toàn hay thiếu số liệu. */
  const busy = () => { const s = app.shared(); const f = app.failed(); return ['official', 'storms', 'quakes'].some((k) => !s[k] && !f[k]) || ['weather', 'rivers', 'seas'].some((k) => !own[k] && !tried[k]); };
  function say() {
    if (listBad) { $('now').textContent = t('Chưa tải được bản đồ tình hình.', 'The warning map did not load.'); $('now-sub').textContent = t('Kiểm tra mạng rồi mở lại trang. Cần cứu thì gọi 112.', 'Check your connection and reopen the page. If you need rescue, call 112.'); return; }
    const some = map && ranked(map).length;
    if (!map || (busy() && !some)) { $('now').textContent = t('Đang xem tình hình cả nước', 'Checking all of Vietnam'); $('now-sub').textContent = t('Đang lấy số liệu.', 'Loading data.'); return; }
    const [, first, rest] = /^(.*?\.)(?:\s(.*))?$/.exec(summary(map, hot.gaps)); $('now').textContent = first;
    const s = app.shared(); const times = [s.official, s.storms, s.quakes, own.weather, own.rivers].filter(Boolean).map((x) => x.at);
    $('now-sub').textContent = `${rest ? `${rest} ` : ''}${times.length ? t(`Số liệu lúc ${when(Math.max(...times))}.`, `Updated ${when(Math.max(...times))}, Vietnam time.`) : ''}${busy() ? t(' Còn đang lấy thêm.', ' Still loading more.') : hot.gaps.length ? t(` Đang thiếu ${hot.gaps.join('; ')}.`, ` Missing: ${hot.gaps.join('; ')}.`) : ''}${hot.blank ? t(' Danh sách lũ quét, sạt lở chính thức đang trống, chưa rõ vì sao.', ' The official flash flood and landslide list is empty; the reason is not known.') : ''}`;
  }
  const badge = (level) => el('strong', { className: `word w${level ?? 'x'}`, textContent: level == null ? t('Chưa đủ số liệu', 'Not enough data') : levelName(level) });
  /** Dấu như trên bản đồ: hình thoi là tin chính thức, hình tròn là ước tính. */
  const mark = (level, official) => el('i', { className: `mk m${level}${official ? ' official' : ''}`, title: official ? t('Tin chính thức', 'Official warning') : t('Ứng dụng ước tính', 'Estimate by this app') }, el('span', { textContent: '!'.repeat(level) }));
  let more = false;
  function listHot() {
    const l = ranked(map); app.heard(l.length); $('hot-title').textContent = l.length ? t(`${l.length} nơi cần để ý`, `${l.length} ${l.length > 1 ? 'places' : 'place'} to watch`) : t('Các nơi cần để ý', 'Places to watch');
    $('hots').replaceChildren(...(l.length ? (more ? l : l.slice(0, 6)).map((r) => el('button', { type: 'button', className: 'hot', onclick: () => open(r.key) }, mark(r.level, r.official), el('span', {}, el('b', { textContent: r.name }), badge(r.level), el('span', { className: 'why', textContent: causes(r).slice(0, 3).map((w) => w.text).join(' ') }))))
      : [el('p', { textContent: busy() ? t('Đang lấy số liệu.', 'Loading data.') : hot.gaps.length ? t('Chưa đủ số liệu để nói có nơi nào nguy hiểm hay không.', 'Not enough data to say whether anywhere is dangerous.') : t('Lúc này chưa có nơi nào.', 'None right now.') })]), ...(l.length > 6 && !more ? [el('button', { type: 'button', className: 'plain', textContent: t(`Xem cả ${l.length} nơi`, `See all ${l.length} places`), onclick: () => { more = true; listHot(); } })] : []), ...(hot.blank ? [el('p', { textContent: blankText(app.shared().official, Date.now()) })] : []));
  }

  // ---------- Tờ tin của một vùng ----------
  function open(key, touched = null) {
    const r = map?.get(key); const name = r?.name ?? outline?.provinces.find((p) => p.key === key)?.name; if (!name) return;
    $('sheet-h').textContent = name;
    const places = (w) => { const n = w.places.map(inline); return r.island ? '' : n.length > 6 ? t(`Ở ${n.slice(0, 6).join(', ')} và ${n.length - 6} xã khác.`, `In ${n.slice(0, 6).join(', ')} and ${n.length - 6} more communes.`) : t(`Ở ${n.join(', ')}.`, `In ${join(n)}.`); };
    const parts = r?.level > 0 ? r.why.map((w) => el('section', { className: `part p${w.level}` }, el('h3', {}, `${hazardName(w.kind)}: ${WORD[w.level]}`),
      el('p', { textContent: `${w.text} ${places(w)} ${UNTIL[w.kind](w)}` }), el('p', { className: 'todo', textContent: advice(w.kind, w.level) }),
      el('p', { className: 'small', textContent: `${w.official ? t('Cảnh báo chính thức của cơ quan khí tượng thủy văn quốc gia', 'Official warning from the national weather service') : t('Ước tính của ứng dụng', 'Estimate by this app')}, ${when(w.at)}.` })))
      : [el('p', { textContent: !r ? t('Đang lấy số liệu.', 'Loading data.') : r.level === 0 ? t('Các nguồn đang theo dõi chưa thấy gì nguy hiểm ở đây. Mưa, gió, nước sông chỉ đọc ở vài nơi mỗi tỉnh, nên hãy mở đúng xã của mình để xem kỹ hơn.', 'No source sees danger here. Rain, wind and rivers are read at only a few points per province, so open your own commune for a closer look.') + (hot.blank && !r.island ? ` ${blankText(app.shared().official, Date.now())}` : '') : t(`Chưa kết luận được vì đang thiếu số liệu ${hot.gaps.join('; ')}. Hãy nhìn trời, nhìn nước và nghe loa của xã.`, `No conclusion yet: data is missing for ${hot.gaps.join('; ')}. Watch the sky and the water, and listen to the commune loudspeakers.`) })];
    const go = (p, text) => el('button', { type: 'button', className: 'wide', textContent: text, onclick: () => { $('sheet').close(); app.choose(p); } });
    const lead = r?.island ?? touched ?? r?.lead;
    $('sheet-body').replaceChildren(badge(r ? r.level : null), ...parts, ...(lead ? [go(lead, t(`Xem kỹ ${inline(lead)}`, `See ${inline(lead)}`))] : []), ...(r?.island ? [] : [el('button', { type: 'button', className: 'plain full', textContent: t(`Chọn xã khác ở ${name}`, `Choose another commune in ${name}`), onclick: () => { $('sheet').close(); app.openPlace(key); } })]));
    $('sheet').showModal(); $('sheet').scrollTop = 0;
  }

  // ---------- Vùng dễ ngập ----------
  const loadLow = () => (low ? Promise.resolve(low) : (lowJob ??= app.file('maps/ngap/xa.json').then((r) => r.json()).then((r) => { low = r; paint(); return r; }).catch(() => { lowJob = null; paint(); return null; })));
  /** Tờ tin của một điểm trên lớp vùng dễ ngập: điểm đó, rồi tới cả xã. */
  async function openLow(p) {
    const point = unproject(p); $('sheet-h').textContent = t('Vùng dễ ngập', 'Flood-prone area'); $('sheet-body').replaceChildren(el('p', { textContent: t('Đang đọc bản đồ.', 'Reading the map.') })); $('sheet').showModal(); $('sheet').scrollTop = 0;
    const data = await loadLow(); const [c, found] = await Promise.all([data ? probe(data, p) : -1, app.locate(point).catch(() => null)]); if (!$('sheet').open) return;
    const at = found?.place; if (at) $('sheet-h').textContent = fullName(at);
    $('sheet-body').replaceChildren(...(found ? [el('section', { className: `part low${c >= 6 ? 3 : c >= 3 ? 2 : c === 2 ? 1 : 0}` }, el('h3', { textContent: t('Chỗ vừa chạm', 'The spot you tapped') }), el('p', { textContent: at.far ? FAR() : pointText(c) })),
      ...(at.far ? [] : [el('p', { textContent: shareText(inline(at), data?.share[at.id]) })]), ...(at.far ? [] : [el('p', { className: 'small', textContent: CAUTION() })]),
      el('button', { type: 'button', className: 'wide', textContent: t(`Xem mức nguy hiểm ở ${inline(at)}`, `See the danger level in ${inline(at)}`), onclick: () => { $('sheet').close(); app.choose(at); } })]
      : [el('p', { textContent: t('Hãy chạm vào đất liền Việt Nam.', 'Tap on mainland Vietnam.') })]));
  }
  /** Mở lớp vùng dễ ngập ngay tại một xã. */
  function showLow(p) { setLayer('prone'); view = { ...view, z: 10 }; center(p); app.toMap(); }
  /** Đưa một nơi vào giữa bản đồ. */
  function center(p) { const z = Math.max(view.z, 8.4); const s = 256 * 2 ** z; const { top, bottom, left } = pad(); const at = project(p); view = { z, x: at.x - left / 2 / s, y: at.y - (top - bottom) / 2 / s }; paint(); askTime(); }

  // ---------- Điểm nóng ----------
  function fireTape() {
    if (!fire) return fireBad ? t('Không lấy được điểm nóng', 'Hot spots did not load') : t('Đang lấy điểm nóng', 'Loading hot spots');
    return fire.round ? t(`Lượt vệ tinh mới nhất: ${when(fire.round)}, ${ago(fire.round)}`, `Latest satellite pass: ${when(fire.round)}, ${ago(fire.round)}`) : t('Chưa có lượt vệ tinh nào', 'No satellite pass yet');
  }
  async function loadFires() {
    if (fireJob || (fire && Date.now() - fire.at < 15 * MINUTE)) { sayFires(); return; }
    fireBad = false; sayFires();
    fireJob = (async () => {
      const [raw, got] = await Promise.all([borders ?? app.file('maps/vn.json').then((r) => r.json()), recent()]); borders = raw;
      const mine = inVietnam(raw, got.points); const spots = group(mine);
      fire = { at: got.at, part: got.part, spots, weak: mine.filter((p) => p.sure === 0).length, round: got.round };
    })().catch(() => { fireBad = true; }).finally(() => { fireJob = null; sayFires(); paint(); });
  }
  function sayFires() {
    const n = fire?.spots.length ?? 0; const top = fire ? byProvince(fire.spots) : [];
    $('fire-h').textContent = !fire ? (fireBad ? t('Chưa lấy được điểm nóng', 'Hot spots did not load') : t('Đang lấy điểm nóng', 'Loading hot spots')) : n ? t(`${n} chỗ nóng từ hôm qua tới giờ`, `${n} hot ${n > 1 ? 'spots' : 'spot'} since yesterday`) : t('Không thấy chỗ nóng nào từ hôm qua tới giờ', 'No hot spots since yesterday');
    $('fire-note').textContent = !fire ? (fireBad ? t('Kiểm tra mạng rồi bấm lại nút Điểm nóng.', 'Check your connection and press Hot spots again.') : '') : [
      fire.part ? t('Thiếu một phần số liệu, con số thật có thể cao hơn.', 'Some data is missing, so the real number may be higher.') : '', fireBad ? t('Lần lấy mới nhất bị lỗi, đây là số liệu cũ.', 'The latest update failed; this is older data.') : '',
      fire.weak ? t(`Đã bỏ ${fire.weak} điểm vệ tinh không chắc, thường do nắng chói.`, `${fire.weak} doubtful points, usually sun glare, were left out.`) : ''].filter(Boolean).join(' ');
    $('fire-top').replaceChildren(...top.slice(0, 5).map((q) => el('button', { type: 'button', className: 'hot heat', onclick: () => { app.toMap(); view = { ...view, z: 8.2 }; center(q.top); } },
      el('strong', { className: 'count', textContent: String(q.n) }), el('span', {}, el('b', { textContent: q.name }), el('span', { className: 'why', textContent: t(`Mạnh nhất ${mwText(q.top.mw)}, thấy lúc ${when(q.top.last)}`, `Strongest ${mwText(q.top.mw)}, seen ${when(q.top.last)}`) })))));
  }
  let asking = 0;
  async function openFire({ spot: s, crowd }) {
    const mine = ++asking; const cut = (text) => el('p', { textContent: text }); const land = cut(t('Đang xem nền đất.', 'Checking the land cover.')); const past = cut(t('Đang xem bảy ngày trước.', 'Checking the previous seven days.'));
    const go = el('button', { type: 'button', className: 'wide', hidden: true });
    $('sheet-h').textContent = s.province;
    $('sheet-body').replaceChildren(
      el('section', { className: 'part heat' }, el('h3', { textContent: t('Vệ tinh thấy chỗ nóng', 'A satellite saw heat here') }),
        cut(seenText(s)),
        cut(t(`Nhiệt tỏa ra mạnh nhất ${mwText(s.mw)}. Độ tin cậy ${sureText(s.sure)}.`, `Peak heat output ${mwText(s.mw)}. Confidence: ${sureText(s.sure)}.`))),
      land, past,
      cut(t('Có thể là cháy rừng, đốt nương, đốt rơm rạ hoặc nhà máy. Vệ tinh không phân biệt được.', 'It may be a forest fire, field burning or a factory. The satellite cannot tell which.')),
      el('p', { className: 'todo', textContent: t('Thấy khói hoặc lửa thật thì gọi 114.', 'If you see real smoke or fire, call 114.') }),
      el('p', { className: 'small', textContent: `${crowd > 0 ? t(`Còn ${crowd} chỗ nóng khác sát đây, phóng to để tách ra. `, `${crowd} more hot ${crowd > 1 ? 'spots are' : 'spot is'} close by; zoom in to separate them. `) : ''}${t('Vị trí có thể lệch vài trăm mét. Lửa nhỏ, lửa dưới mây hoặc giữa hai lượt bay thì vệ tinh không thấy. Nguồn: NASA, cảm biến VIIRS trên NOAA-20 và NOAA-21; nền đất: ESA WorldCover 2021.', 'The position can be off by a few hundred metres. Small fires, fires under cloud and fires between passes are missed. Source: NASA, VIIRS on NOAA-20 and NOAA-21; land cover: ESA WorldCover 2021.')}` }), go);
    $('sheet').showModal(); $('sheet').scrollTop = 0; const still = () => mine === asking && $('sheet').open;
    app.locate(s).then((found) => { if (!still() || !found) return; $('sheet-h').textContent = fullName(found.place); go.textContent = t(`Xem tình hình ở ${inline(found.place)}`, `See conditions in ${inline(found.place)}`); go.hidden = false; go.onclick = () => { $('sheet').close(); app.choose(found.place); }; }).catch(() => {});
    cover(s).catch(() => null).then((c) => { if (still()) land.textContent = coverText(c); });
    history(s).catch(() => null).then((h) => { if (still()) past.textContent = historyText(h); });
  }

  // ---------- Kéo, phóng, chạm ----------
  const fingers = new Map(); let grab = null;
  const spot = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const world = (p) => { const s = 256 * 2 ** view.z; const [w, h] = size(); return { x: view.x + (p.x - w / 2) / s, y: view.y + (p.y - h / 2) / s }; };
  const pin = (at, p, z) => { const s = 256 * 2 ** z; const [w, h] = size(); view = { z, x: at.x - (p.x - w / 2) / s, y: at.y - (p.y - h / 2) / s }; };
  const begin = () => { const f = [...fingers.values()]; return { mid: { x: f.reduce((a, b) => a + b.x, 0) / f.length, y: f.reduce((a, b) => a + b.y, 0) / f.length }, gap: f.length > 1 ? Math.hypot(f[0].x - f[1].x, f[0].y - f[1].y) : 0 }; };
  canvas.onpointerdown = (e) => { fingers.set(e.pointerId, spot(e)); if (free() || fingers.size > 1) canvas.setPointerCapture(e.pointerId); const b = begin(); grab = { ...b, at: world(b.mid), z: view.z, moved: Boolean(grab?.moved) || fingers.size > 1, from: spot(e) }; };
  canvas.onpointermove = (e) => {
    if (!fingers.has(e.pointerId) || !grab) return; fingers.set(e.pointerId, spot(e)); const b = begin();
    if (Math.hypot(b.mid.x - grab.from.x, b.mid.y - grab.from.y) > 8) grab.moved = true;
    if (grab.moved) { pin(grab.at, b.mid, grab.gap && b.gap ? grab.z + Math.log2(b.gap / grab.gap) : grab.z); paint(); }
  };
  const lift = (e) => {
    if (!fingers.delete(e.pointerId)) return;
    if (fingers.size) { const b = begin(); grab = { ...b, at: world(b.mid), z: view.z, moved: true, from: b.mid }; return; }
    if (grab && !grab.moved && e.type === 'pointerup') tap(spot(e)); else askTime();
    grab = null;
  };
  canvas.onpointerup = lift; canvas.onpointercancel = lift;
  function tap(p) {
    if (prone()) { openLow(world(p)); return; }
    if (hotspot()) { const hit = fire && info.at ? pickFire(fire.spots, { at: info.at, z: view.z }, p) : null; if (hit) openFire(hit); return; }
    const hit = info.pick?.(p); if (!hit) return;
    const near = !hit.place && list && view.z >= 7 ? around(list, unproject(world(p)), 1)[0] : null;
    const key = hit.key ?? (hit.place.type === 2 ? hit.place.id : hit.place.pcode);
    open(key, near && near.d < 15 && near.place.pcode === key ? near.place : hit.key ? null : hit.place);
  }
  const zoom = (k) => { if (k > 0 && view.z < 6.5) { const p = project(app.current()); view = { ...view, x: view.x + (p.x - view.x) * 0.6, y: view.y + (p.y - view.y) * 0.6 }; } view = { ...view, z: view.z + k }; paint(); askTime(); };
  $('sky-in').onclick = () => zoom(1); $('sky-out').onclick = () => zoom(-1);
  canvas.onkeydown = (e) => { const s = 60 / (256 * 2 ** view.z); const d = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key]; if (d && free()) { e.preventDefault(); view = { ...view, x: view.x + d[0], y: view.y + d[1] }; paint(); } else if (e.key === '+' || e.key === '=') zoom(1); else if (e.key === '-') zoom(-1); };
  new ResizeObserver(() => paint()).observe(canvas); night?.addEventListener?.('change', () => paint());

  async function refresh() {
    if (!started) { started = true; setLayer(layerName); say(); }
    if (!outline && !asked) { asked = true; app.file('maps/vn.json').then((r) => r.json()).then((r) => { outline = readOutline(r); paint(); }).catch(() => { asked = false; }); }
    loadShots();
    if (!list) { try { list = await app.getList(); listBad = false; islands = list.filter((p) => p.type === 2); } catch { listBad = true; say(); return; } }
    count();
    await Promise.all([pull('weather', HOUR, weatherAt), pull('rivers', 3 * HOUR, riversAt), pull('seas', 3 * HOUR, seasAt)]);
  }
  return { refresh, count, paint, showLow, center, share: async (p) => { const d = await loadLow(); return d ? shareText(inline(p), d.share[p.id]) : ''; } };
}
