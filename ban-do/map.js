// Vẽ bản đồ lên canvas từ dữ liệu có sẵn trên máy, nên chạy được khi mất mạng.
import { N, depthAt } from './flood.js';
import { t } from './lang.js';

export const DEPTHS = [{ to: 0.5, color: '#e3a6dc', get text() { return t('dưới 0,5 m, tới đầu gối', 'under 0.5 m, knee-deep'); } }, { to: 1.5, color: '#b14bab', get text() { return t('0,5 đến 1,5 m, tới ngực', '0.5 to 1.5 m, chest-deep'); } }, { to: Infinity, color: '#5b1166', get text() { return t('trên 1,5 m, quá đầu trẻ em', 'over 1.5 m, above a child\'s head'); } }];
export const SAT = '#0077c8';
export const RIVER = '#8cc3d6';
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

function layer(paint) {
  const c = document.createElement('canvas'); c.width = N; c.height = N;
  const x = c.getContext('2d'); const im = x.createImageData(N, N);
  for (let i = 0; i < N * N; i++) { const p = paint(i); if (p) { im.data.set(p, i * 4); im.data[i * 4 + 3] = 255; } }
  x.putImageData(im, 0, 0); return c;
}

export function ground(g) {
  const water = rgb(RIVER);
  return layer((i) => {
    if (g.river[i]) return water;
    const x = i % N; const left = g.high[x ? i - 1 : i]; const up = g.high[i >= N ? i - N : i];
    const light = Math.max(-1, Math.min(1, (g.high[i] - left + (g.high[i] - up)) / 40));
    const t = Math.min(1, g.high[i] / 300);
    return [238 - 62 * t + 26 * light, 232 - 50 * t + 26 * light, 214 - 78 * t + 24 * light];
  });
}
const floodLayer = (g, h) => { const cs = DEPTHS.map((d) => rgb(d.color)); return layer((i) => { const d = depthAt(g, i, h); return d ? cs[DEPTHS.findIndex((k) => d <= k.to)] : null; }); };
const maskLayer = (mask) => { const c = rgb(SAT); return layer((i) => (mask[i] ? c : null)); };

/** view: { x, y, z } với x, y là tâm (0-1) và z là độ phóng. */
export function clampView(v) { const half = 0.5 / v.z; return { z: v.z, x: Math.min(1 - half, Math.max(half, v.x)), y: Math.min(1 - half, Math.max(half, v.y)) }; }

export function draw(canvas, { grid, base, area, view, level, mask, places, me }) {
  const px = Math.round(canvas.clientWidth * Math.min(2, devicePixelRatio || 1)); if (!px) return;
  if (canvas.width !== px) { canvas.width = px; canvas.height = px; }
  const x = canvas.getContext('2d'); const u = px / canvas.clientWidth; const v = clampView(view);
  const src = N / v.z; const sx = v.x * N - src / 2; const sy = v.y * N - src / 2;
  const put = (ctx, img, smooth) => { ctx.imageSmoothingEnabled = smooth; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, sx, sy, src, src, 0, 0, px, px); };
  x.globalAlpha = 1; put(x, base, true);
  if (mask) put(x, maskLayer(mask), false);
  if (level > 0) {
    const c = document.createElement('canvas'); c.width = px; c.height = px; const s = c.getContext('2d');
    put(s, floodLayer(grid, level), false);
    // Sọc chéo: nước mô phỏng không bao giờ nhìn giống nước thật.
    s.globalCompositeOperation = 'source-atop'; s.strokeStyle = 'rgba(255,255,255,.55)'; s.lineWidth = 1.6 * u;
    s.beginPath(); for (let k = -px; k < px; k += 8 * u) { s.moveTo(k, px); s.lineTo(k + px, 0); } s.stroke();
    x.drawImage(c, 0, 0);
  }
  const [w, so, e, n] = area.bbox;
  const at = (p) => [(((p.lon - w) / (e - w) - v.x) * v.z + 0.5) * px, (((n - p.lat) / (n - so) - v.y) * v.z + 0.5) * px];
  x.font = `700 ${13 * u}px -apple-system,system-ui,"Segoe UI",Roboto,sans-serif`; x.textBaseline = 'middle'; x.lineJoin = 'round';
  const used = []; const [mx, my] = me ? at(me) : [-1e3, -1e3];
  for (const p of places) {
    const [a, b] = at(p); const tw = x.measureText(p.name).width;
    if (a < 6 * u || b < 34 * u || a > px - 8 * u || b > px - 10 * u) continue;
    const right = a + tw + 14 * u < px; const lx = right ? a + 8 * u : a - tw - 8 * u; const box = [lx, b - 9 * u, lx + tw, b + 9 * u];
    if (used.some((o) => box[0] < o[2] && box[2] > o[0] && box[1] < o[3] && box[3] > o[1])) continue;
    used.push(box);
    x.fillStyle = '#17262d'; x.beginPath(); x.arc(a, b, 3 * u, 0, 7); x.fill();
    x.strokeStyle = 'rgba(255,255,255,.92)'; x.lineWidth = 4 * u; x.strokeText(p.name, lx, b); x.fillText(p.name, lx, b);
  }
  if (me) {
    x.save(); x.translate(mx, my); x.scale(u, u); x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(-5, -10, -13, -15, -13, -25); x.arc(0, -25, 13, Math.PI, 0); x.bezierCurveTo(13, -15, 5, -10, 0, 0);
    x.fillStyle = '#17262d'; x.strokeStyle = '#fff'; x.lineWidth = 2.5; x.fill(); x.stroke(); x.beginPath(); x.arc(0, -25, 5, 0, 7); x.fillStyle = '#fff'; x.fill(); x.restore();
  }
}
