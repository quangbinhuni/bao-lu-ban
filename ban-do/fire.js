// Lớp "Điểm nóng": từng chỗ nóng mà vệ tinh VIIRS (NOAA-20, NOAA-21) thấy từ 0 giờ hôm qua (giờ Việt Nam), đọc thẳng từ NASA GIBS, không cần khóa.
// Đây là số liệu vệ tinh để tham khảo, không phải cảnh báo cháy rừng, và không tham gia vào mức nguy hiểm.
import { inside, km } from './places.js';
import { t } from './lang.js';
import { ago, clock, dayText, moment, when } from './time.js';
import { project } from './vnmap.js';

const HOUR = 3600e3; const DAY = 24 * HOUR;
const GIBS = 'https://gibs.earthdata.nasa.gov/wmts/epsg4326/best'; const PC = 'https://planetarycomputer.microsoft.com/api/data/v1';
const SATS = ['NOAA20', 'NOAA21'];
/** Ô mức 5 rộng 9 độ. Sáu ô này phủ đất liền, Hoàng Sa và Trường Sa. */
export const TILES = [7, 8, 9].flatMap((row) => [31, 32].map((col) => [row, col]));
const tileOf = (p) => [Math.floor((90 - p.lat) / 9), Math.floor((p.lon + 180) / 9)];
const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);
const urlOf = (sat, day, [row, col]) => `${GIBS}/VIIRS_${sat}_Thermal_Anomalies_375m_All/default/${day}/500m/5/${row}/${col}.mvt`;

// ---------- Đọc ô dữ liệu dạng Mapbox Vector Tile. Chỉ cần phần thuộc tính, vì tọa độ gốc nằm ở đó. ----------
function* fields(b, from = 0, to = b.length) {
  let i = from;
  const num = () => { let v = 0; let k = 1; let c; do { c = b[i++]; v += (c & 127) * k; k *= 128; } while (c & 128 && i < to); return v; };
  while (i < to) {
    const tag = num(); const kind = tag & 7; const id = Math.floor(tag / 8);
    if (kind === 0) yield [id, num()];
    else if (kind === 2) { const n = num(); yield [id, null, i, i + n]; i += n; }
    else if (kind === 1) { yield [id, null, i, i + 8]; i += 8; } else if (kind === 5) { yield [id, null, i, i + 4]; i += 4; } else throw new Error('Ô điểm nóng hỏng');
  }
}
export function readTile(b) {
  const out = []; const view = new DataView(b.buffer, b.byteOffset, b.byteLength); const text = new TextDecoder();
  for (const [id, , a, z] of fields(b)) {
    if (id !== 3) continue;
    const keys = []; const values = []; const rows = [];
    for (const [k, , s, e] of fields(b, a, z)) {
      if (k === 3) keys.push(text.decode(b.subarray(s, e)));
      else if (k === 2) rows.push([s, e]);
      else if (k === 4) for (const [type, v, x, y] of fields(b, s, e)) values.push(type === 1 ? text.decode(b.subarray(x, y)) : type === 2 ? view.getFloat32(x, true) : type === 3 ? view.getFloat64(x, true) : type === 6 ? (v % 2 ? -(v + 1) / 2 : v / 2) : v);
    }
    for (const [s, e] of rows) {
      const p = {};
      for (const [k, , x, y] of fields(b, s, e)) if (k === 2) { const ids = []; let v = 0; let m = 1; for (let i = x; i < y; i++) { v += (b[i] & 127) * m; if (b[i] & 128) m *= 128; else { ids.push(v); v = 0; m = 1; } } for (let i = 0; i + 1 < ids.length; i += 2) p[keys[ids[i]]] = values[ids[i + 1]]; }
      const at = Date.parse(`${p.ACQ_DATE}T${p.ACQ_TIME}:00Z`); const lat = Number(p.LATITUDE); const lon = Number(p.LONGITUDE);
      if (Number.isFinite(at) && Number.isFinite(lat) && Number.isFinite(lon)) out.push({ lat, lon, at, mw: Number(p.FRP) || 0, sure: { low: 0, l: 0, high: 2, h: 2 }[String(p.CONFIDENCE).toLowerCase()] ?? 1 });
    }
  }
  return out;
}

