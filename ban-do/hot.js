// Gom điểm nóng trên cả nước. Dùng lại đúng các ngưỡng của risk.js nên mức ở đây khớp với mức ở trang của từng xã.
import { fold, km, sameCommune } from './places.js';
import { POINTS } from './points.js';
import { join, t } from './lang.js';
import { blankList, quakeRisk, rainRisk, riverRisk, seaRisk, slideRisk, stormRisk, usable, windRisk } from './risk.js';

/** Nơi đọc mưa, gió, sông cho cả nước: vài xã mỗi tỉnh, sáu xã Quảng Trị và mười ba đặc khu. */
const EXTRA = ['18880', '19333', '19009', '19249', '19360', '19588'];
export const samples = (list) => { const want = new Set([...Object.keys(POINTS), ...EXTRA]); return list.filter((p) => p.type === 2 || want.has(p.id)); };

/** Xã có tên trong bản tin lũ quét, sạt lở. */
export function warned(list, rows) {
  const index = new Map(); for (const p of list) { const k = `${fold(p.province)}|${fold(p.name)}`; index.set(k, [...(index.get(k) ?? []), p]); }
  const found = new Set(); let lost = 0;
  for (const r of rows) {
    const p = (index.get(`${fold(r.province)}|${fold(r.commune)}`) ?? []).find((x) => sameCommune(x, r.commune, r.province));
    if (p) found.add(p); else lost++;
  }
  return { places: [...found], lost };
}

/**
 * Trả { spots, gaps, blank }; blank: danh sách chính thức không nêu xã nào. Mỗi điểm: nơi, mức cao nhất và từng lý do kèm nguồn.
 * official: true là mức do cơ quan khí tượng đưa ra; còn lại là ước tính của ứng dụng.
 */
export function hotspots(list, { official, weather, rivers, seas, storms, quakes }, now) {
  const by = new Map(); const gaps = [];
  const add = (place, kind, risk, src, isOfficial = false) => {
    if (!(risk.level > 0)) return;
    const h = by.get(place) ?? { place, level: 0, why: [], official: false };
    h.level = Math.max(h.level, risk.level); h.official ||= isOfficial;
    h.why.push({ kind, level: risk.level, text: risk.text, at: src.at, official: isOfficial }); by.set(place, h);
  };
  const use = (src, kind, name, run) => { if (usable(src, kind, now)) run(src); else gaps.push(name); };
  use(official, 'official', t('lũ quét, sạt lở', 'flash floods and landslides'), (s) => { for (const p of warned(list, s.data.rows).places) add(p, 'slide', slideRisk(p, s, now), s, true); });
  use(weather, 'weather', t('mưa, gió', 'rain and wind'), (s) => { for (const d of s.data) { const one = { at: s.at, data: d }; add(d.place, 'rain', rainRisk(one, now), s); add(d.place, 'wind', windRisk(one, now), s); } });
  use(rivers, 'river', t('nước sông', 'rivers'), (s) => { for (const d of s.data) add(d.place, 'river', riverRisk(d.place, { at: s.at, data: d }, now), s); });
  use(seas, 'sea', t('sóng biển ở đảo', 'waves at the islands'), (s) => { for (const d of s.data) add(d.place, 'sea', seaRisk({ at: s.at, data: d }, now), s); });
  // Bão xét ở mọi điểm mẫu và xã gần tâm nhất; động đất xét ở xã gần tâm nhất.
  const points = samples(list);
  use(storms, 'storms', t('bão', 'storms'), (s) => { for (const p of new Set([...points, ...s.data.map((x) => closest(list, x))])) add(p, 'storm', stormRisk(p, s, now), s); });
  use(quakes, 'quakes', t('động đất', 'earthquakes'), (s) => { for (const x of s.data) { const p = closest(list, x); add(p, 'quake', quakeRisk(p, { at: s.at, data: [x] }, now), s); } });
  for (const h of by.values()) h.why.sort((a, b) => b.level - a.level || b.official - a.official);
  return { spots: [...by.values()].sort((a, b) => b.level - a.level || b.official - a.official || a.place.name.localeCompare(b.place.name, 'vi')), gaps, blank: blankList(official, now) };
}
function closest(list, point) { let best = null; for (const p of list) { const d = km(p, point); if (!best || d < best.d) best = { p, d }; } return best.p; }

