import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { byProvince, coverOf, coverText, group, history, historyText, inVietnam, isNew, mwText, pickFire, readTile, recent, seenText, since } from '../ban-do/fire.js';
import { setLang } from '../ban-do/lang.js';
const raw = JSON.parse(readFileSync(new URL('../maps/vn.json', import.meta.url), 'utf8')); const real = globalThis.fetch;
afterEach(() => { setLang('vi'); globalThis.fetch = real; });

// Viết một ô dữ liệu giống của NASA, để thử phần đọc.
const num = (n) => { const o = []; do { o.push((n % 128) | (n > 127 ? 128 : 0)); n = Math.floor(n / 128); } while (n); return o; };
const bytes = (id, b) => [...num(id * 8 + 2), ...num(b.length), ...b]; const utf = (s) => [...new TextEncoder().encode(s)];
const value = (v) => { if (typeof v === 'string') return bytes(1, utf(v)); const b = new Uint8Array(8); new DataView(b.buffer).setFloat64(0, v, true); return [...num(3 * 8 + 1), ...b]; };
export function makeTile(rows) {
  const keys = []; const values = []; const at = (l, v) => { let i = l.indexOf(v); if (i < 0) i = l.push(v) - 1; return i; };
  const features = rows.map((r) => bytes(2, [...bytes(2, Object.entries(r).flatMap(([k, v]) => [...num(at(keys, k)), ...num(at(values, v))])), ...num(3 * 8), 1, ...bytes(4, [9, 50, 34])]));
  return new Uint8Array(bytes(3, [...num(15 * 8), 2, ...bytes(1, utf('fires')), ...features.flat(), ...keys.flatMap((k) => bytes(3, utf(k))), ...values.flatMap((v) => bytes(4, value(v))), ...num(5 * 8), ...num(4096)]));
}
const row = (LATITUDE, LONGITUDE, ACQ_TIME, FRP, CONFIDENCE = 'nominal', ACQ_DATE = '2026-12-31') => ({ LATITUDE, LONGITUDE, ACQ_DATE, ACQ_TIME, FRP, CONFIDENCE });
const NOW = Date.parse('2026-12-31T20:00:00Z');