async function tile(sat, day, rc) {
  const r = await fetch(urlOf(sat, day, rc), { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(`Điểm nóng: ${r.status}`);
  return readTile(new Uint8Array(await r.arrayBuffer()));
}
/** 0 giờ hôm qua theo giờ Việt Nam. Lấy đúng 24 giờ thì đầu giờ chiều nào cũng mất lượt bay buổi trưa: lượt hôm qua vừa quá hạn, lượt hôm nay chưa về. */
export const since = (now) => Math.floor((now + 7 * HOUR) / DAY) * DAY - DAY - 7 * HOUR;
/** Mọi điểm từ hôm qua tới giờ. Ngày mới nhất chưa có ô là chuyện thường; các ngày trước mà thiếu ô thì báo là thiếu. round: lượt bay mới nhất qua vùng này. */
export async function recent(now = Date.now()) {
  const from = since(now); const days = []; for (let d = from; dayOf(d) <= dayOf(now); d += DAY) days.push(dayOf(d)); const jobs = days.flatMap((day) => SATS.flatMap((sat) => TILES.map((rc) => [day, sat, rc])));
  const got = await Promise.allSettled(jobs.map(([day, sat, rc]) => tile(sat, day, rc)));
  const old = got.filter((_, i) => jobs[i][0] !== days.at(-1)); const bad = old.filter((g) => g.status === 'rejected').length;
  if (bad === old.length) throw new Error('Không lấy được điểm nóng');
  const points = got.flatMap((g) => (g.status === 'fulfilled' ? g.value : [])).filter((p) => p.at <= now && p.at >= from);
  return { at: now, part: bad > 0, points, round: points.reduce((m, p) => Math.max(m, p.at), 0) };
}

/** Chỉ giữ điểm trong ranh giới tỉnh. `raw`: maps/vn.json, hiệu số 0,01 độ. */
export function inVietnam(raw, points) {
  const all = raw.provinces.map(([key, name, rings]) => {
    const fine = rings.map((r) => r.map((v) => v * 20)); const box = [Infinity, Infinity, -Infinity, -Infinity]; // places.inside dùng đơn vị 0,0005 độ
    for (const r of rings) { let x = 0; let y = 0; for (let i = 0; i < r.length; i += 2) { x += r[i]; y += r[i + 1]; box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); } }
    return { key, name, fine, box: box.map((v) => v / 100) };
  });
  return points.flatMap((p) => { const q = all.find((v) => p.lon >= v.box[0] && p.lon <= v.box[2] && p.lat >= v.box[1] && p.lat <= v.box[3] && inside(v.fine, p)); return q ? [{ ...p, key: q.key, province: q.name }] : []; });
}

/** Một đám cháy thường hiện thành nhiều điểm, lại được hai vệ tinh thấy nhiều lượt: gộp các điểm cách nhau dưới 1 km. */
export function group(points) {
  const good = points.filter((p) => p.sure > 0).sort((a, b) => b.mw - a.mw); const grid = new Map(); const cell = (p, dx = 0, dy = 0) => `${Math.floor(p.lon * 100) + dx} ${Math.floor(p.lat * 100) + dy}`;
  good.forEach((p, i) => { const k = cell(p); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
  const seen = new Set(); const out = [];
  good.forEach((p, i) => {
    if (seen.has(i)) return; seen.add(i); const todo = [i]; const mine = [];
    while (todo.length) { const a = good[todo.pop()]; mine.push(a); for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const j of grid.get(cell(a, dx, dy)) ?? []) if (!seen.has(j) && km(a, good[j]) < 1) { seen.add(j); todo.push(j); } }
    out.push({ ...p, count: mine.length, first: Math.min(...mine.map((m) => m.at)), last: Math.max(...mine.map((m) => m.at)), sure: Math.max(...mine.map((m) => m.sure)), ...project(p) });
  });
  return out;
}
/** Tỉnh nhiều chỗ nóng nhất trước. */
export function byProvince(spots) {
  const by = new Map(); for (const s of spots) { const q = by.get(s.key) ?? { key: s.key, name: s.province, n: 0, top: s }; q.n++; if (s.mw > q.top.mw) q.top = s; by.set(s.key, q); }
  return [...by.values()].sort((a, b) => b.n - a.n || b.top.mw - a.top.mw);
}

// ---------- Hỏi thêm khi chạm vào một chỗ ----------
/** Trong bảy ngày trước khi chỗ này được thấy lần đầu, bao nhiêu ngày vệ tinh thấy nóng đúng chỗ này. Nóng gần như mỗi ngày thường là nhà máy. */
export async function history(p) {
  const days = [1, 2, 3, 4, 5, 6, 7].map((n) => dayOf(p.first - n * DAY));
  const got = await Promise.all(days.map(async (day) => { const r = await Promise.allSettled(SATS.map((sat) => tile(sat, day, tileOf(p)))); const ok = r.filter((x) => x.status === 'fulfilled'); return ok.length ? ok.some((x) => x.value.some((q) => q.sure > 0 && km(p, q) < 0.8)) : null; }));
  const known = got.filter((x) => x !== null); return known.length >= 4 ? { hot: known.filter(Boolean).length, of: known.length } : null;
}
const COVER = { tree: [0, 100, 0], shrub: [255, 187, 34], grass: [255, 255, 76], crop: [240, 150, 255], built: [250, 0, 0], bare: [180, 180, 180], water: [0, 100, 200], wet: [0, 150, 160], mangrove: [0, 207, 117] };
/** Màu của bản đồ nền đất đổi về loại; màu lạ thì bỏ. */
export function coverOf(r, g, b, a = 255) { if (a < 200) return null; const hit = Object.entries(COVER).find(([, c]) => Math.abs(c[0] - r) + Math.abs(c[1] - g) + Math.abs(c[2] - b) < 24); return hit?.[0] ?? null; }
/** Nền đất trong ô vuông khoảng 400 m quanh điểm, theo bản đồ ESA WorldCover năm 2021: [loại, phần trăm] nhiều nhất trước. */
export async function cover(p) {
  const q = project(p); const n = 2 ** 13; const x = Math.floor(q.x * n); const y = Math.floor(q.y * n); const base = (v, l, pos, neg) => `${v < 0 ? neg : pos}${String(Math.abs(Math.floor(v / 3) * 3)).padStart(l, '0')}`;
  const img = new Image(); img.crossOrigin = 'anonymous';
  img.src = `${PC}/item/tiles/WebMercatorQuad/13/${x}/${y}@1x.png?collection=esa-worldcover&item=ESA_WorldCover_10m_2021_v200_${base(p.lat, 2, 'N', 'S')}${base(p.lon, 3, 'E', 'W')}&assets=map&colormap_name=esa-worldcover`;
  await img.decode(); const half = Math.round((200 / (40075016 * Math.cos((p.lat * Math.PI) / 180))) * n * img.width);
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
  const cx = Math.floor((q.x * n - x) * img.width); const cy = Math.floor((q.y * n - y) * img.height); const x0 = Math.max(0, cx - half); const y0 = Math.max(0, cy - half); const d = g.getImageData(x0, y0, Math.min(img.width, cx + half) - x0, Math.min(img.height, cy + half) - y0).data;
  const by = {}; let all = 0; for (let i = 0; i < d.length; i += 4) { const k = coverOf(d[i], d[i + 1], d[i + 2], d[i + 3]); if (k) { by[k] = (by[k] ?? 0) + 1; all++; } }
  return all < 50 ? null : Object.entries(by).map(([k, v]) => [k, Math.round((v * 100) / all)]).sort((a, b) => b[1] - a[1]);
}

// ---------- Lời ----------
const LAND = () => ({ tree: t('cây cao như rừng, cao su, vườn cây', 'tall trees such as forest, rubber or orchards'), shrub: t('cây bụi', 'shrubs'), grass: t('cỏ', 'grass'), crop: t('ruộng, nương', 'crop fields'), built: t('nhà cửa, công trình', 'buildings'), bare: t('đất trống', 'bare ground'), water: t('mặt nước', 'water'), wet: t('đầm lầy', 'wetland'), mangrove: t('rừng ngập mặn', 'mangrove') });
export function coverText(c) {
  if (!c?.length) return t('Chưa đọc được nền đất ở chỗ này.', 'The land cover here could not be read.');
  const name = LAND(); const two = c.filter(([, v]) => v >= 15).slice(0, 2).map(([k, v]) => `${name[k]} (${v}%)`);
  return t(`Nền đất trong khoảng 400 m quanh đây: chủ yếu là ${two.join(' và ')}, theo bản đồ năm 2021.`, `Land within about 400 m: mostly ${two.join(' and ')}, on a 2021 map.`);
}
export function historyText(h) {
  if (!h) return t('Chưa xem được bảy ngày trước.', 'The previous seven days could not be checked.');
  if (!h.hot) return t(`${h.of} ngày trước đó vệ tinh không thấy nóng ở đây. Hôm nào nhiều mây thì vệ tinh cũng không thấy.`, `The satellite saw no heat here on the ${h.of} days before. It cannot see through thick cloud.`);
  if (h.hot / h.of >= 0.5) return t(`${h.hot} trong ${h.of} ngày trước đó cũng nóng ở đây. Nóng đều như vậy thường là nhà máy, lò nung hoặc bãi đốt.`, `Also hot here on ${h.hot} of the ${h.of} days before. Steady heat like this is usually a factory, kiln or dump.`);
  return t(`${h.hot} trong ${h.of} ngày trước đó cũng nóng ở đây.`, `Also hot here on ${h.hot} of the ${h.of} days before.`);
}
// Thấy từ hôm qua sang hôm nay thì nói rõ "hôm nay", kẻo "từ 01:15 ngày 31/12 tới 01:38" đọc ra như cùng một đêm.
export function seenText({ first, last, count }, now = Date.now()) {
  if (!(count > 1 && last > first)) return t(`Lúc ${when(last, now)}, ${ago(last, now)}.`, `At ${when(last, now)}, ${ago(last, now)}.`);
  const today = dayText(last) === dayText(now); const crossed = today && dayText(first) !== dayText(last);
  const from = crossed ? moment(first) : when(first, now); const to = crossed ? `${clock(last)}${t(' hôm nay', ' today')}` : when(last, now);
  return t(`Từ ${from} tới ${to}, lần cuối ${ago(last, now)}.`, `From ${from} to ${to}, last seen ${ago(last, now)}.`);
}
export const sureText = (s) => (s === 2 ? t('cao', 'high') : t('bình thường', 'normal'));
export const mwText = (mw) => t(`${(mw < 10 ? mw.toFixed(1) : String(Math.round(mw))).replace('.', ',')} megawatt`, `${mw < 10 ? mw.toFixed(1) : Math.round(mw)} megawatts`);

// ---------- Vẽ ----------
/** Hai vệ tinh bay cách nhau chưa tới một giờ, mỗi ngày hai lượt, nên trong 3 giờ là cùng một lượt. */
export const isNew = (s, round) => round - s.last <= 3 * HOUR;
const radius = (s, z) => Math.min(11, 2.6 + Math.sqrt(s.mw) * 0.75) * (z >= 7.3 ? 1.25 : 1);
/** Vẽ từ yếu tới mạnh để chỗ mạnh nằm trên. at: đổi tọa độ bản đồ sang điểm trên khung. */
export function drawFires(c, spots, { at, w, h, z, round }) {
  for (const s of [...spots].reverse()) {
    const [x, y] = at(s); if (x < -12 || y < -12 || x > w + 12 || y > h + 12) continue;
    const r = radius(s, z); const fresh = isNew(s, round); c.beginPath(); c.arc(x, y, r, 0, 7);
    c.fillStyle = fresh ? '#d3141f' : '#ff9d5c'; c.fill(); c.strokeStyle = fresh ? '#5d060b' : '#a3420b'; c.lineWidth = 1; c.stroke();
  }
}
/** Chỗ gần ngón tay nhất, và số chỗ khác nằm sát đó. */
export function pickFire(spots, { at, z }, p) {
  const near = spots.map((s) => { const [x, y] = at(s); return { s, d: Math.hypot(x - p.x, y - p.y) - radius(s, z) }; }).filter((v) => v.d < 16).sort((a, b) => a.d - b.d);
  return near.length ? { spot: near[0].s, crowd: near.length - 1 } : null;
}
