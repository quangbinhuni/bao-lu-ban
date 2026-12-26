import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hourlyRain, forecastRows, forecastScale } from '../ban-do/forecast.js';
import { setLang } from '../ban-do/lang.js';
import { DEFAULT } from '../ban-do/places.js';
import { readFavorites, toggleFavorite } from '../ban-do/favorites.js';

const hour = 3600e3;
const now = Date.parse('2026-12-26T03:20:00Z');
const start = Math.floor(now / hour) * hour;
const rain = (values) => ({ hourly: { time: values.map((_, i) => (start + (i + 1) * hour) / 1000), precipitation: values } });
test('hourly rain uses per-hour maximum across points and preserves missing data', () => {
  const series = hourlyRain([rain([0, 2, null, 5]), rain([0, 4, 10])], now);
  assert.equal(series.length, 24);
  assert.deepEqual(series.slice(0, 4).map(x => x.value), [0, 4, null, null]);
  assert.equal(series[0].at, start + hour);
});
test('forecast rows exclude stale data and past hours, keep zero and missing', () => {
  const hourly = hourlyRain([rain([0, 3, null])], now);
  const rows = forecastRows('rain', { at: now, data: { hourly } }, now);
  assert.deepEqual(rows.slice(0, 3).map(x => x.value), [0, 3, null]);
  assert.equal(forecastRows('rain', { at: now - 4 * hour, data: { hourly } }, now).length, 0);
  assert.equal(forecastRows('rain', { at: now, data: { hourly } }, now + hour).at(0).value, 3);
});
test('river rows represent daily mean discharge, not water level', () => {
  const rows = forecastRows('river', { at: now, data: { days: ['2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28'], mean: [50, 0, null, 120] } }, now);
  assert.deepEqual(rows, [{label:'26/12', value:0}, {label:'27/12', value:null}, {label:'28/12', value:120}]);
  assert.deepEqual(forecastRows('river', { at: now, data: { none:true } }, now), []);
});
test('favorites are deduplicated, persisted as JSON, and removable', () => {
  assert.deepEqual(readFavorites([{}, DEFAULT, DEFAULT]), [DEFAULT]);
  const saved = toggleFavorite([], DEFAULT);
  assert.deepEqual(readFavorites(JSON.parse(JSON.stringify(saved))), [DEFAULT]);
  assert.deepEqual(toggleFavorite(saved, DEFAULT), []);
  const full = Array.from({ length:20 }, (_, i) => ({...DEFAULT, id:String(i)}));
  assert.equal(toggleFavorite(full, DEFAULT).length, 20);
});

test('rain chart ticks are Vietnam time, not dates, in both Vietnamese and English', () => {
  const midnight = Date.parse('2026-12-26T17:00:00Z');
  const at = midnight - 30 * 60e3;
  const src = { at, data: { hourly: [
    {at: midnight, value: 0},
    {at: midnight + hour, value: 2},
  ] } };
  try {
    for (const lang of ['vi', 'en']) {
      setLang(lang);
      const rows = forecastRows('rain', src, at);
      assert.deepEqual(rows.map(r => r.tick), ['00:00', '01:00']);
      assert.ok(rows.every(r => r.label.includes(r.tick)));
      assert.ok(rows.every(r => r.label.includes('27') && r.label.includes('12')));
    }
  } finally {
    setLang('vi');
  }
});
test('rain chart full scale is at least 10 mm and expands for higher peaks', () => {
  assert.deepEqual(forecastScale('rain', null, [{value: 0}, {value: null}, {value: 2}]), {minimum: 10, peak: 2, max: 10});
  assert.deepEqual(forecastScale('rain', null, [{value: 18}]), {minimum: 10, peak: 18, max: 18});
});
test('river chart full scale is at least q2 and expands for higher peaks', () => {
  const src = {data: {q2: 450}};
  assert.deepEqual(forecastScale('river', src, [{value: 30}, {value: 0}, {value: null}]), {minimum: 450, peak: 30, max: 450});
  assert.deepEqual(forecastScale('river', src, [{value: 800}]), {minimum: 450, peak: 800, max: 800});
  assert.deepEqual(forecastScale('river', {data: {q2: null}}, [{value: 0}]), {minimum: 1, peak: 0, max: 1});
});
