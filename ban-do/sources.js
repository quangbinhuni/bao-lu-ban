// Lấy số liệu thật, thẳng từ trình duyệt của người dùng, không cần khóa.
// Mỗi hàm trả { at, data }: `at` là lúc nguồn cập nhật (nếu nguồn có nói) hoặc lúc tải về.
import { RIVERS, fold, spots } from './places.js';
import { POINTS } from './points.js';
import { hourlyRain } from './forecast.js';

const HOUR = 3600e3;
const TIMEOUT = 15000;

async function json(url, options = {}) {
  let last;
  for (let i = 0; i < 2; i++) {
    try {
      const res = await fetch(url, { ...options, signal: AbortSignal.timeout(TIMEOUT) });
      if (!res.ok) throw new Error(`Máy chủ trả lời ${res.status}`);
      return await res.json();
    } catch (e) { last = e; }
  }
  throw last;
}

// ---------- Sông ----------
const FLOOD = 'https://flood-api.open-meteo.com/v1/flood';
const column = (list, k) => list.map((p) => p[k]).join(',');
const forecast = (cells) => `${FLOOD}?latitude=${column(cells, 'lat')}&longitude=${column(cells, 'lon')}&daily=river_discharge,river_discharge_max&past_days=3&forecast_days=7`;
const many = (r) => (Array.isArray(r) ? r : [r]);

/** Điểm sông đã tính sẵn ngưỡng cho nơi này, nếu có. */
export const knownRiver = (place) => (place.river ? RIVERS[place.river] : POINTS[place.id]) ?? null;

/** Mô hình chia ô 0,05 độ. Lấy 9 ô quanh giữa xã. */
export function cellsAround({ lat, lon }) {
  const mid = (v) => Math.floor(v / 0.05) * 0.05 + 0.025; const out = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) out.push({ lat: +(mid(lat) + i * 0.05).toFixed(3), lon: +(mid(lon) + j * 0.05).toFixed(3) });
  return out;
}
/** Ngưỡng từ lưu lượng ngày lớn nhất của từng năm: q2 là năm giữa, q5 là năm cao thứ năm trong khoảng 21 năm. */
export function thresholds({ time, river_discharge: q }) {
  const years = {};
  time.forEach((t, i) => { if (q[i] != null) (years[t.slice(0, 4)] ??= []).push(q[i]); });
  const tops = Object.values(years).filter((y) => y.length > 300).map((y) => Math.max(...y)).sort((a, b) => b - a);
  if (tops.length < 15) throw new Error('Thiếu số liệu sông nhiều năm');
  return { q2: Math.round(tops[Math.floor(tops.length / 2)]), q5: Math.round(tops[4]) };
}
const SMALL = 50; // m3/giây: lũ hằng năm nhỏ hơn mức này thì mô hình không đủ tin

async function findRiver(place) {
  const cells = cellsAround(place);
  const list = many(await json(`${FLOOD}?latitude=${column(cells, 'lat')}&longitude=${column(cells, 'lon')}&daily=river_discharge&forecast_days=1`));
  let best = null;
  list.forEach((r, i) => { const q = r.daily.river_discharge[0]; if (q != null && (!best || q > best.q)) best = { ...cells[i], q }; });
  if (!best) return { none: true };
  const past = await json(`${FLOOD}?latitude=${best.lat}&longitude=${best.lon}&daily=river_discharge&start_date=2005-01-01&end_date=2025-12-31`);
  const t = thresholds(past.daily);
  return t.q2 < SMALL ? { none: true } : { lat: best.lat, lon: best.lon, ...t };
}
/** `store` nhớ điểm sông đã tìm trên máy, để mỗi nơi chỉ phải tìm một lần. */
export async function river(place, store) {
  let at = knownRiver(place) ?? store?.get(`song-${place.id}`);
  if (!at) { at = await findRiver(place); store?.set(`song-${place.id}`, at); }
  if (at.none || at.q2 < SMALL) return { at: Date.now(), data: { none: true } };
  return { at: Date.now(), data: readRiver(at, await json(forecast([at]))) };
}
export function readRiver(at, r) {
  if (!Array.isArray(r?.daily?.river_discharge)) throw new Error('Số liệu sông sai dạng');
  return { days: r.daily.time, mean: r.daily.river_discharge, max: r.daily.river_discharge_max, q2: at.q2, q5: at.q5, name: at.name ?? null };
}

