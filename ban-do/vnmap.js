// Bản đồ cả nước: ảnh vệ tinh ở dưới, ranh giới tỉnh, tên biển đảo và điểm nóng do ứng dụng tự vẽ ở trên.
// Ảnh nền không có chữ, nên mọi tên trên bản đồ đều đặt ở đây, theo tiếng đang dùng.
import { t as say } from './lang.js';
const TILE = 256; const FONT = '-apple-system,system-ui,"Segoe UI",Roboto,sans-serif';
export const project = ({ lat, lon }) => ({ x: (lon + 180) / 360, y: 0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI) });
export const unproject = ({ x, y }) => ({ lon: x * 360 - 180, lat: (Math.atan(Math.exp((0.5 - y) * 2 * Math.PI)) * 360) / Math.PI - 90 });
const NW = project({ lat: 23.9, lon: 101.4 }); const SE = project({ lat: 5.9, lon: 118.2 });
export const HOME = { x: (NW.x + SE.x) / 2, y: (NW.y + SE.y) / 2 };
const NONE = { top: 0, bottom: 0, left: 0 };
/** Độ phóng để thấy trọn đất liền, Hoàng Sa và Trường Sa. pad: phần trên, dưới, trái đang bị thẻ che. */
export const fit = (w, h, pad = NONE) => Math.log2(Math.min((w - pad.left) / (SE.x - NW.x), Math.max(80, h - pad.top - pad.bottom) / (SE.y - NW.y)) / TILE);
export function clamp(v, w, h, max, pad = NONE) {
  const low = fit(w, h, pad); const z = Math.min(max, Math.max(low, v.z)); const s = TILE * 2 ** z;
  const mid = (a, b, c, half) => (b - a <= 2 * half ? (a + b) / 2 : Math.min(b - half, Math.max(a + half, c)));
  const open = Math.max(80, h - pad.top - pad.bottom); const shift = (pad.top - pad.bottom) / 2 / s; const aside = pad.left / 2 / s; // tâm của phần không bị che lệch so với tâm khung
  return { z, x: mid(NW.x, SE.x, v.x + aside, (w - pad.left) / 2 / s) - aside, y: mid(NW.y, SE.y, v.y + shift, open / 2 / s) - shift };
}

const NAMES = [
  [say('Biển Đông', 'East Sea'), 14.2, 113.6, 0, 'sea'], [say('Quần đảo Hoàng Sa', 'Hoàng Sa Archipelago'), 17.35, 111.9, 0, 'isle'], [say('Quần đảo Trường Sa', 'Trường Sa Archipelago'), 12.05, 114.3, 0, 'isle'],
  ['Hà Nội', 21.03, 105.85, 0], ['Đồng Hới', 17.47, 106.62, 0], ['Đà Nẵng', 16.05, 108.2, 0], [say('TP. Hồ Chí Minh', 'Hồ Chí Minh City'), 10.78, 106.7, 0], ['Cần Thơ', 10.03, 105.78, 6.2],
  ['Phú Quốc', 10.22, 103.96, 6.2], ['Hải Phòng', 20.86, 106.68, 6.2], ['Vinh', 18.67, 105.69, 6.2], ['Huế', 16.46, 107.59, 6.2], ['Nha Trang', 12.24, 109.19, 6.2], ['Buôn Ma Thuột', 12.68, 108.04, 6.2], ['Điện Biên Phủ', 21.39, 103.02, 6.2], ['Lào Cai', 22.48, 103.97, 6.2], ['Cà Mau', 9.18, 105.15, 6.2], ['Quy Nhơn', 13.77, 109.22, 6.2], ['Đà Lạt', 11.94, 108.44, 6.2], ['Côn Đảo', 8.69, 106.6, 6.2],
].map(([name, lat, lon, from, kind]) => ({ name, from, kind, ...project({ lat, lon }) }));

/** Đổi ranh giới dạng hiệu số (0,01 độ) sang đường vẽ trong tọa độ bản đồ. */
export function readOutline(raw) {
  const path = (rings) => { const out = new Path2D(); for (const r of rings) { let x = 0; let y = 0; for (let i = 0; i < r.length; i += 2) { x += r[i]; y += r[i + 1]; const p = project({ lon: x / 100, lat: y / 100 }); if (i) out.lineTo(p.x, p.y); else out.moveTo(p.x, p.y); } out.closePath(); } return out; };
  return {
    provinces: raw.provinces.map(([key, name, rings]) => ({ key, name, path: path(rings) })), land: path(raw.land),
    isles: raw.islands.flatMap(([key, pts]) => pts.map(([lon, lat]) => ({ key, ...project({ lat, lon }) }))),
  };
}

