import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assess, blankText, overall, riverRisk, rainRisk, seaRisk, slideRisk, quakeRisk, stormRisk, shaking, windForce, windRisk, vnDate, MAX_AGE } from '../ban-do/risk.js';
import { DEFAULT, RIVERS, TWINS, fold, fullName, locate, readPlaces, sameCommune, search } from '../ban-do/places.js';
import { cellsAround, fromSnapshot, official as loadOfficial, readOfficial, readRiver, readSea, readWeather, river as loadRiver, thresholds } from '../ban-do/sources.js';
import { hotspots, ranked, regions, samples, summary, warned } from '../ban-do/hot.js';
import { POINTS } from '../ban-do/points.js';
import { clamp, fit, project, unproject } from '../ban-do/vnmap.js';
import { daylight, stamp } from '../ban-do/sky.js';

const snap = JSON.parse(readFileSync(new URL('../snapshot.json', import.meta.url)));
const now = Date.parse(snap.at);
const read = (f) => JSON.parse(readFileSync(new URL(`../maps/${f}.json`, import.meta.url)));
const PLACES = readPlaces(read('xa'));
const place = (id, pcode = '44') => PLACES.find((p) => p.pcode === pcode && fold(p.name).replace(/ /g, '-') === id);
const H = 3600e3;
const river = (q, max = q) => ({ at: now, data: { days: [vnDate(now), vnDate(now + 24 * H), vnDate(now + 48 * H)], mean: [q, q, q], max: [max, max, max], q2: 371, q5: 444, name: 'sông Kiến Giang' } });