/** Vùng trên bản đồ: tỉnh, riêng mỗi đặc khu là một vùng để đảo và đất liền không kéo mức của nhau. */
const WIDE = new Set(['Vân Đồn', 'Cát Hải', 'Kiên Hải']); // đặc khu gồm nhiều đảo
export const islandName = (p) => (p.far ? t(`Quần đảo ${p.name}`, `${p.name} Archipelago`) : WIDE.has(p.name) ? t(`Đặc khu ${p.name}`, `${p.name} Special Zone`) : t(`Đảo ${p.name}`, `${p.name} Island`));
export const regionOf = (p) => (p.type === 2 ? p.id : p.pcode);

/** Gộp điểm nóng theo vùng. Vùng không có điểm nóng: level 0, hoặc null khi còn thiếu nguồn. */
export function regions(list, { spots, gaps }) {
  const all = new Map();
  for (const p of list) { const k = regionOf(p); if (!all.has(k)) all.set(k, { key: k, island: p.type === 2 ? p : null, name: p.type === 2 ? islandName(p) : p.province, level: gaps.length ? null : 0, official: false, lead: null, why: [] }); }
  for (const h of spots) {
    const r = all.get(regionOf(h.place)); if (!r.lead) r.lead = h.place; // danh sách đã xếp nặng trước
    r.level = Math.max(r.level ?? 0, h.level); r.official ||= h.official;
    for (const w of h.why) {
      let g = r.why.find((x) => x.kind === w.kind && x.level === w.level && x.official === w.official);
      if (!g) r.why.push(g = { ...w, places: [] }); g.places.push(h.place);
    }
  }
  for (const r of all.values()) r.why.sort((a, b) => b.level - a.level || b.official - a.official);
  return all;
}
const names = (l) => { const n = l.map((r) => r.name); return n.length > 3 ? t(`${n.slice(0, 3).join(', ')} và ${n.length - 3} nơi khác`, `${n.slice(0, 3).join(', ')} and ${n.length - 3} more`) : join(n); };
export const ranked = (map) => [...map.values()].filter((r) => r.level > 0).sort((a, b) => b.level - a.level || b.official - a.official || b.why.length - a.why.length || a.name.localeCompare(b.name, 'vi'));
/** Mỗi loại thiên tai một câu, lấy mức nặng nhất. */
export const causes = (r) => r.why.filter((w, i) => r.why.findIndex((x) => x.kind === w.kind) === i);
/** Một câu tả cả nước lúc này, bằng lời thường. */
export function summary(map, gaps) {
  const hot = ranked(map); const at = (n) => hot.filter((r) => r.level === n);
  const n3 = at(3).length; const n2 = at(2).length; const n1 = at(1).length; const places = (n) => `${n} more place${n > 1 ? 's' : ''}`;
  const say = n3 ? t(`Rất nguy hiểm ở ${names(at(3))}.`, `Very dangerous in ${names(at(3))}.`) : n2 ? t(`Có nơi nguy hiểm ở ${names(at(2))}.`, `Dangerous in parts of ${names(at(2))}.`) : n1 ? t(`Cần chú ý ở ${names(at(1))}.`, `Caution in ${names(at(1))}.`)
    : gaps.length ? t('Chưa đủ số liệu để nói cả nước có an toàn hay không.', 'Not enough data to say whether the country is safe.') : t('Chưa thấy nguy hiểm trên cả nước.', 'No danger seen across Vietnam.');
  const more = n3 && n2 ? (n2 < 3 ? t(` Nguy hiểm ở ${names(at(2))}.`, ` Dangerous in parts of ${names(at(2))}.`) : t(` Thêm ${n2} nơi nguy hiểm.`, ` ${places(n2)} ${n2 > 1 ? 'are' : 'is'} dangerous.`)) : n3 + n2 && n1 ? t(` Thêm ${n1} nơi cần chú ý.`, ` Caution in ${places(n1)}.`) : '';
  return say + more;
}