/** Kho ảnh ô. Ô lỗi thì để trống, không làm hỏng bản đồ. */
export function tileStore(onload, max = 400) {
  const all = new Map();
  return (url) => {
    let t = all.get(url);
    if (!t) {
      t = { img: new Image(), ok: false, bad: false }; all.set(url, t);
      t.img.onload = () => { t.ok = true; onload(); }; t.img.onerror = () => { t.bad = true; onload(); }; t.img.src = url;
      if (all.size > max) all.delete(all.keys().next().value);
    }
    return t;
  };
}

const RASTER = (v, w, h, z, each) => {
  const n = 2 ** z; const size = (TILE * 2 ** v.z) / n; const x0 = v.x * n - w / 2 / size; const y0 = v.y * n - h / 2 / size;
  for (let y = Math.floor(y0); y < y0 + h / size; y++) for (let x = Math.floor(x0); x < x0 + w / size; x++) each(x, y, (x - x0) * size, (y - y0) * size, size);
};

const LIGHT = { fill: ['#79bfa9', '#f4c430', '#ef7d22', '#b5121b'], wait: '#c3ccd0', sea: '#cfe5ee', land: '#eceae3', line: '#fff', none: ['#d3dadd', '#7d8b92'], ink: '#10202a', halo: 'rgba(255,255,255,.92)', label: '#fff', seaText: '#24637f', isles: ['#2f7f69', '#b98a00', '#c25a08', '#b5121b'], dot: '#7d8b92' };
const DARK = { fill: ['#2c6b5b', '#f4c430', '#ef7d22', '#c81b25'], wait: '#33434b', sea: '#0d222d', land: '#17232a', line: '#0d222d', none: ['#3a484f', '#61717a'], ink: '#edf3f5', halo: 'rgba(8,20,27,.9)', label: '#172127', seaText: '#7fc0da', isles: ['#6fc0a8', '#f4c430', '#ef7d22', '#ff6b72'], dot: '#a5b5bd' };
const INK = '#10202a';
const MARK = ['', '!', '!!', '!!!'];
/** Sọc chéo cho nơi chưa có số liệu: nhìn là biết khác hẳn nơi an toàn. */
function stripes(c, [paper, pen]) { const p = document.createElement('canvas'); p.width = 8; p.height = 8; const x = p.getContext('2d'); x.fillStyle = paper; x.fillRect(0, 0, 8, 8); x.strokeStyle = pen; x.lineWidth = 2; x.beginPath(); x.moveTo(-2, 10); x.lineTo(10, -2); x.moveTo(-2, 2); x.lineTo(2, -2); x.moveTo(6, 10); x.lineTo(10, 6); x.stroke(); return c.createPattern(p, 'repeat'); }

// Dữ liệu đất nước láng giềng bị cắt ở 98-121 độ đông, 3-27 độ bắc. Phía bắc và tây bắc là đất liền nên tô tiếp màu đất;
// phía đông, phía nam và góc tây nam cho mờ dần vào màu biển, thay vì hiện một đường cắt thẳng.
function edges(c, at, w, h, sea, land) {
  const [x0, y0] = at(project({ lon: 98, lat: 27 })); const [x1, y1] = at(project({ lon: 121, lat: 3 })); const deep = (x1 - x0) / 14; const coast = at(project({ lon: 98, lat: 17.6 }))[1];
  c.fillStyle = land; if (y0 > 0) c.fillRect(0, 0, w, y0 + 1); if (x0 > 0) c.fillRect(0, 0, x0 + 1, coast);
  const melt = (a, b, [x, y, ex, ey], from) => { if (ex <= x || ey <= y || ex <= 0 || ey <= 0 || x >= w || y >= h) return; const g = c.createLinearGradient(...a, ...b); g.addColorStop(0, from); g.addColorStop(1, `${from}00`); c.fillStyle = g; c.fillRect(x, y, ex - x, ey - y); };
  melt([0, coast], [0, coast + deep], [0, coast, x0 + 1, h], land);
  melt([x1, 0], [x1 - deep, 0], [x1 - deep, 0, w, h], sea); melt([0, y1], [0, y1 - deep], [0, y1 - deep, w, h], sea);
}

