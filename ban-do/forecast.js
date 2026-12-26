// Dữ liệu trình bày biểu đồ: không thay đổi cách tính mức nguy hiểm.
import { locale, t } from './lang.js';
import { usable, vnDate } from './risk.js';

const HOUR = 3600e3;
const valid = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0;

// Mỗi giờ là lượng mưa trong giờ kết thúc tại mốc đó.
// Nơi có nhiều điểm dự báo: lấy mức cao nhất mỗi giờ, không cộng các điểm.
export function hourlyRain(responses, now) {
  if (!responses.length) return [];
  const points = new Map();
  for (const r of responses) {
    const seen = new Map();
    const { time = [], precipitation = [] } = r.hourly ?? {};
    time.forEach((s, i) => {
      const at = s * 1000;
      if (Number.isFinite(at) && at > now && at <= now + 24 * HOUR && at % HOUR === 0)
        seen.set(at, valid(precipitation[i]) ? precipitation[i] : null);
    });
    for (const [at, mm] of seen) {
      if (!points.has(at)) points.set(at, []);
      points.get(at).push(mm);
    }
  }
  return Array.from({ length: 24 }, (_, i) => {
    const at = (Math.floor(now / HOUR) + i + 1) * HOUR;
    const values = points.get(at);
    return { at, value: values?.length === responses.length && values.every(valid) ? Math.max(...values) : null };
  });
}

export function forecastRows(kind, src, now) {
  if (!usable(src, kind === 'rain' ? 'weather' : 'river', now)) return [];
  if (kind === 'rain') {
    return (src.data.hourly ?? []).filter((x) => x.at > now && x.at <= now + 24 * HOUR)
      .map(({ at, value }) => {
        const date = new Date(at);
        const time = { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };
        return {
          label: date.toLocaleString(locale(), { ...time, day: '2-digit', month: '2-digit' }),
          tick: date.toLocaleTimeString(locale(), time),
          value: valid(value) ? value : null,
        };
      });
  }
  if (src.data.none) return [];
  const { days = [], mean = [] } = src.data;
  return days.map((day, i) => ({ day, value: valid(mean[i]) ? mean[i] : null }))
    .filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.day) && x.day >= vnDate(now)).slice(0, 7)
    .map(({ day, value }) => ({ label: day.slice(8) + '/' + day.slice(5, 7), value }));
}

// Giữ cùng mốc thấp nhất giữa các lần xem, để dự báo thấp không trông như lũ lớn.
// Nếu vượt mốc đó, vẫn mở rộng thang để không cắt đỉnh dự báo.
export function forecastScale(kind, src, rows) {
  const q2 = src?.data?.q2;
  const minimum = kind === 'rain' ? 10 : valid(q2) && q2 > 0 ? q2 : 1;
  const peak = Math.max(0, ...rows.filter(r => valid(r.value)).map(r => r.value));
  return { minimum, peak, max: Math.max(minimum, peak) };
}

export function forecastChart(el, kind, src, now) {
  const rows = forecastRows(kind, src, now);
  const title = kind === 'rain' ? t('Mưa theo giờ (mm)', 'Hourly rain (mm)') : t('Lưu lượng sông trung bình ngày (m³/s)', 'Daily mean river flow (m³/s)');
  const unit = kind === 'rain' ? 'mm' : 'm³/s';
  const box = el('div', { className: 'forecast-chart' }, el('h3', { textContent: title }));
  const note = kind === 'rain'
    ? t('Dự báo Open-Meteo, giờ Việt Nam; không phải số đo. Nếu có nhiều điểm, lấy mức cao nhất từng giờ.', 'Open-Meteo forecast, Vietnam time; not measured. For multiple points, the maximum per hour is shown.')
    : t('Mô hình GloFAS qua Open-Meteo, không phải mực nước hay số đo tại trạm.', 'GloFAS model via Open-Meteo; not water levels or gauge measurements.');
  box.append(el('p', { className: 'small', textContent: note }));
  if (!rows.some((r) => r.value !== null)) {
    box.append(el('p', { className: 'small', textContent: t('Chưa có số liệu dự báo còn hạn để vẽ biểu đồ.', 'No fresh forecast data to display.') }));
    return box;
  }
  const { minimum, peak, max } = forecastScale(kind, src, rows);
  const fmt = (v) => v.toLocaleString(locale(), { maximumFractionDigits: 1 });
  const chart = el('div', { className: 'forecast-bars', ariaHidden: 'true' });
  chart.style.setProperty('--columns', rows.length);
  rows.forEach((row, i) => {
    const bar = el('span', { className: row.value === null ? 'forecast-missing' : 'forecast-bar' });
    if (row.value !== null) bar.style.setProperty('--amount', (row.value / max * 100) + '%');
    const cell = el('div', { className: 'forecast-cell', title: row.label + ': ' + (row.value === null ? t('Thiếu dữ liệu', 'Missing data') : fmt(row.value) + ' ' + unit) }, bar);
    const selected = rows.length <= 7 || i === 0 || i === rows.length - 1 || i % 6 === 0;
    cell.append(el('span', { className: 'forecast-tick', textContent: selected ? (kind === 'rain' ? row.tick : row.label) : '' }));
    chart.append(cell);
  });
  box.append(el('p', { className: 'small', textContent: t('Đỉnh dự báo: ', 'Forecast peak: ') + fmt(peak) + ' ' + unit }), chart);
  const reference = kind === 'rain'
    ? t('mốc tối thiểu 10 mm', 'minimum scale 10 mm')
    : valid(src?.data?.q2) && src.data.q2 > 0
      ? t(`mốc tối thiểu q2 = ${fmt(minimum)} m³/s (lũ thường gặp)`, `minimum scale q2 = ${fmt(minimum)} m³/s (typical flood)`)
      : t('không có mốc q2', 'q2 unavailable');
  box.append(el('p', { className: 'small', textContent: t('Toàn thang: ', 'Full scale: ') + fmt(max) + ' ' + unit + ' (' + reference + ').' }));
  const values = el('details', { className: 'forecast-values' }, el('summary', { textContent: t('Xem số liệu', 'View values') }));
  const table = el('table', {}, el('thead', {}, el('tr', {}, el('th', { scope: 'col', textContent: t('Thời điểm', 'Time') }), el('th', { scope: 'col', textContent: unit }))),
    el('tbody', {}, ...rows.map((r) => el('tr', {}, el('th', { scope: 'row', textContent: r.label }), el('td', { textContent: r.value === null ? t('Thiếu dữ liệu', 'Missing data') : fmt(r.value) })))));
  values.append(table); box.append(values);
  return box;
}