// ---------- Mưa, gió, sóng ----------
const WEATHER = 'https://api.open-meteo.com/v1/forecast'; const HOURS = 'timeformat=unixtime&timezone=UTC';
const weatherUrl = (points) => `${WEATHER}?latitude=${points.map((p) => p.lat.toFixed(2)).join(',')}&longitude=${points.map((p) => p.lon.toFixed(2)).join(',')}&hourly=precipitation,wind_speed_10m,wind_gusts_10m&past_hours=25&forecast_hours=26&${HOURS}`;
const worst = (list) => { const max = (k) => Math.max(...list.map((x) => x[k])); return { past: max('past'), next: max('next'), wind: max('wind'), gust: max('gust') }; };

export async function weather(place) {
  const now = Date.now();
  const list = many(await json(weatherUrl(spots(place))));
  return { at: now, data: { ...worst(list.map((r) => readWeather(r, now))), hourly: hourlyRain(list, now) } };
}
export function readWeather(r, now) {
  const { time, precipitation, wind_speed_10m: wind, wind_gusts_10m: gust } = r.hourly;
  // Mỗi giá trị là của một giờ trước mốc giờ đó. Thiếu một giờ thì coi như không có số liệu.
  const part = (list, from, to) => { const x = list.filter((_, i) => time[i] * 1000 > from && time[i] * 1000 <= to); return x.length >= 23 && x.every(Number.isFinite) ? x : null; };
  const sum = (x) => (x ? x.reduce((a, b) => a + b, 0) : NaN); const top = (x) => (x ? Math.max(...x) : NaN);
  const day = 24 * HOUR;
  return { past: sum(part(precipitation, now - day, now)), next: sum(part(precipitation, now, now + day)), wind: top(part(wind, now, now + day)), gust: top(part(gust, now, now + day)) };
}

export async function sea(place) {
  const p = spots(place); const now = Date.now();
  const list = many(await json(`https://marine-api.open-meteo.com/v1/marine?latitude=${column(p, 'lat')}&longitude=${column(p, 'lon')}&hourly=wave_height&forecast_days=2&${HOURS}`));
  return { at: now, data: { wave: readSea(list, now) } };
}
export function readSea(list, now) {
  const tops = list.map((r) => { const x = r.hourly.wave_height.filter((_, i) => r.hourly.time[i] * 1000 > now - HOUR && r.hourly.time[i] * 1000 <= now + 24 * HOUR).filter(Number.isFinite); return x.length >= 20 ? Math.max(...x) : null; }).filter((x) => x != null);
  return tops.length ? Math.max(...tops) : null;
}

// ---------- Cả nước: đọc một lượt ở các điểm mẫu ----------
export async function weatherAt(places) {
  const now = Date.now(); const ask = places.flatMap((p) => spots(p).map((s) => ({ ...s, p })));
  const list = many(await json(weatherUrl(ask)));
  if (list.length !== ask.length) throw new Error('Số liệu thời tiết thiếu điểm');
  const got = new Map(); list.forEach((r, i) => { const p = ask[i].p; got.set(p, [...(got.get(p) ?? []), readWeather(r, now)]); });
  return { at: now, data: [...got].map(([place, l]) => ({ place, ...worst(l) })) };
}
export async function seasAt(places) {
  const now = Date.now(); const ask = places.filter((p) => p.type === 2).flatMap((p) => spots(p).map((s) => ({ ...s, p })));
  const list = many(await json(`https://marine-api.open-meteo.com/v1/marine?latitude=${column(ask, 'lat')}&longitude=${column(ask, 'lon')}&hourly=wave_height&forecast_days=2&${HOURS}`));
  if (list.length !== ask.length) throw new Error('Số liệu sóng thiếu điểm');
  const got = new Map(); list.forEach((r, i) => got.set(ask[i].p, [...(got.get(ask[i].p) ?? []), r]));
  return { at: now, data: [...got].map(([place, l]) => ({ place, wave: readSea(l, now) })) };
}
export async function riversAt(places) {
  const ask = places.map((place) => ({ place, at: knownRiver(place) })).filter((x) => x.at?.q2 >= SMALL);
  const list = many(await json(forecast(ask.map((x) => x.at))));
  if (list.length !== ask.length) throw new Error('Số liệu sông thiếu điểm');
  return { at: Date.now(), data: ask.map((x, i) => ({ place: x.place, ...readRiver(x.at, list[i]) })) };
}

