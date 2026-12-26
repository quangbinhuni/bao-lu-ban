import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hourlyRain, forecastRows } from '../ban-do/forecast.js';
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
