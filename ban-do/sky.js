// Ảnh vệ tinh cả nước, không cần khóa.
// Mây: Himawari-9 của Cơ quan Khí tượng Nhật Bản (JMA), cứ 10 phút một ảnh. Mặt đất: ra-đa Sentinel-1, vài ngày một ảnh.
const JMA = 'https://www.jma.go.jp/bosai/himawari/data/satimg'; const PC = 'https://planetarycomputer.microsoft.com/api';
const get = async (url, options) => { const r = await fetch(url, { ...options, signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(`Ảnh vệ tinh: ${r.status}`); return r.json(); };
export const stamp = (t) => Date.UTC(+t.slice(0, 4), +t.slice(4, 6) - 1, +t.slice(6, 8), +t.slice(8, 10), +t.slice(10, 12));

/** Danh sách ảnh mây của khoảng một ngày rưỡi gần đây, cũ trước mới sau. */
export async function frames() {
  const list = await get(`${JMA}/targetTimes_fd.json`);
  const out = list.map((t) => ({ base: t.basetime, valid: t.validtime, at: stamp(t.validtime) })).filter((t) => Number.isFinite(t.at)).sort((a, b) => a.at - b.at);
  if (!out.length) throw new Error('Không có ảnh mây');
  return out;
}
/** Ảnh màu chỉ dùng được khi cả nước đều sáng: khoảng 7 giờ tới 16 giờ 30. */
export const daylight = (list) => list.filter((t) => { const m = (Math.floor(t.at / 60e3) + 420) % 1440; return m >= 420 && m <= 990; });
export const cloud = (t, kind) => ({ min: 3, max: 5, url: (z, x, y) => `${JMA}/${t.base}/fd/${t.valid}/${kind === 'day' ? 'REP/ETC' : 'SND/ETC'}/${z}/${x}/${y}.jpg` });

export async function radar(now = Date.now()) {
  const day = (ms) => new Date(ms).toISOString().slice(0, 10);
  const r = await get(`${PC}/data/v1/mosaic/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ collections: ['sentinel-1-rtc'], datetime: `${day(now - 14 * 864e5)}/${day(now)}`, sortby: [{ field: 'datetime', direction: 'desc' }] }) });
  if (!r.searchid) throw new Error('Không mở được ảnh ra-đa');
  return { min: 8, max: 13, url: (z, x, y) => `${PC}/data/v1/mosaic/${r.searchid}/tiles/WebMercatorQuad/${z}/${x}/${y}@1x.png?collection=sentinel-1-rtc&assets=vv&rescale=0,0.3&nodata=-32768` };
}
/** Giờ chụp của ảnh ra-đa mới nhất phủ lên điểm này. */
export async function radarTime(p, now = Date.now()) {
  const day = (ms) => new Date(ms).toISOString().slice(0, 10);
  const r = await get(`${PC}/stac/v1/search`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ collections: ['sentinel-1-rtc'], intersects: { type: 'Point', coordinates: [p.lon, p.lat] }, datetime: `${day(now - 14 * 864e5)}/${day(now)}`, sortby: [{ field: 'datetime', direction: 'desc' }], limit: 1 }) });
  const t = r.features?.[0]?.properties?.datetime; return t ? Date.parse(t) : null;
}

/** Điểm nhiệt vệ tinh VIIRS thấy trong ngày, qua NASA GIBS: một ảnh trong suốt phủ cả nước. */
export function fires(ms, project) {
  const box = [101, 5.5, 118.5, 24]; const nw = project({ lon: box[0], lat: box[3] }); const se = project({ lon: box[2], lat: box[1] });
  const R = 20037508.342789244; const m = (p) => [(p.x * 2 - 1) * R, (1 - p.y * 2) * R]; const [x0, y1] = m(nw); const [x1, y0] = m(se);
  const day = new Date(ms).toISOString().slice(0, 10); const w = 1100; const h = Math.round((w * (y1 - y0)) / (x1 - x0));
  return { nw, se, day, url: `https://gibs.earthdata.nasa.gov/wms/epsg3857/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=VIIRS_NOAA20_Thermal_Anomalies_375m_All&STYLES=&FORMAT=image/png&TRANSPARENT=true&CRS=EPSG:3857&BBOX=${[x0, y0, x1, y1].map(Math.round)}&WIDTH=${w}&HEIGHT=${h}&TIME=${day}` };
}
