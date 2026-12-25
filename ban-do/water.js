// Phần Nước dâng: ảnh ra-đa, lũ 2020 và thử nước ở ba vùng. Chỉ tải khi người xem kéo tới, để trang mở nhanh.
import { AREAS, REPLAY, areaFor, cellOf, compare, decode, depthAt, stage } from './flood.js';
import { ground, draw, clampView, DEPTHS, RIVER, SAT } from './map.js';
import { inline } from './places.js';
import { latest, pixels } from './satellite.js';
import { clock, dayText, moment, vn } from './time.js';
import { isEn, t } from './lang.js';

const HOUR = 3600e3;
const START = { 'le-thuy': { lat: 17.224, lon: 106.789 }, 'dong-ha': { lat: 16.816, lon: 107.1 }, 'dong-hoi': { lat: 17.469, lon: 106.622 } };
const STORED = { at: Date.parse('2026-12-17T11:04:33Z') };
const FLOOD_DAY = Date.parse('2020-10-18T11:05:19Z');

/** app: { $, el, seg, file, getList, list, place, here, changed } */
export function water({ $, el, seg, file, getList, list, place, here, changed }) {
  const MODES = { satellite: t('Vệ tinh', 'Satellite'), replay: t('Lũ 2020', '2020 flood'), try: t('Thử nước', 'Try a level') };
  const metres = (d) => { const s = d < 1 ? d.toFixed(1) : (Math.round(d * 2) / 2).toFixed(1); return isEn() ? s : s.replace('.', ','); };
  let area = areaFor(place()) ?? 'le-thuy'; let mode = 'satellite'; let day = 13; let tryLevel = 2; let satDate = 'now'; let playing = null;
  let view = { x: 0.5, y: 0.5, z: 1 }; let me = null; let current = null; let practice = false;
  const grids = {}; const bases = {}; const live = {}; const canvas = $('canvas');
  const dayMs = (i) => Date.parse(`${REPLAY.start}T05:00:00Z`) + i * 24 * HOUR;
  const levelNow = () => (mode === 'replay' ? stage(AREAS[area], REPLAY[area][day]) : mode === 'try' ? tryLevel : 0);
  const shot = () => live[area] ?? STORED;

  async function grid(id) {
    grids[id] ??= (async () => { const g = decode(await pixels(await (await file(`maps/${AREAS[id].file}.png`)).blob())); bases[id] = ground(g); return g; })().catch((e) => { delete grids[id]; throw e; });
    return grids[id];
  }
  const labels = (a) => { const [w, s, e, n] = a.bbox; return (list() ?? [place()]).filter((p) => p.lon > w && p.lon < e && p.lat > s && p.lat < n); };
  async function show() {
    stop(); const id = area; const p = place();
    if (!me || cellOf(AREAS[id], me) < 0) me = here() && cellOf(AREAS[id], here()) >= 0 ? here() : cellOf(AREAS[id], p) >= 0 ? { lat: p.lat, lon: p.lon } : { ...START[id] };
    getList().then(() => paint()).catch(() => {});
    $('map-note').textContent = areaFor(p) ? t('Mô phỏng từ địa hình và lượng nước sông.', 'Simulated from terrain and river flow.') : t(`Chưa có mô phỏng cho ${inline(p)}, ${p.province}. Hiện chỉ có ba vùng ở Quảng Trị dưới đây.`, `No simulation yet for ${inline(p)}, ${p.province}. Only these three areas in Quảng Trị are available.`);
    seg($('areas'), Object.fromEntries(Object.entries(AREAS).map(([k, a]) => [k, a.name])), area, (k) => { area = k; me = null; view = { x: 0.5, y: 0.5, z: 1 }; show(); changed(); });
    seg($('modes'), MODES, mode, (k) => { mode = k; show(); });
    build();
    try { const g = await grid(id); if (id !== area) return; current = g; paint(); } catch { current = null; $('readout').textContent = t('Không mở được bản đồ. Kiểm tra mạng rồi tải lại trang.', 'The map did not open. Check the connection and reload.'); return; }
    if (mode === 'satellite' && !live[id]) latest(AREAS[id], current).then((r) => { live[id] = r; if (id === area) { build(); paint(); changed(); } }).catch(() => { /* giữ ảnh kèm sẵn, có ghi ngày */ });
  }
  function build() {
    const box = $('controls');
    if (mode === 'satellite') { seg(box, { now: t(`Ảnh ${dayText(shot().at)}`, dayText(shot().at)), flood: t('Lũ 18/10/2020', 'Flood of 18 Oct 2020') }, satDate, (k) => { satDate = k; build(); paint(); }); box.className = 'seg'; }
    if (mode === 'replay') {
      const q = REPLAY[area]; const most = Math.max(...q);
      const bars = el('div', { className: 'bars' }, ...q.map((v, i) => { const b = el('button', { type: 'button', ariaLabel: dayText(dayMs(i)), onclick: () => { stop(); setDay(i); } }, el('i')); b.firstChild.style.height = `${Math.max(3, (v / most) * 100)}%`; return b; }));
      box.className = 'replay';
      box.replaceChildren(el('button', { id: 'play', type: 'button', className: 'play', textContent: playing ? t('Dừng', 'Stop') : t('Chạy', 'Play'), onclick: () => (playing ? stop() : play()) }), bars, el('p', { className: 'axis' }, el('span', { textContent: t('5/10', '5 Oct') }), el('span', { textContent: t('Nước sông mỗi ngày', 'Daily river flow') }), el('span', { textContent: t('24/10', '24 Oct') })));
    }
    if (mode === 'try') {
      const r = el('input', { id: 'level', type: 'range', min: 0, max: 7, step: 0.5, value: tryLevel, oninput: (e) => { tryLevel = +e.target.value; paint(); } });
      box.className = 'try'; box.replaceChildren(el('label', { htmlFor: 'level', textContent: t('Kéo để nước sông dâng lên', 'Drag to raise the river') }), r, el('p', { className: 'axis' }, el('span', { textContent: t('Ngày thường', 'Normal day') }), el('span', { textContent: t('Dâng 7 m', '7 m higher') })));
    }
  }
  const setDay = (i) => { day = i; paint(); };
  function play() { if (day >= REPLAY[area].length - 1) day = 0; playing = setInterval(() => { if (day >= REPLAY[area].length - 1) stop(); else setDay(day + 1); }, 900); $('play').textContent = t('Dừng', 'Stop'); paint(); }
  function stop() { clearInterval(playing); playing = null; if ($('play')) $('play').textContent = t('Chạy', 'Play'); }

  function paint() {
    if (!current) return;
    const a = AREAS[area]; const h = levelNow(); const sat = mode === 'satellite';
    const mask = sat ? (satDate === 'now' ? live[area]?.mask ?? current.satNow : current.sat2020) : null;
    draw(canvas, { grid: current, base: bases[area], area: a, view, level: h, mask, places: labels(a), me });
    $('map').classList.toggle('sim', !sat);
    const date = satDate === 'now' ? shot().at : FLOOD_DAY;
    $('tape').textContent = sat ? t(`Ảnh vệ tinh ${moment(date)}`, `Satellite image ${moment(date)}`) : mode === 'replay' ? t(`MÔ PHỎNG lũ ngày ${vn(dayMs(day)).getUTCDate()}/10/2020, không phải hiện nay`, `SIMULATION of ${dayText(dayMs(day))}, not now`) : t('MÔ PHỎNG, không phải hiện nay', 'SIMULATION, not now');
    document.querySelectorAll('.bars button').forEach((b, i) => b.classList.toggle('on', i === day));
    const i = cellOf(a, me); const d = i >= 0 ? depthAt(current, i, h) : 0; const was = practice;
    practice = !sat && d >= 0.5;
    const wet = t('Chỗ đánh dấu là sông, hồ hoặc biển.', 'The pin is on a river, lake or sea.');
    $('readout').textContent = sat ? (current.river[i] ? wet : mask[i] ? t('Chỗ đánh dấu: vệ tinh thấy mặt nước.', 'At the pin: the satellite sees water.') : t('Chỗ đánh dấu: vệ tinh không thấy mặt nước lúc chụp. Nước dưới tán cây, giữa nhà cửa có thể bị sót.', 'At the pin: no water seen at that time. Water under trees or between houses can be missed.'))
      : current.river[i] ? wet : d ? t(`Chỗ đánh dấu ngập khoảng ${metres(d)} m trong mô phỏng.`, `At the pin: about ${metres(d)} m deep in the simulation.`) : t('Chỗ đánh dấu chưa ngập trong mô phỏng.', 'At the pin: not flooded in the simulation.');
    $('readout').dataset.deep = practice ? 'yes' : '';
    const key = (color, text, sim) => el('li', {}, Object.assign(el('i', { className: sim ? 'striped' : '' }), { style: `--c:${color}` }), text);
    $('legend').replaceChildren(key(RIVER, t('Sông, hồ, biển', 'Rivers, lakes, sea')), ...(sat ? [key(SAT, t('Mặt nước vệ tinh thấy thêm, gồm cả ruộng ngập', 'Extra water seen by satellite, including flooded fields'))] : DEPTHS.map((k) => key(k.color, t(`Ngập mô phỏng ${k.text}`, `Simulated flood ${k.text}`), true))));
    const c = mode === 'replay' && day === 13 ? compare(current, h) : null; const pct = (x) => Math.round(x * 100);
    $('map-source').textContent = sat ? t('Chạm vào bản đồ để đặt dấu. Ảnh ra-đa Sentinel-1, ô khoảng 120 m.', 'Tap the map to move the pin. Sentinel-1 radar image, cells of about 120 m.')
      : `${t('Chạm vào bản đồ để đặt dấu.', 'Tap the map to move the pin.')} ${c ? t(`Ngày này có ảnh vệ tinh để so: vùng mô phỏng trùm ${pct(c.covered)}% vùng nước vệ tinh thấy, còn ${pct(c.confirmed)}% vùng mô phỏng được vệ tinh xác nhận. `, `This day has a satellite image to compare: the simulation covers ${pct(c.covered)}% of the water seen, and ${pct(c.confirmed)}% of the simulated area was confirmed. `) : ''}${t('Mực nước chỉ là ước tính từ địa hình và lượng nước sông, sai số vài mét, không dùng để quyết định ở lại hay đi.', 'Water levels are estimates that can be metres off. Do not use them to decide whether to stay or leave.')}`;
    if (was !== practice) changed();
  }

  let drag = null;
  const toPoint = (e) => { const r = canvas.getBoundingClientRect(); const v = clampView(view); const [w, s, ea, n] = AREAS[area].bbox; const fx = v.x + ((e.clientX - r.left) / r.width - 0.5) / v.z; const fy = v.y + ((e.clientY - r.top) / r.height - 0.5) / v.z; return { lon: w + fx * (ea - w), lat: n - fy * (n - s) }; };
  canvas.onpointerdown = (e) => { drag = { x: e.clientX, y: e.clientY, view: clampView(view), moved: false }; };
  canvas.onpointermove = (e) => {
    if (!drag) return; const dx = e.clientX - drag.x; const dy = e.clientY - drag.y; if (Math.hypot(dx, dy) > 8) drag.moved = true;
    if (drag.moved && view.z > 1) { const r = canvas.clientWidth; view = clampView({ z: view.z, x: drag.view.x - dx / r / view.z, y: drag.view.y - dy / r / view.z }); paint(); }
  };
  canvas.onpointerup = (e) => { if (drag && !drag.moved) { me = toPoint(e); paint(); } drag = null; };
  canvas.onpointercancel = () => { drag = null; };
  canvas.onkeydown = (e) => { const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!step || !me) return; e.preventDefault(); const p = { lon: me.lon + step[0] * 0.003, lat: me.lat + step[1] * 0.003 }; if (cellOf(AREAS[area], p) >= 0) { me = p; paint(); } };
  const zoom = (k) => { const z = Math.min(6, Math.max(1, view.z * k)); const [w, s, e, n] = AREAS[area].bbox; view = k > 1 && view.z === 1 ? clampView({ z, x: (me.lon - w) / (e - w), y: (n - me.lat) / (n - s) }) : clampView({ ...view, z }); canvas.style.touchAction = z > 1 ? 'none' : 'pan-y'; paint(); };
  $('zoom-in').onclick = () => zoom(1.6); $('zoom-out').onclick = () => zoom(1 / 1.6);
  new ResizeObserver(() => paint()).observe(canvas);
  return {
    show, practising: () => practice,
    moved() { const a = areaFor(place()); if (a) { area = a; me = null; view = { x: 0.5, y: 0.5, z: 1 }; } show(); },
    photo: () => t(`Ảnh ${AREAS[area].name}: ${clock(shot().at)} ngày ${dayText(shot().at)}`, `${AREAS[area].name} image: ${moment(shot().at)}`),
  };
}
