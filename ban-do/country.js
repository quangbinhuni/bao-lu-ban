// Màn hình đầu: bản đồ Việt Nam tả tình hình lúc này, tờ tin của từng vùng, và lớp ảnh vệ tinh.
import { around, inline } from './places.js';
import { HAZARDS, LEVELS, advice } from './risk.js';
import { HOME, clamp, draw, fit, project, readOutline, tileStore, unproject } from './vnmap.js';
import { cloud, daylight, fires, frames, radar, radarTime } from './sky.js';
import { causes, hotspots, ranked, regions, samples, summary } from './hot.js';
import { riversAt, seasAt, weatherAt } from './sources.js';
import { ago, clock, dayText, when } from './time.js';

const MINUTE = 60e3; const HOUR = 60 * MINUTE; const $ = (id) => document.getElementById(id);
const LAYERS = { now: 'Tình hình', sky: 'Ảnh vệ tinh' };
const KINDS = { storm: 'Mây dông', day: 'Ảnh ban ngày', radar: 'Mặt đất' };
/** Tên ngắn để ghi ngay trên bản đồ. */
const SHORT = { slide: 'Sạt lở, lũ quét', river: 'Nước sông lên', rain: 'Mưa to', wind: 'Gió mạnh', sea: 'Sóng lớn', storm: 'Bão', quake: 'Động đất' };
const WORD = ['chưa thấy nguy hiểm', 'chú ý', 'nguy hiểm', 'rất nguy hiểm'];
const UNTIL = { slide: (w) => `Tới khoảng ${when(w.at + 6 * HOUR)}.`, river: () => 'Trong ba ngày tới.', rain: () => 'Tính cả 24 giờ qua và 24 giờ tới.', wind: () => 'Trong 24 giờ tới.', sea: () => 'Trong 24 giờ tới.', storm: () => 'Theo vị trí bão lúc này.', quake: () => 'Trong 24 giờ qua.' };

