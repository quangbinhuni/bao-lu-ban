import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { classOf, pointText, proneLayer, shareText } from '../ban-do/prone.js';
import { setLang } from '../ban-do/lang.js';
import { DEFAULT, readPlaces } from '../ban-do/places.js';
const read = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
afterEach(() => setLang('vi'));

test('màu trên ô ảnh đổi đúng về hạng', () => {
  assert.equal(classOf(0, 0, 0, 0), 0); assert.equal(classOf(0, 0, 0, 1), 0); assert.equal(classOf(120, 200, 218, 255), 1); assert.equal(classOf(196, 211, 245, 255), 2);
  for (let b = 0; b < 3; b++) assert.equal(classOf(128, 166, 238 + b, 255), 3 + b);
  [[63, 111, 214], [44, 84, 190], [24, 54, 150]].forEach((c, a) => { for (let b = 0; b < 3; b++) assert.equal(classOf(c[0], c[1], c[2] + b, 255), 6 + a * 3 + b); });
  assert.equal(classOf(9, 9, 9, 255), -1);
});
test('lời ở mỗi hạng, đủ hai tiếng', () => {
  for (const l of ['vi', 'en']) { setLang(l); const all = [-1, ...Array(15).keys()].map(pointText); assert.ok(all.every((x) => x.length > 20)); }
  setLang('vi'); assert.match(pointText(6), /mười năm một lần.*dưới 0,5 m/); assert.match(pointText(8), /hiếm gặp có thể sâu trên 1,5 m/); assert.doesNotMatch(pointText(14), /hiếm gặp/); assert.match(pointText(0), /Vẫn có thể ngập/);
  setLang('en'); assert.match(pointText(0), /can still flood/); assert.match(pointText(5), /rare flood.*over 1\.5 m/);
});
test('phần trăm đất của xã', () => {
  assert.match(shareText('xã A', [12, 30, 62]), /62% đất của xã A.*12%/); assert.match(shareText('xã A', [0, 0, 0]), /Gần như không/); assert.match(shareText('xã A', null), /Chưa có/);
  setLang('en'); assert.match(shareText('A Commune', [0, 4, 20]), /^About 20% of the land in A Commune is flood-prone\.$/);
});
test('chỉ gọi ô ảnh có thật; số liệu phủ các xã đất liền', () => {
  const d = read('maps/ngap/xa.json'); const files = readdirSync(new URL('../maps/ngap/', import.meta.url));
  assert.deepEqual(files.filter((f) => f.endsWith('.png')).map((f) => f.replace('.png', '')).sort(), [...d.tiles].sort());
  assert.equal(proneLayer(d, 6).url(0, 0), null); assert.ok(proneLayer(d, 5).url(...d.tiles.find((t) => t[0] === '6').split('_').slice(1).map(Number)));
  const land = readPlaces(read('maps/xa.json')).filter((p) => !p.far); const miss = land.filter((p) => !d.share[p.id]); assert.ok(miss.length < 5, miss.map((p) => p.name).join());
  for (const s of Object.values(d.share)) assert.ok(s.length === 3 && s[0] <= s[1] && s[1] <= s[2] && s[2] <= 100);
  assert.ok(d.share[DEFAULT.id][2] > 10);
});