/** Danh sách xã có nguy cơ lũ quét, sạt lở trong sáu giờ tới, từ hệ thống công khai của cơ quan khí tượng thủy văn. */
export async function official(now = Date.now()) {
  let odd = false;
  for (let back = 0; back < 3; back++) {
    const t = new Date(now + 7 * HOUR - back * HOUR).toISOString();
    const body = new URLSearchParams({ sogiodubao: '6', date: `${t.slice(0, 10)} ${t.slice(11, 13)}:00:00` });
    const list = await json('https://luquetsatlo.nchmf.gov.vn/LayerMapBox/getDSCanhbaoSLLQ', { method: 'POST', body });
    const got = readOfficial(list);
    if (got) return got;
    if (list.length) odd = true;
  }
  if (odd) throw new Error('Danh sách cảnh báo có dòng không đọc được');
  // Ba giờ liền hệ thống trả lời đàng hoàng và không nêu xã nào. Giờ chưa tới cũng trả lời y như vậy, nên danh sách trống
  // không chứng minh được là hệ thống đang chạy: risk.js ghi rõ điều đó, không nói là an toàn. `at` là lúc đọc.
  return { at: now, data: { rows: [] } };
}
export function readOfficial(list) {
  if (!Array.isArray(list)) throw new Error('Danh sách cảnh báo sai dạng');
  const rows = list.filter(Boolean).map((x) => ({ code: x.commune_id_2cap, commune: x.commune_name_2cap ?? '', province: x.provinceName_2cap ?? '', slide: x.nguycosatlo, flood: x.nguycoluquet }));
  const times = list.filter(Boolean).map((x) => Number(/\d+/.exec(x.ngay_capnhat ?? '')?.[0])).filter(Number.isFinite);
  return rows.some((r) => r.commune && r.province) && times.length ? { at: Math.max(...times), data: { rows } } : null;
}

export async function quakes(now = Date.now()) {
  const since = new Date(now - 7 * 24 * HOUR).toISOString().slice(0, 19);
  const r = await json(`https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&minlatitude=3&maxlatitude=30&minlongitude=92&maxlongitude=125&orderby=time&limit=100&starttime=${since}`);
  return { at: Date.now(), data: r.features.map((f) => ({ mag: f.properties.mag, time: f.properties.time, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], depth: f.geometry.coordinates[2] })).filter((q) => Number.isFinite(q.mag)) };
}

export async function storms() {
  const r = await json('https://www.gdacs.org/gdacsapi/api/events/geteventlist/EVENTS4APP');
  if (!Array.isArray(r.features)) throw new Error('Số liệu bão sai dạng');
  return { at: Date.now(), data: r.features.filter((f) => f.properties.eventtype === 'TC' && String(f.properties.iscurrent) === 'true').map((f) => ({ name: String(f.properties.name).replace(/^Tropical Cyclone\s*/i, ''), lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] })) };
}

/** Bản chụp số liệu thật ngày 25/12/2026, chỉ dùng cho các phép thử. */
export function fromSnapshot(s, place) {
  const at = Date.parse(s.at);
  const first = Date.parse(`${s.river.first}T00:00:00Z`);
  const days = s.river.mean.lethuy.map((_, i) => new Date(first + i * 24 * HOUR).toISOString().slice(0, 10));
  const k = place.river; const r = s.rain[fold(place.name).replace(/ /g, '-')] ?? [0, 0];
  return {
    river: { at, data: k ? { days, mean: s.river.mean[k], max: s.river.max[k], q2: RIVERS[k].q2, q5: RIVERS[k].q5, name: RIVERS[k].name } : { none: true } },
    weather: { at, data: { past: r[0], next: r[1], wind: 20, gust: 35 } }, sea: { at, data: { wave: 1.5 } },
    official: { at: Date.parse(s.official.updated), data: { rows: s.official.rows.map(([code, commune, province, slide, flood]) => ({ code, commune, province, slide, flood })) } },
    quakes: { at, data: s.quakes.map(([mag, lat, lon, depth, time]) => ({ mag, lat, lon, depth, time })) },
    storms: { at, data: s.storms.map(([name, , lat, lon]) => ({ name, lat, lon })) },
  };
}
