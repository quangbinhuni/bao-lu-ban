import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { PAGES, pickLang, swFile } from '../tools/pages.mjs';
import { TEXT } from '../ban-tin/text.js';
import { setLang } from '../ban-do/lang.js';
import { advice, assess, levelName } from '../ban-do/risk.js';
import { hotspots, regions, summary } from '../ban-do/hot.js';
import { readPlaces, search } from '../ban-do/places.js';
import { fromSnapshot } from '../ban-do/sources.js';
import { NEEDS, needName, smsMeaning, smsText } from '../ban-do/sos.js';
import { ago, when } from '../ban-do/time.js';
import { parseBulletin, factsFor } from '../src/parse.js';
import { meaning, templateMessage } from '../src/message.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const places = readPlaces(JSON.parse(read('maps/xa.json'))); const shot = JSON.parse(read('snapshot.json'));
// Chữ chỉ có trong tiếng Việt; tên riêng thì được phép.
const VI = /[ăâđêôơưạảãàáậầấẩẫắằặẳẵọỏõòóộồốổỗớờợởỡẹẻẽèéệềếểễụủũùúựừứửữịỉĩìíỵỷỹỳý]/i;
const NAMES = /Cảnh Báo Thiên Tai Bão Lũ|Tiếng Việt|Đồng Hới|Quảng Trị|Hoàng Anh Vũ/g;
afterEach(() => setLang('vi'));

