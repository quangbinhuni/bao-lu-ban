import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseBulletin, factsFor } from '../src/parse.js';

const read = (p) => readFile(new URL(p, import.meta.url), 'utf8');
const { bulletins } = JSON.parse(await read('./real-excerpts.json'));

for (const b of bulletins) {
  test(`reads ${b.number}`, () => {
    const got = parseBulletin([
      b.number, b.date, b.title, `2. Dự báo: ${b.rain}`,
      `3. Cảnh báo nguy cơ: Trong 06 giờ tới, nguy cơ xảy ra lũ quét trên các sông, suối nhỏ, sạt lở đất trên sườn dốc, ${b.risk}`,
      `4. Cảnh báo cấp độ rủi ro thiên tai do lũ quét, sạt lở đất, sụt lún đất do mưa lũ hoặc dòng chảy: ${b.level}`,
      b.closing, ...(b.appendix ? ['Phụ lục 1', b.appendix] : []),
    ].join('\n'));
    assert.deepEqual(got.problems, []);
    assert.deepEqual(got.provinces, b.expect.provinces);
    assert.equal(new Date(got.until).toISOString(), b.expect.until);
    for (const [p, level] of Object.entries(b.expect.levels)) assert.equal(got.levels.by[p] ?? got.levels.all, level, p);
    for (const [p, mm] of Object.entries(b.expect.rain)) {
      const r = got.rain.find((x) => x.provinces.includes(p)) ?? got.rain[0];
      assert.deepEqual([r.from, r.to, r.local], mm, p);
    }
    for (const [p, n] of Object.entries(b.expect.communes)) assert.equal(got.communes[p].length, n, p);
  });
}

test('a province with its own level does not get the general level', async () => {
  const b = parseBulletin(await read('../samples/nhieu-tinh.txt'));
  assert.equal(factsFor(b, 'Hà Tĩnh', 'Vũ Quang').level, 1);
  assert.equal(factsFor(b, 'Quảng Trị', 'Tân Lập').level, 2);
  assert.equal(factsFor(b, 'Huế', 'A Lưới 1').level, 3);
});

test('a warning that runs past midnight ends on the next day', async () => {
  const b = parseBulletin(await read('../samples/nhieu-tinh.txt'));
  assert.equal(new Date(b.until).toISOString(), '2026-10-31T20:40:00.000Z');
});

test('refuses a bulletin whose times or levels are unclear', async () => {
  const b = parseBulletin(await read('../samples/bi-loi.txt'));
  assert.equal(b.ok, false);
  assert.deepEqual(b.problems.map((p) => p.code).sort(), ['level-unclear', 'time-mismatch']);
  assert.equal(factsFor(b, 'Quảng Trị', 'Tà Rụt'), null);
});

test('refuses text that is not a bulletin', () => {
  assert.equal(parseBulletin('Hôm nay trời đẹp.').ok, false);
  assert.equal(parseBulletin('').ok, false);
});

test('gives nothing for a commune that the bulletin does not name', async () => {
  const b = parseBulletin(await read('../samples/mot-tinh.txt'));
  assert.equal(factsFor(b, 'Quảng Trị', 'Ba Lòng'), null);
});
