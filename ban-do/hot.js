// Gom điểm nóng trên cả nước. Dùng lại đúng các ngưỡng của risk.js nên mức ở đây khớp với mức ở trang của từng xã.
import { fold, km, sameCommune } from './places.js';
import { POINTS } from './points.js';
import { quakeRisk, rainRisk, riverRisk, seaRisk, slideRisk, stormRisk, usable, windRisk } from './risk.js';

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
 * Trả { spots, gaps }. Mỗi điểm: nơi, mức cao nhất và từng lý do kèm nguồn.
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
  use(official, 'official', 'lũ quét, sạt lở', (s) => { for (const p of warned(list, s.data.rows).places) add(p, 'slide', slideRisk(p, s, now), s, true); });
  use(weather, 'weather', 'mưa, gió', (s) => { for (const d of s.data) { const one = { at: s.at, data: d }; add(d.place, 'rain', rainRisk(one, now), s); add(d.place, 'wind', windRisk(one, now), s); } });
  use(rivers, 'river', 'nước sông', (s) => { for (const d of s.data) add(d.place, 'river', riverRisk(d.place, { at: s.at, data: d }, now), s); });
  use(seas, 'sea', 'sóng biển ở đảo', (s) => { for (const d of s.data) add(d.place, 'sea', seaRisk({ at: s.at, data: d }, now), s); });
  // Bão xét ở mọi điểm mẫu và xã gần tâm nhất; động đất xét ở xã gần tâm nhất.
  const points = samples(list);
  use(storms, 'storms', 'bão', (s) => { for (const p of new Set([...points, ...s.data.map((x) => closest(list, x))])) add(p, 'storm', stormRisk(p, s, now), s); });
  use(quakes, 'quakes', 'động đất', (s) => { for (const x of s.data) { const p = closest(list, x); add(p, 'quake', quakeRisk(p, { at: s.at, data: [x] }, now), s); } });
  for (const h of by.values()) h.why.sort((a, b) => b.level - a.level || b.official - a.official);
  return { spots: [...by.values()].sort((a, b) => b.level - a.level || b.official - a.official || a.place.name.localeCompare(b.place.name, 'vi')), gaps };
}
function closest(list, point) { let best = null; for (const p of list) { const d = km(p, point); if (!best || d < best.d) best = { p, d }; } return best.p; }

/** Vùng trên bản đồ: tỉnh, riêng mỗi đặc khu là một vùng để đảo và đất liền không kéo mức của nhau. */
const WIDE = new Set(['Vân Đồn', 'Cát Hải', 'Kiên Hải']); // đặc khu gồm nhiều đảo
const islandName = (p) => `${p.far ? 'Quần đảo' : WIDE.has(p.name) ? 'Đặc khu' : 'Đảo'} ${p.name}`;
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
const names = (l) => { const n = l.map((r) => r.name); return n.length > 3 ? `${n.slice(0, 3).join(', ')} và ${n.length - 3} nơi khác` : n.length > 1 ? `${n.slice(0, -1).join(', ')} và ${n.at(-1)}` : n[0]; };
export const ranked = (map) => [...map.values()].filter((r) => r.level > 0).sort((a, b) => b.level - a.level || b.official - a.official || b.why.length - a.why.length || a.name.localeCompare(b.name, 'vi'));
/** Mỗi loại thiên tai một câu, lấy mức nặng nhất. */
export const causes = (r) => r.why.filter((w, i) => r.why.findIndex((x) => x.kind === w.kind) === i);
/** Một câu tả cả nước lúc này, bằng lời thường. */
export function summary(map, gaps) {
  const hot = ranked(map); const at = (n) => hot.filter((r) => r.level === n);
  const say = at(3).length ? `Rất nguy hiểm ở ${names(at(3))}.` : at(2).length ? `Có nơi nguy hiểm ở ${names(at(2))}.` : at(1).length ? `Cần chú ý ở ${names(at(1))}.` : gaps.length ? 'Chưa đủ số liệu để nói cả nước có an toàn hay không.' : 'Chưa thấy nguy hiểm trên cả nước.';
  const more = at(3).length && at(2).length ? (at(2).length < 3 ? ` Nguy hiểm ở ${names(at(2))}.` : ` Thêm ${at(2).length} nơi nguy hiểm.`) : at(3).length + at(2).length && at(1).length ? ` Thêm ${at(1).length} nơi cần chú ý.` : '';
  return say + more;
}