/** app: { el, seg, file, memory, getList, shared, failed, current, choose, openPlace } */
export function country(app) {
  const { el, seg, memory } = app; const canvas = $('sky');
  let layerName = 'now'; let kind = 'storm'; let list = null; let listBad = false; let outline = null; let started = false; let asked = false;
  let view = { ...HOME, z: 0 }; let shots = []; let shotsAt = 0; let shotsBad = false; let film = null; let still = null;
  let earth = null; let earthBad = false; let earthAt = null; let fire = null;
  const own = {}; let hot = { spots: [], gaps: [] }; let map = null; let info = {}; let islands = [];
  const tiles = tileStore(() => paint());

  const size = () => [canvas.clientWidth || 340, canvas.clientHeight || 374];
  const sky = () => layerName === 'sky';
  const maxZoom = () => (sky() && kind === 'radar' ? 13 : 9.5);
  const free = () => view.z > fit(...size()) + 0.05;
  const keep = () => { view = clamp(view, ...size(), maxZoom()); canvas.style.touchAction = free() ? 'none' : 'pan-y'; };
  const shot = () => film?.now ?? (kind === 'day' ? daylight(shots).at(-1) : shots.at(-1));
  function layer() {
    if (!sky()) return null;
    if (kind === 'radar') return earth && view.z >= 7.4 ? earth : null;
    const t = shot(); return t ? cloud(t, kind) : null;
  }
  function tape() {
    const t = shot();
    if (kind === 'radar') return earthBad ? 'Không mở được ảnh mặt đất' : view.z < 7.4 ? 'Phóng to vào một vùng để xem ảnh mặt đất' : earthAt === null ? 'Đang tìm giờ chụp' : earthAt ? `Giữa khung chụp lúc ${clock(earthAt)} ngày ${dayText(earthAt)}, ${ago(earthAt)}` : 'Hai tuần nay chưa có ảnh ở giữa khung';
    if (!t) return shotsBad ? 'Không lấy được ảnh mây' : kind === 'day' && shots.length ? 'Chưa có ảnh ban ngày' : 'Đang lấy ảnh mây';
    const late = Date.now() - t.at > HOUR && kind === 'storm' && !film;
    return `${kind === 'day' ? 'Ảnh ban ngày' : 'Mây'} lúc ${when(t.at)}, ${ago(t.at)}${late ? '. Ảnh đang chậm' : ''}`;
  }
  /** Tối đa bốn nơi nặng nhất được ghi chữ trên bản đồ; toàn mức Chú ý thì ba. */
  const calls = () => { if (!map || view.z >= 7.3) return []; const top = ranked(map); return top.slice(0, top[0]?.level > 1 ? 4 : 3).map((r) => ({ key: r.key, place: r.lead, name: r.name, level: r.level, text: `${SHORT[r.why[0].kind]}: ${WORD[r.level]}` })); };
  function paint() {
    if (!started) return;
    keep();
    info = draw(canvas, { view, layer: layer(), tiles, outline, regions: map, spots: hot.spots, calls: calls(), islands, storms: (app.shared().storms?.data ?? []).filter((s) => s.lat > 0 && s.lat < 32 && s.lon > 95 && s.lon < 135), me: app.current(), places: list, fire }) ?? info;
    const t = $('sky-tape'); t.hidden = !sky(); if (sky()) t.textContent = tape();
    t.classList.toggle('wait', info.want > 0 && info.have + info.bad < info.want);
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
    stop(); layerName = k; seg($('layers'), { ...LAYERS, flood: 'Nước dâng' }, k, (x) => (x === 'flood' ? $('flood').scrollIntoView({ behavior: 'smooth' }) : setLayer(x)));
    $('sky-box').hidden = !sky(); $('legend-now').hidden = sky();
    if (sky()) setKind(kind); else paint();
  }
  function setKind(k) {
    stop(); kind = k; seg($('sky-kinds'), KINDS, kind, setKind);
    $('sky-play').hidden = kind !== 'storm';
    $('sky-help').textContent = { storm: 'Chỗ xanh, vàng, đỏ là đỉnh mây rất cao, dễ có mưa dông. Mười phút có một ảnh mới, xem được cả ban đêm. Nguồn: vệ tinh Himawari-9, Cơ quan Khí tượng Nhật Bản.', day: 'Nhìn như mắt thường từ trên cao. Ban đêm thì hiện ảnh cuối buổi chiều. Nguồn: vệ tinh Himawari-9, Cơ quan Khí tượng Nhật Bản.', radar: 'Vệ tinh nhìn xuyên mây; chỗ tối thường là mặt nước. Mỗi nơi vài ngày mới có một ảnh, nên đây không phải lúc này. Nguồn: Sentinel-1 của Copernicus, qua Microsoft Planetary Computer.' }[kind];
    if (kind === 'radar') { if (view.z < 9) view = { ...project(app.current()), z: 9.5 }; loadEarth(); } else loadShots();
    paint();
  }
  /** Chạy lại ba giờ mây, mỗi khung cách 30 phút. Chờ khung tải xong mới sang khung sau. */
  function play() {
    if (film) { stop(); paint(); return; }
    const last = shots.at(-1); if (!last) return;
    const run = shots.filter((t) => last.at - t.at <= 3 * HOUR && (last.at - t.at) % (30 * MINUTE) === 0); if (run.length < 2) return;
    let i = 0; let waited = 0; film = { now: run[0], timer: 0 }; $('sky-play').textContent = 'Dừng';
    const step = () => {
      if (info.have + info.bad < info.want && waited < 8) { waited++; paint(); return; }
      waited = 0; if (i === run.length - 1) { stop(); paint(); return; } film.now = run[++i]; paint();
    };
    paint(); film.timer = setInterval(step, 700);
  }
  function stop() { if (film) clearInterval(film.timer); film = null; $('sky-play').textContent = 'Xem mây ba giờ qua'; }
  $('sky-play').onclick = play;
  $('sky-fire').onchange = (e) => {
    const note = $('fire-note'); if (!e.target.checked) { fire = null; note.textContent = ''; paint(); return; }
    // Trước 14 giờ vệ tinh chưa bay qua đủ, lấy ngày hôm trước.
    const mine = fire = { ...fires(Date.now() - 7 * HOUR, project), img: new Image(), ok: false }; note.textContent = 'Đang lấy điểm cháy.';
    mine.img.onload = () => { if (fire !== mine) return; mine.ok = true; note.textContent = `Chấm đỏ nhỏ là chỗ nóng vệ tinh thấy ngày ${mine.day.split('-').reverse().join('/')}: cháy rừng, đốt rẫy hoặc nhà máy. Nguồn: NASA.`; paint(); };
    mine.img.onerror = () => { if (fire === mine) note.textContent = 'Không lấy được điểm cháy.'; };
    mine.img.src = mine.url;
  };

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
    if (listBad) { $('now').textContent = 'Chưa tải được bản đồ tình hình.'; $('now-sub').textContent = 'Kiểm tra mạng rồi mở lại trang. Cần cứu thì gọi 112.'; return; }
    const some = map && ranked(map).length;
    if (!map || (busy() && !some)) { $('now').textContent = 'Đang xem tình hình cả nước'; $('now-sub').textContent = ''; return; }
    $('now').textContent = summary(map, hot.gaps);
    const s = app.shared(); const times = [s.official, s.storms, s.quakes, own.weather, own.rivers].filter(Boolean).map((x) => x.at);
    $('now-sub').textContent = `${times.length ? `Số liệu lúc ${when(Math.max(...times))}.` : ''}${busy() ? ' Còn đang lấy thêm.' : hot.gaps.length ? ` Đang thiếu ${hot.gaps.join('; ')}.` : ''}`;
  }
  const badge = (level) => el('strong', { className: `word w${level ?? 'x'}`, textContent: level == null ? 'Chưa đủ số liệu' : LEVELS[level] });
  let more = false;
  function listHot() {
    const l = ranked(map); $('hot-title').textContent = l.length ? `${l.length} nơi cần để ý` : 'Các nơi cần để ý';
    $('hots').replaceChildren(...(l.length ? (more ? l : l.slice(0, 6)).map((r) => el('button', { type: 'button', className: 'hot', onclick: () => open(r.key) }, badge(r.level), el('span', {}, el('b', { textContent: r.name }), el('span', { className: 'why', textContent: causes(r).slice(0, 3).map((w) => w.text).join(' ') }))))
      : [el('p', { textContent: busy() ? 'Đang lấy số liệu.' : hot.gaps.length ? 'Chưa đủ số liệu để nói có nơi nào nguy hiểm hay không.' : 'Lúc này chưa có nơi nào.' })]), ...(l.length > 6 && !more ? [el('button', { type: 'button', className: 'plain', textContent: `Xem cả ${l.length} nơi`, onclick: () => { more = true; listHot(); } })] : []));
  }

  // ---------- Tờ tin của một vùng ----------
  function open(key, touched = null) {
    const r = map?.get(key); const name = r?.name ?? outline?.provinces.find((p) => p.key === key)?.name; if (!name) return;
    $('sheet-h').textContent = name;
    const places = (w) => { const n = w.places.map(inline); return r.island ? '' : n.length > 6 ? `Ở ${n.slice(0, 6).join(', ')} và ${n.length - 6} xã khác.` : `Ở ${n.join(', ')}.`; };
    const parts = r?.level > 0 ? r.why.map((w) => el('section', { className: `part p${w.level}` }, el('h3', {}, `${HAZARDS[w.kind]}: ${WORD[w.level]}`),
      el('p', { textContent: `${w.text} ${places(w)} ${UNTIL[w.kind](w)}` }), el('p', { className: 'todo', textContent: advice(w.kind, w.level) }),
      el('p', { className: 'small', textContent: `${w.official ? 'Cảnh báo chính thức của cơ quan khí tượng thủy văn quốc gia' : 'Ước tính của ứng dụng'}, ${when(w.at)}.` })))
      : [el('p', { textContent: !r ? 'Đang lấy số liệu.' : r.level === 0 ? 'Các nguồn đang theo dõi chưa thấy gì nguy hiểm ở đây. Mưa, gió, nước sông chỉ đọc ở vài nơi mỗi tỉnh, nên hãy mở đúng xã của mình để xem kỹ hơn.' : `Chưa kết luận được vì đang thiếu số liệu ${hot.gaps.join('; ')}. Hãy nhìn trời, nhìn nước và nghe loa của xã.` })];
    const go = (p, text) => el('button', { type: 'button', className: 'wide', textContent: text, onclick: () => { $('sheet').close(); app.choose(p); } });
    const lead = r?.island ?? touched ?? r?.lead;
    $('sheet-body').replaceChildren(badge(r ? r.level : null), ...parts, ...(lead ? [go(lead, `Xem kỹ ${inline(lead)}`)] : []), ...(r?.island ? [] : [el('button', { type: 'button', className: 'plain full', textContent: `Chọn xã khác ở ${name}`, onclick: () => { $('sheet').close(); app.openPlace(key); } })]));
    $('sheet').showModal(); $('sheet').scrollTop = 0;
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
    const hit = info.pick?.(p); if (!hit) return;
    const near = !hit.place && list && view.z >= 7 ? around(list, unproject(world(p)), 1)[0] : null;
    const key = hit.key ?? (hit.place.type === 2 ? hit.place.id : hit.place.pcode);
    open(key, near && near.d < 15 && near.place.pcode === key ? near.place : hit.key ? null : hit.place);
  }
  const zoom = (k) => { if (k > 0 && view.z < 6.5) { const p = project(app.current()); view = { ...view, x: view.x + (p.x - view.x) * 0.6, y: view.y + (p.y - view.y) * 0.6 }; } view = { ...view, z: view.z + k }; paint(); askTime(); };
  $('sky-in').onclick = () => zoom(1); $('sky-out').onclick = () => zoom(-1);
  canvas.onkeydown = (e) => { const s = 60 / (256 * 2 ** view.z); const d = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key]; if (d && free()) { e.preventDefault(); view = { ...view, x: view.x + d[0], y: view.y + d[1] }; paint(); } else if (e.key === '+' || e.key === '=') zoom(1); else if (e.key === '-') zoom(-1); };
  new ResizeObserver(() => paint()).observe(canvas);

  async function refresh() {
    if (!started) { started = true; setLayer(layerName); say(); }
    if (!outline && !asked) { asked = true; app.file('maps/vn.json').then((r) => r.json()).then((r) => { outline = readOutline(r); paint(); }).catch(() => { asked = false; }); }
    loadShots();
    if (!list) { try { list = await app.getList(); listBad = false; islands = list.filter((p) => p.type === 2); } catch { listBad = true; say(); return; } }
    count();
    await Promise.all([pull('weather', HOUR, weatherAt), pull('rivers', 3 * HOUR, riversAt), pull('seas', 3 * HOUR, seasAt)]);
  }
  return { refresh, count, paint };
}
