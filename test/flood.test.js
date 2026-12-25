import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { AREAS, REPLAY, N, decode, connect, depthAt, stage, areaFor, cellOf, compare } from '../ban-do/flood.js';

// Đọc PNG RGB 8 bit, đủ cho ba tệp của dự án.
function png(file) {
  const b = readFileSync(new URL(`../maps/${file}.png`, import.meta.url)); let p = 8; const parts = [];
  while (p < b.length) { const len = b.readUInt32BE(p); if (b.toString('latin1', p + 4, p + 8) === 'IDAT') parts.push(b.subarray(p + 8, p + 8 + len)); p += 12 + len; }
  const raw = inflateSync(Buffer.concat(parts)); const w = N * 3; const out = new Uint8Array(N * N * 4); let prev = new Uint8Array(w);
  for (let y = 0; y < N; y++) {
    const f = raw[y * (w + 1)]; const line = Uint8Array.from(raw.subarray(y * (w + 1) + 1, (y + 1) * (w + 1)));
    for (let i = 0; i < w; i++) {
      const a = i > 2 ? line[i - 3] : 0; const c = i > 2 ? prev[i - 3] : 0; const u = prev[i];
      const pa = Math.abs(u - c); const pb = Math.abs(a - c); const pc = Math.abs(a + u - 2 * c);
      line[i] += [0, a, u, (a + u) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? u : c][f];
    }
    for (let x = 0; x < N; x++) { out[(y * N + x) * 4] = line[x * 3]; out[(y * N + x) * 4 + 1] = line[x * 3 + 1]; out[(y * N + x) * 4 + 2] = line[x * 3 + 2]; }
    prev = line;
  }
  return out;
}
const day = REPLAY['le-thuy'].length && (Date.parse(REPLAY.satellite) - Date.parse(REPLAY.start)) / 864e5;

for (const [id, least] of [['le-thuy', 0.95], ['dong-ha', 0.85], ['dong-hoi', 0.88]]) test(`${id}: vùng ngập ngày 18/10/2020 trùm phần lớn vùng nước vệ tinh thấy`, () => {
  const g = decode(png(AREAS[id].file)); const c = compare(g, stage(AREAS[id], REPLAY[id][day]));
  assert.ok(c.covered > least, `trùm ${c.covered.toFixed(2)}, vệ tinh xác nhận ${c.confirmed.toFixed(2)}`);
  console.log(id, 'trùm', c.covered.toFixed(2), 'vệ tinh xác nhận', c.confirmed.toFixed(2));
});
test('nước dâng thì vùng ngập chỉ rộng ra', () => {
  const g = decode(png('lethuy')); let last = 0;
  for (let h = 0; h <= 7; h += 0.5) { let n = 0; for (let i = 0; i < N * N; i++) n += depthAt(g, i, h) > 0; assert.ok(n >= last); last = n; }
  let dry = 0; for (let i = 0; i < N * N; i++) dry += depthAt(g, i, 0) > 0; assert.equal(dry, 0);
});
test('đất thấp có bờ cao che thì không ngập', () => {
  const low = new Float32Array(25).fill(1); const river = new Uint8Array(25); river[0] = 1; low[0] = 0;
  for (const i of [1, 5, 6, 2, 7, 10, 11, 12]) low[i] = 5; // bờ
  const need = connect(low, river);
  assert.equal(need[24], 5); assert.ok(need[24] > 3);
});
test('mặt nước', () => {
  const a = AREAS['le-thuy'];
  assert.equal(stage(a, a.q0), 0); assert.equal(stage(a, 5), 0); assert.equal(stage(a, a.qRef), a.hRef);
  assert.ok(stage(a, 636) > a.hRef && stage(a, 636) < 5.5);
});
test('vị trí', () => {
  assert.equal(areaFor({ lat: 17.224, lon: 106.789 }), 'le-thuy'); assert.equal(areaFor({ lat: 16.42, lon: 107 }), null);
  assert.equal(cellOf(AREAS['le-thuy'], { lat: 18, lon: 106.7 }), -1);
});