test('chọn tiếng: máy ở Việt Nam ra tiếng Việt, nơi khác ra tiếng Anh', () => {
  for (const z of ['Asia/Ho_Chi_Minh', 'Asia/Saigon']) assert.equal(pickLang(null, z, ['en-US']), 'vi');
  for (const z of ['America/New_York', 'Europe/London', 'Asia/Tokyo', 'UTC']) assert.equal(pickLang(null, z, ['en-US']), 'en');
  assert.equal(pickLang(null, 'Asia/Bangkok', ['th-TH', 'en']), 'en');
  assert.equal(pickLang(null, 'Asia/Bangkok', ['en-US', 'vi']), 'vi'); // máy Windows ở Việt Nam đặt vùng khác
  assert.equal(pickLang(null, 'Europe/Paris', ['vi-VN']), 'en');
  for (const z of [undefined, null, '']) assert.equal(pickLang(null, z, ['en-US']), 'vi');
});
test('chọn tiếng: nút đổi tiếng luôn thắng múi giờ', () => {
  assert.equal(pickLang('en', 'Asia/Saigon', ['vi']), 'en');
  assert.equal(pickLang('vi', 'America/New_York', ['en']), 'vi');
  assert.equal(pickLang('xx', 'Asia/Saigon', ['vi']), 'vi');
});
test('năm trang trong kho đúng là do mẫu viết ra, sw.js mang đúng mã', () => {
  for (const [path, make] of Object.entries(PAGES)) assert.equal(read(path), make(), `${path}: chạy lại node tools/pages.mjs`);
  assert.equal(read('sw.js'), swFile());
  for (const m of read('sw.js').match(/FILES = \[(.*?)\];/s)[1].matchAll(/'([^']+)'/g)) assert.ok(existsSync(new URL(`../${m[1]}`, import.meta.url)), m[1]);
});
test('hai tiếng có cùng khung: cùng mã phần tử, đủ liên kết ngôn ngữ', () => {
  const ids = (s) => [...s.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]).filter((i) => i !== 'sms-en' && i !== 'meaning').join();
  assert.equal(ids(PAGES['vi/index.html']()), ids(PAGES['en/index.html']()));
  assert.equal(ids(PAGES['ban-tin/index.html']()), ids(PAGES['bulletin/index.html']()));
  for (const make of Object.values(PAGES)) for (const h of ['vi', 'en', 'x-default']) assert.match(make(), new RegExp(`hreflang="${h}" href="https://`));
  for (const [p, make] of Object.entries(PAGES)) assert.ok(make().includes(`<link rel="canonical" href="https://quangbinhuni.github.io/bao-lu-ban/${p.replace('index.html', '')}">`));
});
test('trang tiếng Anh không còn sót chữ Việt ngoài tên riêng', () => {
  for (const p of ['en/index.html', 'bulletin/index.html']) {
    const text = PAGES[p]().replace(/<!--.*?-->|<style>.*?<\/style>|<script.*?<\/script>/gs, '').replace(NAMES, '');
    assert.equal(VI.exec(text)?.[0], undefined, text.slice(Math.max(0, text.search(VI) - 60), text.search(VI) + 60));
  }
  const keys = (o) => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v).map((x) => `${k}.${x}`) : [k]));
  assert.deepEqual(keys(TEXT.vi).sort(), keys(TEXT.en).filter((k) => k !== 'meaning').sort());
});
test('mọi câu trong mã đều có đủ hai tiếng', () => {
  for (const f of ['app.js', ...['country', 'hot', 'places', 'risk', 'sos', 'time', 'vnmap', 'water', 'map', 'khung'].map((n) => `ban-do/${n}.js`)]) read(f).split('\n').forEach((l, i) => {
    const code = l.replace(/\/\*.*?\*\//g, '').replace(/(^|\s)\/\/.*$/, ''); if (/^\s*\*/.test(l) || !VI.test(code)) return;
    assert.ok(/\b(t|say|T)\(|^\s*\['|^\s*isle|\.name|name:|NEEDS|TYPES|WIDE|WORDS|normalize|const name = \['', 'trung/.test(code), `${f}:${i + 1} ${code.slice(0, 120)}`);
  });
});
test('mức nguy hiểm không đổi theo tiếng, chỉ đổi chữ', () => {
  const at = Date.parse(shot.at);
  for (const p of places.filter((_, i) => i % 40 === 0)) {
    const run = () => assess(p, fromSnapshot(shot, p), at); setLang('vi'); const a = run(); setLang('en'); const b = run();
    assert.equal(a.overall.level, b.overall.level); assert.deepEqual(a.overall.cause, b.overall.cause);
    for (const k in a.risks) { assert.equal(a.risks[k].level, b.risks[k].level); assert.ok(b.risks[k].text); assert.notEqual(a.risks[k].text, b.risks[k].text); }
  }
});
test('bốn mức và lời khuyên tiếng Anh cố định', () => {
  setLang('en');
  assert.deepEqual([0, 1, 2, 3].map(levelName), ['No danger seen', 'Caution', 'Dangerous', 'Very dangerous']);
  for (const k of ['slide', 'river', 'sea', 'quake']) { assert.match(advice(k, 3), /call 112/); for (const l of [1, 2, 3]) assert.doesNotMatch(advice(k, l), VI); }
  assert.match(advice('river', 3), /higher ground now/);
});
test('câu tóm tắt cả nước đọc được bằng tiếng Anh', () => {
  setLang('en'); const at = Date.parse(shot.at); const s = fromSnapshot(shot, places[0]);
  const hot = hotspots(places, { official: s.official, storms: s.storms, quakes: s.quakes }, at);
  const text = summary(regions(places, hot), hot.gaps); assert.match(text, /^(Caution|Dangerous|Very dangerous|No danger|Not enough)/); assert.doesNotMatch(text, / và | nơi /);
});
test('tin cầu cứu ở bản tiếng Anh vẫn là tiếng Việt, kèm nghĩa tiếng Anh', () => {
  const s = { practice: false, point: { lat: 17.2, lon: 106.8, acc: 12 }, where: 'Hotel ABC', place: 'Lệ Thủy, Quảng Trị', people: 2, needs: NEEDS.slice(0, 2), phone: '+84912345678', at: Date.parse('2026-12-25T10:00:00Z') };
  const vi = smsText(s); setLang('en'); assert.equal(smsText(s), vi); assert.match(vi, /^CAN CUU\. Toa do 17\.20000,106\.80000/);
  assert.match(smsMeaning(s), /NEED RESCUE\. Coordinates 17\.20000,106\.80000.*2 people\. Water in the house; Need higher ground/);
  assert.equal(needName(NEEDS[3]), 'Someone is injured'); assert.match(smsMeaning({ ...s, practice: true }), /^DRILL, NOT REAL/);
});
test('giờ theo tiếng đang dùng, luôn là giờ Việt Nam', () => {
  const ms = Date.parse('2026-12-25T16:09:00Z'); assert.equal(when(ms, ms), '23:09'); assert.equal(when(ms, ms + 864e5), '23:09 ngày 25/12/2026');
  setLang('en'); assert.equal(when(ms, ms + 864e5), '23:09, 25 Dec 2026'); assert.equal(ago(ms, ms + 6e5), '10 min ago');
});
test('gõ tên xã không dấu vẫn tìm ra', () => { setLang('en'); assert.ok(search(places, 'le thuy').some((p) => p.name === 'Lệ Thủy')); });
test('bản tin: nghĩa tiếng Anh giữ đúng cấp, giờ, xã, mưa', () => {
  const b = parseBulletin(read('samples/mot-tinh.txt')); const f = factsFor(b, 'Quảng Trị', 'Tà Rụt'); const vi = templateMessage(f); const en = meaning(f);
  assert.match(vi, /cấp 1/); assert.match(en, /^\[TEST SAMPLE, NOT REAL\] Tà Rụt area, Quảng Trị: risk of flash floods, landslides, ground subsidence until 13:30 on 15 October\. Disaster risk level 1\. Rain 20-40 mm, over 80 mm in places\./);
});