test('đọc đúng tọa độ, giờ, nhiệt và độ tin cậy từ ô của NASA', () => {
  const p = readTile(makeTile([row(17.45, 106.6, '06:12', 12.5), row(11.0439, 122.07846, '16:56', 1.78, 'low')]));
  assert.deepEqual(p[0], { lat: 17.45, lon: 106.6, at: Date.parse('2026-12-31T06:12:00Z'), mw: 12.5, sure: 1 }); assert.equal(p[1].sure, 0); assert.equal(p[1].lat, 11.0439);
  assert.deepEqual(readTile(new Uint8Array()), []);
});
test('chỉ giữ chỗ trong Việt Nam', () => {
  const at = (lat, lon) => ({ lat, lon, at: NOW, mw: 1, sure: 1 });
  const keep = inVietnam(raw, [at(17.45, 106.55), at(13.98, 108), at(17.5, 104.8), at(18.2, 109.5), at(11.55, 104.9), at(22.8, 108.3), at(14, 112)]);
  assert.deepEqual(keep.map((p) => p.province), ['Quảng Trị', 'Gia Lai']);
});
test('gộp các điểm sát nhau, bỏ điểm không chắc', () => {
  const p = (lat, lon, h, mw, sure = 1) => ({ lat, lon, at: NOW - h * 3600e3, mw, sure, key: '44', province: 'Quảng Trị' });
  const g = group([p(17, 106.5, 2, 5), p(17.005, 106.504, 14, 30, 2), p(17.3, 106.5, 3, 8), p(17.3, 106.5, 3, 99, 0)]);
  assert.equal(g.length, 2); assert.deepEqual([g[0].mw, g[0].count, g[0].sure, (g[0].last - g[0].first) / 3600e3], [30, 2, 2, 12]); assert.equal(g[1].mw, 8);
  assert.deepEqual(byProvince(g).map((q) => [q.name, q.n, q.top.mw]), [['Quảng Trị', 2, 30]]);
});
test('lấy từ 0 giờ hôm qua; ngày mới chưa có ô thì vẫn chạy; mất mạng thì báo lỗi', async () => {
  const now = Date.parse('2027-01-01T07:16:00Z'); assert.equal(new Date(since(now)).toISOString(), '2026-12-30T17:00:00.000Z'); assert.equal(new Date(since(Date.parse('2026-12-31T17:00:00Z'))).toISOString(), '2026-12-30T17:00:00.000Z');
  const tile = makeTile([row(17.45, 106.6, '06:12', 12), row(17.4, 106.6, '18:38', 4)]); const old = makeTile([row(17.45, 106.6, '06:30', 9, 'nominal', '2026-12-30'), row(17.45, 106.6, '18:20', 3, 'nominal', '2026-12-30')]); const asked = new Set();
  const net = (bad) => async (u) => { asked.add(/default\/([\d-]+)/.exec(u)[1]); if (bad(u)) throw new TypeError('x'); return new Response(!u.includes('/8/31.') ? new Uint8Array() : u.includes('2026-12-31') ? tile : u.includes('2026-12-30') ? old : new Uint8Array()); };
  globalThis.fetch = net((u) => u.includes('2027-01-01')); const r = await recent(now); assert.deepEqual([...asked], ['2026-12-30', '2026-12-31', '2027-01-01']); assert.equal(r.points.length, 6); assert.equal(r.part, false); assert.equal(new Date(r.round).toISOString(), '2026-12-31T18:38:00.000Z');
  globalThis.fetch = net((u) => u.includes('/7/31.')); assert.equal((await recent(now)).part, true);
  globalThis.fetch = net(() => true); await assert.rejects(recent(now));
  assert.equal(isNew({ last: r.round - 50 * 60e3 }, r.round), true); assert.equal(isNew({ last: r.round - 12 * 3600e3 }, r.round), false);
});
test('chạm đúng chỗ gần nhất', () => {
  const spots = [{ x: 0, y: 0, mw: 4 }, { x: 10, y: 0, mw: 4 }, { x: 90, y: 0, mw: 4 }]; const at = (s) => [s.x, s.y];
  const hit = pickFire(spots, { at, z: 6 }, { x: 8, y: 1 }); assert.equal(hit.spot, spots[1]); assert.equal(hit.crowd, 1); assert.equal(pickFire(spots, { at, z: 6 }, { x: 50, y: 0 }), null);
});
test('lời cho người đọc, đủ hai tiếng', () => {
  assert.equal(coverOf(0, 100, 0), 'tree'); assert.equal(coverOf(240, 150, 255), 'crop'); assert.equal(coverOf(1, 2, 3), null); assert.equal(coverOf(0, 100, 0, 0), null);
  assert.match(coverText([['tree', 71], ['crop', 20], ['built', 9]]), /rừng, cao su.*\(71%\) và ruộng, nương \(20%\)/); assert.match(coverText(null), /Chưa đọc được/);
  assert.match(historyText({ hot: 4, of: 7 }), /nhà máy/); assert.match(historyText({ hot: 0, of: 7 }), /không thấy nóng ở đây/); assert.doesNotMatch(historyText({ hot: 2, of: 7 }), /nhà máy/); assert.equal(mwText(1.78), '1,8 megawatt');
  setLang('en'); assert.match(historyText({ hot: 6, of: 7 }), /factory/); assert.equal(mwText(1.78), '1.8 megawatts');
});
test('bảy ngày trước không tính chính lần thấy này', async () => {
  const asked = []; const hot = makeTile([row(17.45, 106.6, '06:12', 12, 'nominal', '2026-12-29')]);
  globalThis.fetch = async (u) => { asked.push(/default\/([\d-]+)/.exec(u)[1]); return new Response(u.includes('2026-12-29') ? hot : new Uint8Array()); };
  assert.deepEqual(await history({ lat: 17.45, lon: 106.6, first: Date.parse('2026-12-31T06:12:00Z') }), { hot: 1, of: 7 }); assert.ok(!asked.includes('2026-12-31') && asked.includes('2026-12-24'));
  globalThis.fetch = async () => { throw new TypeError('x'); }; assert.equal(await history({ lat: 17.45, lon: 106.6, first: NOW }), null);
});
test('thấy từ hôm qua sang hôm nay thì nói rõ ngày', () => {
  const now = Date.parse('2027-01-01T07:30:00Z'); const at = (x) => Date.parse(x);
  const two = { first: at('2026-12-30T18:15:00Z'), last: at('2026-12-31T18:38:00Z'), count: 2 };
  assert.equal(seenText(two, now), 'Từ 01:15 ngày 31/12/2026 tới 01:38 hôm nay, lần cuối 13 giờ trước.');
  assert.equal(seenText({ ...two, first: at('2026-12-31T18:10:00Z') }, now), 'Từ 01:10 tới 01:38, lần cuối 13 giờ trước.');
  assert.equal(seenText({ ...two, count: 1, first: two.last }, now), 'Lúc 01:38, 13 giờ trước.');
  setLang('en'); assert.equal(seenText(two, now), 'From 01:15, 31 Dec 2026 to 01:38 today, last seen 13 h ago.');
});