/** regions: Map vùng, null khi còn đang tải. calls: các vùng cần ghi chữ ngay trên bản đồ, nặng nhất trước. */
export function draw(canvas, { view, layer, prone, tiles, outline, regions, spots, calls, storms, islands, me, places, heat, dark = false, blocked = [] }) {
  const P = dark && !prone ? DARK : LIGHT; const FILL = P.fill;
  const w = canvas.clientWidth; const h = canvas.clientHeight; if (!w || !h) return null;
  const u = Math.min(2, devicePixelRatio || 1);
  if (canvas.width !== Math.round(w * u) || canvas.height !== Math.round(h * u)) { canvas.width = Math.round(w * u); canvas.height = Math.round(h * u); }
  const c = canvas.getContext('2d'); const flat = () => c.setTransform(u, 0, 0, u, 0, 0); flat();
  const s = TILE * 2 ** view.z; const at = (p) => [(p.x - view.x) * s + w / 2, (p.y - view.y) * s + h / 2];
  const world = () => c.setTransform(u * s, 0, 0, u * s, u * (w / 2 - view.x * s), u * (h / 2 - view.y * s));
  const sky = Boolean(layer); const line = (px) => px / s;
  c.fillStyle = sky ? '#16303b' : dark ? DARK.sea : P.sea; c.fillRect(0, 0, w, h);
  let want = 0; let have = 0; let bad = 0;
  if (sky) {
    const z = Math.max(layer.min, Math.min(layer.max, Math.round(view.z + (u > 1 ? 0.6 : 0.2))));
    c.imageSmoothingEnabled = true;
    RASTER(view, w, h, z, (x, y, px, py, size) => { const t = tiles(layer.url(z, x, y)); want++; if (t.ok) { have++; c.drawImage(t.img, px, py, size + 0.6, size + 0.6); } else if (t.bad) bad++; });
  }
  if (outline) {
    if (!sky) { world(); c.fillStyle = dark ? DARK.land : P.land; c.fill(outline.land, 'evenodd'); flat(); edges(c, at, w, h, dark ? DARK.sea : P.sea, dark ? DARK.land : P.land); }
    if (prone) { world(); c.fillStyle = '#fbfaf6'; for (const p of outline.provinces) c.fill(p.path, 'evenodd'); flat(); c.imageSmoothingEnabled = view.z < 9; RASTER(view, w, h, prone.z, (x, y, px, py, size) => { const url = prone.url(x, y); if (!url) return; const t = tiles(url); want++; if (t.ok) { have++; c.drawImage(t.img, px, py, size + 0.4, size + 0.4); } else if (t.bad) bad++; }); }
    const hatch = sky || prone ? null : stripes(c, P.none); if (hatch) hatch.setTransform(new DOMMatrix([1 / s, 0, 0, 1 / s, 0, 0]));
    for (const p of outline.provinces) {
      const r = regions?.get(p.key); world(); c.lineJoin = 'round';
      if (!sky && !prone) { c.fillStyle = !regions ? P.wait : r?.level == null ? hatch : FILL[r.level]; c.fill(p.path, 'evenodd'); }
      c.strokeStyle = sky ? 'rgba(0,0,0,.45)' : prone ? '#5b6f7a' : P.line; c.lineWidth = line(sky ? 2.6 : prone ? 0.8 : 1.2); c.stroke(p.path);
      if (sky) { c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = line(1); c.stroke(p.path); }
    }
    flat();
    for (const p of outline.isles) { const [x, y] = at(p); const l = regions?.get(p.key)?.level; c.fillStyle = sky ? '#fff' : l == null ? (dark ? DARK.dot : P.dot) : P.isles[l]; c.fillRect(x - 1.2, y - 1.2, 2.4, 2.4); }
  }
  flat(); heat?.(c, { at, w, h, z: view.z });
  const used = []; const free = (b) => b[0] >= 2 && b[2] <= w - 2 && b[1] >= 2 && b[3] <= h - 2 && !used.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
  const text = (name, x, y, font, color, force = false) => {
    c.font = font; c.textBaseline = 'middle'; c.textAlign = 'center'; const tw = c.measureText(name).width; const b = [x - tw / 2 - 2, y - 9, x + tw / 2 + 2, y + 9];
    if (!force && !free(b)) return; used.push(b);
    c.strokeStyle = sky ? 'rgba(6,22,29,.9)' : P.halo; c.lineWidth = 3.5; c.lineJoin = 'round'; c.strokeText(name, x, y); c.fillStyle = color ?? (sky ? '#fff' : P.ink); c.fillText(name, x, y);
  };
  // Thẻ tin và các nút nằm đè lên bản đồ: không đặt chữ vào đó.
  used.push(...blocked);
  // Dấu ở nơi nặng nhất của mỗi vùng; phóng to thì hiện từng xã.
  const hits = []; const marks = [];
  const mark = (p, level, official, key) => { const [x, y] = at(project(p)); if (x < -9 || y < -9 || x > w + 9 || y > h + 9) return; marks.push({ x, y, level, official, key, place: p }); };
  if (view.z >= 7.3) for (const m of spots) mark(m.place, m.level, m.official, null); else for (const r of regions?.values() ?? []) if (r.level > 0) mark(r.lead, r.level, r.official, r.key);
  // Dấu nặng được giữ, dấu nhẹ nằm đè lên nó thì bỏ: màu tỉnh vẫn cho biết mức.
  marks.sort((a, b) => b.level - a.level); const kept = []; for (const m of marks) if (!kept.some((k) => Math.hypot(k.x - m.x, k.y - m.y) < 17)) kept.push(m);
  marks.splice(0, marks.length, ...kept.reverse());
  for (const m of marks) used.push([m.x - 9, m.y - 9, m.x + 9, m.y + 9]);
  if (me) { const [x, y] = at(project(me)); used.push([x - 11, y - 31, x + 11, y]); }
  // Tên biển đảo luôn có mặt, nên đặt trước mọi chữ khác, tránh các dấu; không còn chỗ trống thì vẫn ghi.
  const late = []; const isle = (n) => { const [x, y] = at(n); const k = used.length; for (const [dx, dy] of [[0, 0], [0, 16], [0, -16], [0, 30], [0, -30], [24, 16], [24, -16]]) { text(n.name, x + dx, y + dy, `700 13px ${FONT}`); if (used.length > k) return; } late.push([n.name, x, y]); };
  const isles = NAMES.filter((n) => n.kind === 'isle'); const called = (n) => calls.some((k) => k.name === n.name); for (const n of isles) if (!called(n)) isle(n);
  const eyes = storms.map((p) => { const [x, y] = at(project(p)); used.push([x - 14, y - 14, x + 14, y + 14]); for (const dy of [24, -24]) { const k = used.length; text(say(`Bão ${p.name}`, `Storm ${p.name}`), x, y + dy, `700 14px ${FONT}`); if (used.length > k) break; } return [x, y]; });
  const callouts = [];
  // Ô chữ phải nằm gần dấu của nó. Không đủ chỗ cho cả câu thì chỉ ghi tên; vẫn không đủ thì thôi.
  for (const k of [...calls].sort((a, b) => isles.some((n) => n.name === b.name) - isles.some((n) => n.name === a.name))) {
    const m = marks.find((x) => x.key === k.key || x.place === k.place); if (!m) continue;
    c.font = `800 14px ${FONT}`; const a = c.measureText(k.name).width; c.font = `600 13px ${FONT}`; const full = Math.max(a, c.measureText(k.text).width) + 16;
    for (const [bw, bh] of [[full, 42], [a + 16, 26]]) {
      const tries = []; for (let dy = -112; dy <= 90; dy += 8) for (const x of [m.x + 16, m.x + 34, m.x + 56, m.x - 16 - bw, m.x - 40 - bw, w - bw - 6]) { const y = m.y + dy; const gx = Math.max(x - m.x, 0, m.x - x - bw); const gy = Math.max(y - m.y, 0, m.y - y - bh); if (gx + gy > 0) tries.push([x, y, gx + gy + Math.abs(y + bh / 2 - m.y) / 4]); }
      const t = tries.filter((q) => q[2] < 110).sort((p, q) => p[2] - q[2]).find(([x, y]) => free([x, y, x + bw, y + bh])); if (!t) continue;
      used.push([t[0], t[1], t[0] + bw, t[1] + bh]); callouts.push({ ...k, m, x: t[0], y: t[1], bw, bh }); break;
    }
  }
  for (const n of isles) if (called(n) && !callouts.some((k) => k.name === n.name)) isle(n);
  for (const n of NAMES) if (n.kind === 'sea') { const [x, y] = at(n); for (const [dx, dy] of [[0, 0], [0, 30], [0, -30], [30, 50], [30, -50], [40, 0]]) { const before = used.length; text(n.name, x + dx, y + dy, `italic 500 17px ${FONT}`, sky ? '#bfe3f0' : dark ? DARK.seaText : P.seaText); if (used.length > before) break; } }
  for (const [x, y] of eyes) for (const [color, wide] of [['#fff', 6], ['#b5121b', 3.5]]) { c.strokeStyle = color; c.lineWidth = wide; c.beginPath(); c.arc(x, y, 10, 0.3, 2.6); c.stroke(); c.beginPath(); c.arc(x, y, 10, 3.44, 5.74); c.stroke(); }
  for (const p of islands) { const [x, y] = at(project(p)); const l = regions?.get(p.id)?.level; if (l > 0) continue; c.beginPath(); c.arc(x, y, 4, 0, 7); c.fillStyle = l === 0 ? FILL[0] : P.none[0]; c.fill(); c.strokeStyle = P.ink; c.lineWidth = 1.2; c.stroke(); }
  for (const k of callouts) {
    c.strokeStyle = sky ? '#fff' : P.ink; c.lineWidth = 1.5; c.beginPath(); c.moveTo(k.m.x, k.m.y); c.lineTo(Math.max(k.x, Math.min(k.x + k.bw, k.m.x)), Math.max(k.y, Math.min(k.y + k.bh, k.m.y))); c.stroke();
    c.fillStyle = P.label; c.strokeStyle = FILL[k.level]; c.lineWidth = 2.5; c.beginPath(); if (c.roundRect) c.roundRect(k.x, k.y, k.bw, k.bh, 12); else c.rect(k.x, k.y, k.bw, k.bh); c.fill(); c.stroke();
    c.fillStyle = P.ink; c.textAlign = 'left'; c.textBaseline = 'middle'; c.font = `800 14px ${FONT}`; c.fillText(k.name, k.x + 8, k.y + (k.bh > 30 ? 14 : 13.5)); if (k.bh > 30) { c.font = `600 13px ${FONT}`; c.fillText(k.text, k.x + 8, k.y + 30); }
    hits.push({ box: [k.x, k.y, k.x + k.bw, k.y + k.bh], key: k.key, place: k.m.place });
  }
  for (const m of marks) {
    const r = 9; c.beginPath(); if (m.official) { c.moveTo(m.x, m.y - r - 3); c.lineTo(m.x + r + 3, m.y); c.lineTo(m.x, m.y + r + 3); c.lineTo(m.x - r - 3, m.y); c.closePath(); } else c.arc(m.x, m.y, r, 0, 7);
    c.fillStyle = FILL[m.level]; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.5; c.stroke();
    c.fillStyle = m.level === 3 ? '#fff' : INK; c.font = `800 ${m.level === 3 ? 10 : 12}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(MARK[m.level], m.x, m.y + 0.5);
    hits.push({ x: m.x, y: m.y, key: m.key, place: m.place });
  }
  for (const [name, x, y] of late) text(name, x, y, `700 13px ${FONT}`, null, true); // không còn chỗ trống: ghi đè lên dấu để tên luôn đọc được
  for (const n of NAMES) { if (n.kind || view.z < n.from) continue; const [x, y] = at(n); text(n.name, x, y - 13, `600 12px ${FONT}`); }
  if (view.z >= 9 && places) for (const p of places) { const [x, y] = at(project(p)); if (x > 0 && y > 0 && x < w && y < h) text(p.name, x, y + 14, `500 12px ${FONT}`); }
  if (me) {
    const [x, y] = at(project(me)); c.save(); c.translate(x, y); c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-4, -8, -10, -12, -10, -20); c.arc(0, -20, 10, Math.PI, 0); c.bezierCurveTo(10, -12, 4, -8, 0, 0);
    c.fillStyle = '#0b4a63'; c.strokeStyle = '#fff'; c.lineWidth = 2; c.fill(); c.stroke(); c.beginPath(); c.arc(0, -20, 4, 0, 7); c.fillStyle = '#fff'; c.fill(); c.restore();
  }
  /** Vùng nằm dưới chỗ chạm: dấu và ô chữ trước, rồi tới đảo, rồi tới tỉnh. */
  const pick = (p) => {
    const box = hits.find((k) => k.box && p.x >= k.box[0] && p.x <= k.box[2] && p.y >= k.box[1] && p.y <= k.box[3]); if (box) return box;
    let best = null; const near = (x, y, max, v) => { const d = Math.hypot(x - p.x, y - p.y); if (d < max && (!best || d < best.d)) best = { d, ...v }; };
    for (const k of hits) if (!k.box) near(k.x, k.y, 22, k);
    for (const i of islands) { const [x, y] = at(project(i)); near(x, y, 20, { key: i.id, place: i }); }
    for (const i of outline?.isles ?? []) { const [x, y] = at(i); near(x, y, 14, { key: i.key }); }
    if (best) return best;
    world(); const hit = outline?.provinces.find((q) => c.isPointInPath(q.path, p.x * u, p.y * u, 'evenodd')); flat();
    return hit ? { key: hit.key } : null;
  };
  return { pick, at, want, have, bad };
}
