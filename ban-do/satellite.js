// Ảnh ra-đa Sentinel-1 mới nhất (nhìn xuyên mây, vài ngày một lần) từ Microsoft Planetary Computer, không cần khóa.
import { N } from './flood.js';

const API = 'https://planetarycomputer.microsoft.com/api';
const get = async (url, options) => { const r = await fetch(url, { ...options, signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(`Vệ tinh: ${r.status}`); return r; };

export const pickImage = (features, bbox) => features
  .filter((f) => f.bbox[0] <= bbox[0] && f.bbox[1] <= bbox[1] && f.bbox[2] >= bbox[2] && f.bbox[3] >= bbox[3])
  .sort((a, b) => b.properties.datetime.localeCompare(a.properties.datetime))[0] ?? null;

/** Ô nước: sóng ra-đa dội về rất yếu, đất thấp, không phải sông hồ thường xuyên. Ruộng đang ngập cũng hiện ra. */
export function waterMask(rgba, grid) {
  const mask = new Uint8Array(N * N); let seen = 0;
  for (let i = 0; i < N * N; i++) { if (!rgba[i * 4 + 3]) continue; seen++; if (rgba[i * 4] < 56 && !grid.river[i] && grid.low[i] < 15) mask[i] = 1; }
  return seen > N * N * 0.6 ? mask : null;
}

export async function latest(area, grid, now = Date.now()) {
  const from = new Date(now - 20 * 864e5).toISOString().slice(0, 10); const to = new Date(now).toISOString().slice(0, 10);
  const found = await (await get(`${API}/stac/v1/search`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ collections: ['sentinel-1-rtc'], bbox: area.bbox, datetime: `${from}/${to}`, limit: 30 }) })).json();
  const image = pickImage(found.features ?? [], area.bbox);
  if (!image) throw new Error('Chưa có ảnh phủ hết vùng');
  const res = await get(`${API}/data/v1/item/bbox/${area.bbox.join(',')}/${N}x${N}.png?collection=sentinel-1-rtc&item=${encodeURIComponent(image.id)}&assets=vv&rescale=0,0.1&nodata=-32768&resampling=average`);
  const mask = waterMask(await pixels(await res.blob()), grid);
  if (!mask) throw new Error('Ảnh thiếu nhiều chỗ');
  return { mask, at: Date.parse(image.properties.datetime) };
}

export async function pixels(blob) {
  const bitmap = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const c = document.createElement('canvas'); c.width = N; c.height = N;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bitmap, 0, 0);
  return x.getImageData(0, 0, N, N).data;
}