test('bản chụp ngày 25/12/2026: đủ số liệu cho mọi xã Quảng Trị, không xã nào báo nguy hiểm', () => {
  for (const p of PLACES.filter((x) => x.pcode === '44')) {
    const a = assess(p, fromSnapshot(snap, p), now);
    assert.deepEqual(a.overall.gaps, [], p.name);
    assert.equal(a.overall.level, 0, p.name);
  }
});
test('ngưỡng sông', () => {
  const p = place('le-thuy');
  for (const [q, want] of [[13, 0], [186, 1], [371, 2], [444, 3]]) assert.equal(riverRisk(p, river(q), now).level, want, String(q));
  assert.equal(riverRisk(p, river(20, 400), now).level, 1, 'dự báo xấu nhất vượt lũ thường gặp');
});
test('sông: thiếu ngày hôm nay, giá trị trống hoặc số liệu cũ là không có số liệu', () => {
  const p = place('le-thuy');
  assert.equal(riverRisk(p, river(13), now + 25 * H).state, 'missing');
  const hole = river(13); hole.data.mean[1] = null;
  assert.equal(riverRisk(p, hole, now).level, null);
  const old = river(13); old.data.days = ['2026-12-01', '2026-12-02', '2026-12-03'];
  assert.equal(riverRisk(p, old, now).level, null);
  assert.equal(riverRisk(place('khe-sanh'), { at: now, data: { none: true } }, now).state, 'none');
});
test('ngưỡng mưa', () => {
  for (const [mm, want] of [[0, 0], [49.9, 0], [50, 1], [100, 2], [200, 3]]) assert.equal(rainRisk({ at: now, data: { past: 0, next: mm } }, now).level, want);
  assert.equal(rainRisk({ at: now, data: { past: NaN, next: 3 } }, now).level, null);
});
test('thời tiết: thiếu giờ thì không cộng', () => {
  const t0 = Math.floor(now / H) * 3600; const time = [...Array(72)].map((_, i) => t0 + (i - 30) * 3600);
  const mm = time.map(() => 2); const wind = time.map((_, i) => i); const gust = time.map((_, i) => i + 10);
  const r = readWeather({ hourly: { time, precipitation: mm, wind_speed_10m: wind, wind_gusts_10m: gust } }, now);
  assert.equal(r.past, 48); assert.equal(r.next, 48); assert.equal(r.wind, 54); assert.equal(r.gust, 64);
  mm[25] = null; wind[40] = null;
  const bad = readWeather({ hourly: { time, precipitation: mm, wind_speed_10m: wind, wind_gusts_10m: gust } }, now);
  assert.ok(Number.isNaN(bad.past)); assert.ok(Number.isNaN(bad.wind));
  assert.equal(windRisk({ at: now, data: bad }, now).level, null);
});
test('gió theo cấp, sóng theo mét', () => {
  assert.deepEqual([0, 38, 39, 62, 89, 118].map(windForce), [0, 5, 6, 8, 10, 12]);
  const w = (wind, gust) => windRisk({ at: now, data: { wind, gust } }, now).level;
  assert.deepEqual([w(30, 50), w(39, 50), w(30, 62), w(62, 80), w(89, 90), w(50, 118)], [0, 1, 1, 2, 3, 3]);
  const s = (wave) => seaRisk({ at: now, data: { wave } }, now);
  assert.deepEqual([1, 2.5, 4, 6].map((x) => s(x).level), [0, 1, 2, 3]); assert.equal(s(null).state, 'none');
  const hours = (v) => ({ hourly: { time: [...Array(48)].map((_, i) => Math.floor(now / H) * 3600 + i * 3600), wave_height: Array(48).fill(v) } });
  assert.equal(readSea([hours(1.2), hours(3)], now), 3); assert.equal(readSea([hours(null)], now), null);
});
const row = (o) => ({ code: 1797, commune: 'Tà Rụt', province: 'Quảng Trị', slide: 'Cao', flood: 'Trung bình', ...o });
test('cảnh báo chính thức: đúng tên, đúng tỉnh', () => {
  const src = (...rows) => ({ at: now, data: { rows } });
  assert.equal(slideRisk(place('ta-rut'), src(row()), now).level, 2);
  assert.match(slideRisk(place('ta-rut'), src(row()), now).text, /sạt lở đất mức cao/);
  assert.equal(slideRisk(place('dong-ha'), src(row({ code: 9999, commune: 'P. Đông Hà', slide: 'Rất cao' })), now).level, 3);
  assert.equal(slideRisk(place('dong-ha'), src(row({ code: 9999, commune: 'P. Nam Đông Hà' })), now).level, 0);
  assert.equal(slideRisk(place('dong-ha'), src(row({ code: 9999, commune: 'Đông Hà', province: 'Hà Tĩnh' })), now).level, 0);
  assert.equal(slideRisk(place('ta-rut'), src(row({ slide: 'Cực kỳ cao' })), now).level, null, 'mức lạ không được coi là an toàn');
  assert.equal(slideRisk(place('ta-rut'), src(row()), now + 4 * H).level, null, 'danh sách cũ');
});
const line = (o) => ({ commune_id_2cap: 1797, commune_name_2cap: 'Tà Rụt', provinceName_2cap: 'Quảng Trị', nguycosatlo: 'Cao', nguycoluquet: null, ngay_capnhat: `/Date(${now})/`, ...o });
async function answer(...replies) { // mỗi lần hỏi một câu trả lời; hết thì lặp câu cuối
  const real = globalThis.fetch; let i = 0; const asked = [];
  globalThis.fetch = async (u, o) => { asked.push(o.body.get('date')); const r = replies[Math.min(i++, replies.length - 1)]; if (r instanceof Error) throw r; return new Response(typeof r === 'string' ? r : JSON.stringify(r), { status: r === 'hỏng' ? 500 : 200 }); };
  try { return { got: await loadOfficial(now), asked }; } catch (error) { return { error, asked }; } finally { globalThis.fetch = real; }
}
test('danh sách chính thức: trống thì đọc là trống, hỏng thì vẫn là thiếu số liệu', async () => {
  const empty = await answer([]); assert.deepEqual(empty.got, { at: now, data: { rows: [] } }); assert.equal(empty.asked.length, 3, 'hỏi đủ ba giờ rồi mới nói là trống');
  const full = await answer([line()]); assert.equal(full.got.data.rows.length, 1); assert.equal(full.asked.length, 1);
  const late = await answer([], [line()]); assert.equal(late.got.data.rows[0].commune, 'Tà Rụt', 'giờ này chưa có thì lấy giờ trước');
  for (const bad of [new TypeError('mất mạng'), 'hỏng', '<html>', { error: 1 }, [null], [{ x: 1 }], [line({ ngay_capnhat: null })], [line({ commune_name_2cap: null })]]) assert.ok((await answer(bad)).error, `phải là lỗi: ${JSON.stringify(bad)}`);
  assert.ok((await answer([], new TypeError('mất mạng'))).error, 'một giờ trống, giờ sau lỗi thì chưa kết luận là trống');
  assert.ok((await answer([], [null], [])).error, 'có dòng lạ thì không gọi là trống');
  assert.equal(readOfficial([]), null); assert.throws(() => readOfficial({ error: 1 }));
});
test('danh sách trống: nói rõ không có xã nào, không hứa an toàn, không làm nhẹ nguồn khác', () => {
  const p = place('ta-rut'); const official = { at: now, data: { rows: [] } }; const d = { ...fromSnapshot(snap, p), official };
  const calm = { ...d, weather: { at: now, data: { past: 0, next: 0, wind: 5, gust: 10 } }, river: { at: now, data: { none: true } }, storms: { at: now, data: [] }, quakes: { at: now, data: [] } };
  const a = assess(p, calm, now); assert.equal(a.risks.slide.level, 0); assert.equal(a.overall.level, 0); assert.equal(a.overall.blank, true); assert.deepEqual(a.overall.gaps, []);
  assert.match(a.risks.slide.text, /Không có xã nào trong danh sách/); assert.match(a.risks.slide.detail, /đọc lúc .*có thể hệ thống đó đang ngừng.*không có nghĩa là chắc chắn an toàn/);
  assert.doesNotMatch(blankText(official, now), /an toàn/);
  const wet = assess(p, { ...calm, weather: { at: now, data: { past: 250, next: 250, wind: 5, gust: 10 } } }, now); const before = assess(p, { ...calm, official: undefined, weather: { at: now, data: { past: 250, next: 250, wind: 5, gust: 10 } } }, now);
  assert.ok(wet.overall.level >= 2); assert.equal(wet.overall.level, before.overall.level, 'mưa to vẫn nâng mức y như khi thiếu danh sách');
  assert.equal(assess(p, calm, now + 4 * H).risks.slide.state, 'missing', 'quá ba giờ thì lại là thiếu số liệu'); assert.equal(assess(p, { ...calm, official: undefined }, now).overall.level, null);
  assert.equal(assess(p, { ...calm, official: { at: now, data: { rows: [row({ commune: 'La Lay' })] } } }, now).overall.blank, false);
  const far = assess(place('hoang-sa', '48'), calm, now).overall; assert.equal(far.blank, false, 'Hoàng Sa không xét lũ quét');
});
test('cả nước: danh sách trống thì hết xám, danh sách lỗi thì vẫn xám', () => {
  const calm = { weather: { at: now, data: [] }, rivers: { at: now, data: [] }, seas: { at: now, data: [] }, storms: { at: now, data: [] }, quakes: { at: now, data: [] } };
  const empty = hotspots(PLACES, { ...calm, official: { at: now, data: { rows: [] } } }, now); assert.deepEqual(empty.gaps, []); assert.equal(empty.blank, true); assert.ok([...regions(PLACES, empty).values()].every((r) => r.level === 0));
  const lost = hotspots(PLACES, calm, now); assert.equal(lost.blank, false); assert.deepEqual(lost.gaps, ['lũ quét, sạt lở']); assert.ok([...regions(PLACES, lost).values()].every((r) => r.level === null));
});
test('động đất', () => {
  const p = place('khe-sanh'); const q = (mag, lat, lon, ago = 1) => ({ at: now, data: [{ mag, lat, lon, depth: 10, time: now - ago * H }] });
  assert.equal(quakeRisk(p, q(4.6, 16.9, 95.66), now).level, 0);
  assert.equal(quakeRisk(p, q(5, 16.7, 106.9), now).level >= 2, true);
  assert.equal(quakeRisk(p, q(6.5, 16.65, 106.75), now).level, 3);
  assert.equal(quakeRisk(p, q(6.5, 16.65, 106.75, 30), now).level, 0);
  assert.ok(shaking(7, 1000, 10) < 4.5);
});
test('bão', () => {
  assert.equal(stormRisk(place('truong-sa', '56'), { at: now, data: [{ name: 'X', lat: 11.4, lon: 115.5 }] }, now).level, 3, 'tính từ đảo gần nhất, không chỉ từ đảo Trường Sa Lớn');
  const s = (lat, lon) => ({ at: now, data: [{ name: 'X', lat, lon }] });
  assert.equal(stormRisk(place('dong-hoi'), s(17, 113), now).level, 1);
  assert.equal(stormRisk(place('dong-hoi'), s(17, 108), now).level, 3);
  assert.equal(stormRisk(place('dong-hoi'), { at: now, data: [] }, now).level, 0);
});
test('mức chung: thiếu nguồn thì không nói "chưa thấy nguy hiểm"', () => {
  const ok = { level: 0, state: 'ok' }; const gone = { level: null, state: 'missing' }; const none = { level: null, state: 'none' };
  assert.equal(overall({ a: ok, b: gone }).level, null);
  assert.equal(overall({ a: ok, b: gone }).title, 'Chưa đủ số liệu');
  assert.equal(overall({ a: gone }).title, 'Không có số liệu');
  assert.equal(overall({ a: ok, b: none }).level, 0);
  assert.equal(overall({ a: { level: 3, state: 'ok' }, b: gone }).level, 3, 'nguy hiểm vẫn hiện dù thiếu nguồn khác');
});
test('mọi nguồn đều có hạn dùng và hết hạn là mất mức', () => {
  const p = place('dong-ha'); const d = fromSnapshot(snap, p);
  assert.equal(assess(p, d, now + Math.max(...Object.values(MAX_AGE)) + H).overall.level, null);
  assert.equal(assess(p, {}, now).overall.title, 'Không có số liệu');
});
test('danh sách xã cả nước', async () => {
  assert.equal(PLACES.length, 3321); assert.equal(new Set(PLACES.map((p) => p.id)).size, 3321); assert.equal(new Set(PLACES.map((p) => p.pcode)).size, 34);
  assert.deepEqual(PLACES.find((p) => p.id === DEFAULT.id), DEFAULT, 'nơi mặc định khớp danh sách'); assert.equal(fullName(DEFAULT), 'Phường Đồng Hới, Quảng Trị');
  assert.equal(PLACES.filter((p) => p.type === 2).length, 13, 'mười ba đặc khu');
  assert.equal(fullName(place('hoang-sa', '48')), 'Đặc khu Hoàng Sa, Đà Nẵng'); assert.equal(fullName(place('truong-sa', '56')), 'Đặc khu Trường Sa, Khánh Hòa');
  const twins = {}; for (const p of PLACES) (twins[`${p.pcode} ${fold(p.name)}`] ??= []).push(p);
  assert.deepEqual(new Set(Object.keys(twins).filter((k) => twins[k].length > 1)), TWINS);
  for (const p of PLACES) if (p.river) assert.ok(RIVERS[p.river], p.name);
});
test('tên trong bản tin khớp đúng một xã', () => {
  const one = (name, province) => PLACES.filter((p) => sameCommune(p, name, province)).map((p) => p.name);
  assert.deepEqual(one('Văn Lang', 'Thái Nguyên'), ['Văn Lang']); assert.deepEqual(one('Văn Lăng', 'Thái Nguyên'), ['Văn Lăng']);
  assert.deepEqual(one('P. 3 Bảo Lộc', 'Lâm Đồng'), ['3 Bảo Lộc']); assert.deepEqual(one('Cư M’gar', 'Đắk Lắk'), ["Cư M'gar"]);
  assert.deepEqual(one('P. Hoà Khánh', 'TP. Đà Nẵng'), ['Hòa Khánh']); assert.deepEqual(one('Đặc khu Vân Đồn', 'Quảng Ninh'), ['Vân Đồn']);
});
test('tìm kiếm', () => {
  const s = (q) => search(PLACES, q).map(fullName);
  assert.equal(s('dong hoi')[0], 'Phường Đồng Hới, Quảng Trị'); assert.deepEqual(s('trường sa'), ['Đặc khu Trường Sa, Khánh Hòa']);
  assert.deepEqual(s('tan thanh ca mau'), ['Phường Tân Thành, Cà Mau']); assert.deepEqual(s('  '), []);
});
test('định vị theo ranh giới xã', async () => {
  const at = (lat, lon) => locate(PLACES, { lat, lon }, async (c) => read(`xa/${c}`));
  assert.equal(fullName((await at(21.0287, 105.8524)).place), 'Phường Hoàn Kiếm, Hà Nội'); assert.equal((await at(10.7725, 106.698)).place.name, 'Bến Thành');
  assert.equal((await at(11.43, 114.33)).place.name, 'Trường Sa'); assert.equal((await at(8.61, 104.72)).place.name, 'Đất Mũi');
  assert.equal(await at(17.4, 104.8), null, 'Lào'); assert.equal(await at(23.5, 108), null, 'Trung Quốc');
  const off = await locate(PLACES, { lat: 17.469, lon: 106.622 }, async () => { throw new Error('mất mạng'); });
  assert.equal(off.exact, false, 'không tải được ranh giới thì chỉ là gần đúng');
});
test('ngưỡng sông tính từ nhiều năm', () => {
  const time = []; const q = []; for (let y = 2005; y <= 2025; y++) for (let d = 0; d < 365; d++) { time.push(new Date(Date.UTC(y, 0, 1 + d)).toISOString().slice(0, 10)); q.push(d === 200 ? (y - 2004) * 100 : 5); }
  assert.deepEqual(thresholds({ time, river_discharge: q }), { q2: 1100, q5: 1700 });
  assert.throws(() => thresholds({ time: time.slice(0, 900), river_discharge: q.slice(0, 900) }));
  assert.equal(cellsAround({ lat: 17.453, lon: 106.631 }).length, 9); assert.deepEqual(cellsAround({ lat: 17.453, lon: 106.631 })[4], { lat: 17.475, lon: 106.625 });
});
test('sông: nơi chưa có điểm sẵn thì tự tìm một lần rồi nhớ', async () => {
  const p = PLACES.find((x) => !x.river && !POINTS[x.id] && !x.far); const m = new Map(); const calls = []; const keep = globalThis.fetch;
  const store = { get: (k) => m.get(k), set: (k, v) => m.set(k, v) };
  globalThis.fetch = async (u) => {
    calls.push(u); const cells = new URL(u).searchParams.get('latitude').split(',').length;
    if (u.includes('start_date')) { const time = []; const q = []; for (let y = 2005; y <= 2025; y++) for (let d = 0; d < 365; d++) { time.push(new Date(Date.UTC(y, 0, 1 + d)).toISOString().slice(0, 10)); q.push(d === 9 ? 500 + y : 5); } return { ok: true, json: async () => ({ daily: { time, river_discharge: q } }) }; }
    if (cells > 1) return { ok: true, json: async () => [...Array(cells)].map((_, i) => ({ daily: { river_discharge: [i === 7 ? 40 : i === 2 ? null : 3] } })) };
    return { ok: true, json: async () => ({ daily: { time: ['2026-12-25'], river_discharge: [9], river_discharge_max: [10] } }) };
  };
  try {
    const a = await loadRiver(p, store); assert.equal(calls.length, 3); assert.equal(a.data.q2, 2515); assert.equal(m.get(`song-${p.id}`).lat, cellsAround(p)[7].lat);
    await loadRiver(p, store); assert.equal(calls.length, 4, 'lần sau chỉ còn một lượt đọc');
  } finally { globalThis.fetch = keep; }
});
test('đảo xa không xét lũ sông, xã trong đất liền không xét sóng', () => {
  const keys = (p) => Object.keys(assess(p, {}, now).risks);
  assert.deepEqual(keys(place('hoang-sa', '48')), ['rain', 'wind', 'sea', 'storm', 'quake']); assert.ok(!keys(place('khe-sanh')).includes('sea')); assert.ok(keys(DEFAULT).includes('sea'));
});
test('điểm nóng cả nước', () => {
  const official = { at: now, data: { rows: [row(), row({ commune: 'Xã Không Có Thật' }), { commune: 'P. Hải Vân', province: 'TP. Đà Nẵng', slide: 'Trung bình', flood: 'Rất cao' }] } };
  const w = (id, pcode, next, gust = 20) => ({ place: place(id, pcode), past: 0, next, wind: 10, gust });
  const src = { official, weather: { at: now, data: [w('ta-rut', '44', 120), w('truong-sa', '56', 3, 70), w('dong-hoi', '44', 5)] }, rivers: { at: now, data: [{ place: place('le-thuy'), ...river(400).data }] }, storms: { at: now, data: [{ name: 'X', lat: 17, lon: 113 }] }, seas: { at: now, data: [{ place: place('hoang-sa', '48'), wave: 4.5 }] }, quakes: { at: now, data: [{ mag: 5, lat: 14.6, lon: 108.2, depth: 10, time: now - H }] } };
  const h = hotspots(PLACES, src, now); const of = (n) => h.spots.find((x) => x.place.name === n);
  assert.deepEqual(h.gaps, []); assert.equal(h.spots[0].place.name, 'Hải Vân'); assert.equal(h.spots[0].level, 3); assert.equal(h.spots[0].official, true);
  assert.equal(of('Tà Rụt').level, 2); assert.deepEqual(of('Tà Rụt').why.map((x) => x.kind), ['slide', 'rain', 'storm']); assert.equal(of('Tà Rụt').why[0].official, true);
  assert.equal(of('Trường Sa').official, false); assert.equal(of('Lệ Thủy').why[0].kind, 'river'); assert.deepEqual(of('Đồng Hới').why.map((x) => x.kind), ['storm']);
  assert.ok(of('Hoàng Sa').why.some((x) => x.kind === 'storm')); assert.ok(h.spots.some((x) => x.why.some((y) => y.kind === 'quake')));
  assert.equal(warned(PLACES, official.data.rows).lost, 1);
  // Mức ở bản đồ cả nước phải khớp với mức ở trang của xã.
  const p = place('ta-rut'); assert.equal(assess(p, { official, weather: { at: now, data: src.weather.data[0] } }, now).risks.slide.level, 2);
  assert.deepEqual(hotspots(PLACES, {}, now).gaps.length, 6); assert.equal(hotspots(PLACES, { ...src, official: { ...official, at: now - 9 * H } }, now).gaps[0], 'lũ quét, sạt lở');
});
test('tô màu từng vùng và câu tả cả nước', () => {
  const calm = { official: { at: now, data: { rows: [row({ slide: null, flood: null })] } }, weather: { at: now, data: [] }, rivers: { at: now, data: [] }, seas: { at: now, data: [] }, storms: { at: now, data: [] }, quakes: { at: now, data: [] } };
  let h = hotspots(PLACES, calm, now); let m = regions(PLACES, h);
  assert.equal(m.size, 34 + 13); assert.ok([...m.values()].every((r) => r.level === 0)); assert.equal(summary(m, h.gaps), 'Chưa thấy nguy hiểm trên cả nước.');
  h = hotspots(PLACES, { ...calm, weather: null }, now); m = regions(PLACES, h);
  assert.ok([...m.values()].every((r) => r.level === null), 'thiếu nguồn thì không tô màu an toàn'); assert.match(summary(m, h.gaps), /^Chưa đủ số liệu/);
  h = hotspots(PLACES, { ...calm, official: { at: now, data: { rows: [row(), row({ commune: 'La Lay' }), { commune: 'P. Hải Vân', province: 'TP. Đà Nẵng', slide: null, flood: 'Rất cao' }] } }, weather: { at: now, data: [{ place: place('truong-sa', '56'), past: 0, next: 0, wind: 46, gust: 60 }] } }, now); m = regions(PLACES, h);
  assert.equal(m.get('44').level, 2); assert.equal(m.get('44').why[0].places.length, 2); assert.equal(m.get('48').level, 3); assert.equal(m.get('22736').level, 1); assert.equal(m.get('56').level, 0, 'gió ở Trường Sa không tô màu đất liền Khánh Hòa');
  assert.equal(summary(m, h.gaps), 'Rất nguy hiểm ở Đà Nẵng. Nguy hiểm ở Quảng Trị.'); assert.deepEqual(ranked(m).map((r) => r.name), ['Đà Nẵng', 'Quảng Trị', 'Quần đảo Trường Sa']);
});
test('sóng mức Chú ý không kéo mức chung của xã trong đất liền, nhưng vẫn kéo mức của đảo', () => {
  const d = { ...fromSnapshot(snap, DEFAULT), sea: { at: now, data: { wave: 3 } } };
  const a = assess(DEFAULT, d, now); assert.equal(a.overall.level, 0); assert.equal(a.overall.boats, true); assert.equal(a.risks.sea.level, 1);
  assert.equal(assess(place('con-co'), d, now).overall.level, 1); assert.equal(assess(DEFAULT, { ...d, sea: { at: now, data: { wave: 4.2 } } }, now).overall.level, 2);
});
test('điểm mẫu có thật và có ngưỡng sông hợp lý', () => {
  for (const [id, r] of Object.entries(POINTS)) { const p = PLACES.find((x) => x.id === id); assert.ok(p, id); assert.ok(Math.abs(r.lat - p.lat) < 0.08 && Math.abs(r.lon - p.lon) < 0.08, p.name); assert.ok(r.q5 >= r.q2 && r.q2 > 0, p.name); }
  const s = samples(PLACES); assert.equal(s.length, Object.keys(POINTS).length + 6 + 13); assert.equal(new Set(s.map((p) => p.pcode)).size, 34);
});
test('bản đồ cả nước: chiếu và giới hạn khung', () => {
  const p = { lat: 16.534, lon: 111.608 }; const q = unproject(project(p)); assert.ok(Math.abs(q.lat - p.lat) < 1e-9 && Math.abs(q.lon - p.lon) < 1e-9);
  const z = fit(360, 396); const v = clamp({ x: 0, y: 0, z: 0 }, 360, 396, 9); assert.equal(v.z, z);
  const seen = (pt) => { const o = project(pt); const s = 256 * 2 ** v.z; return Math.abs(o.x - v.x) * s <= 180.01 && Math.abs(o.y - v.y) * s <= 198.01; };
  for (const pt of [{ lat: 23.39, lon: 105.3 }, { lat: 8.56, lon: 104.8 }, { lat: 17.12, lon: 112.7 }, { lat: 7.2, lon: 113.8 }, { lat: 11.4, lon: 117.8 }]) assert.ok(seen(pt), JSON.stringify(pt));
  assert.equal(new Date(stamp('20261225143000')).toISOString(), '2026-12-25T14:30:00.000Z');
  assert.deepEqual(daylight([{ at: stamp('20261225023000') }, { at: stamp('20261225143000') }]).length, 1);
});
test('số liệu sông sai dạng thì báo lỗi', () => { assert.throws(() => readRiver({ q2: 1, q5: 2 }, {})); assert.throws(() => readRiver({}, { error: true })); });
