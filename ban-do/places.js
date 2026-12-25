// Tỉnh, xã, phường, đặc khu cả nước. Danh sách nằm ở maps/xa.json: 34 tỉnh, thành và 3.321 đơn vị cấp xã theo
// Quyết định 19/2025/QĐ-TTg và các nghị quyết có hiệu lực tới 20/9/2026 (Đồng Nai, Quảng Ninh, Bắc Ninh).
import { t } from './lang.js';
const TYPES = ['Phường', 'Xã', 'Đặc khu']; const TYPES_EN = ['Ward', 'Commune', 'Special Zone'];

/** Nơi hiện ra khi mới vào trang. Có sẵn trong mã để không phải chờ tải danh sách. */
export const DEFAULT = { id: '18880', type: 0, name: 'Đồng Hới', province: 'Quảng Trị', pcode: '44', lat: 17.453, lon: 106.631, coast: true, far: false, river: 'donghoi' };

// Hai quần đảo trải rộng hàng trăm km: đọc thời tiết ở vài đảo rồi lấy chỗ xấu nhất.
const SPOTS = {
  20333: [[16.534, 111.608], [16.834, 112.338], [15.785, 111.2]], // Hoàng Sa, Phú Lâm, Tri Tôn
  22736: [[8.645, 111.92], [11.43, 114.33], [10.18, 114.365], [9.886, 114.33], [7.89, 112.92]], // Trường Sa, Song Tử Tây, Nam Yết, Sinh Tồn, An Bang
};
export const spots = (p) => (SPOTS[p.id] ?? [[p.lat, p.lon]]).map(([lat, lon]) => ({ lat, lon }));

// Xã đã chọn sẵn điểm sông và biết tên sông; nơi khác thì sources.js tự tìm sông lớn gần nhất.
const RIVER_OF = Object.fromEntries(Object.entries({
  donghoi: '18871 19207 19237 18880',
  dongle: '18949 18985 18991',
  badon: '18997 19051 19075 19093 19126 19009',
  phongnha: '19138',
  lethuy: '19246 19309 19249',
  quangtri: '19360 19624 19669 19702',
  dakrong: '19555 19564 19567',
  tarut: '19588 19594',
  dongha: '19597 19603 19333 19496',
}).flatMap(([river, ids]) => ids.split(' ').map((id) => [id, river])));

export const readPlaces = (raw) => raw.provinces.flatMap(([pcode, province, list]) => list.map(([id, type, name, lat, lon, coast]) => (
  { id, type, name, province, pcode, lat, lon, coast: Boolean(coast), far: id in SPOTS, river: RIVER_OF[id] ?? null })));

export const label = (p) => t(`${TYPES[p.type]} ${p.name}`, `${p.name} ${TYPES_EN[p.type]}`);
/** Dùng giữa câu: "xã Phú Lộc". */
export const inline = (p) => t(`${TYPES[p.type].toLowerCase()} ${p.name}`, label(p));
export const fullName = (p) => `${label(p)}, ${p.province}`;

// Điểm đọc lưu lượng của mô hình GloFAS. q2, q5, top: lưu lượng ngày lớn nhất trong năm, giai đoạn 2005-2025
// (21 năm), lần lượt là giá trị giữa, giá trị cao thứ năm và giá trị cao nhất.
export const RIVERS = {
  dongha: { lat: 16.825, lon: 107.075, name: 'sông Hiếu', q2: 2285, q5: 2660, top: 4226 },
  quangtri: { lat: 16.725, lon: 107.125, name: 'sông Thạch Hãn', q2: 1544, q5: 1904, top: 2930 },
  lethuy: { lat: 17.275, lon: 106.725, name: 'sông Kiến Giang', q2: 371, q5: 444, top: 636 },
  donghoi: { lat: 17.425, lon: 106.575, name: 'sông Nhật Lệ', q2: 1373, q5: 1534, top: 2349 },
  badon: { lat: 17.725, lon: 106.375, name: 'sông Gianh', q2: 1990, q5: 2703, top: 6280 },
  dongle: { lat: 17.875, lon: 106.025, name: 'sông Gianh', q2: 884, q5: 1188, top: 2274 },
  phongnha: { lat: 17.675, lon: 106.325, name: 'sông Son', q2: 636, q5: 896, top: 1509 },
  dakrong: { lat: 16.675, lon: 106.875, name: 'sông Đakrông', q2: 1383, q5: 1693, top: 2511 },
  tarut: { lat: 16.375, lon: 106.975, name: 'sông Đakrông', q2: 270, q5: 329, top: 504 },
};

/** Bỏ dấu, bỏ chữ "xã", "phường", "tỉnh" ở đầu, để so tên và tìm kiếm. */
export function fold(s) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
    .replace(/^(p|x|tt|tp|phuong|xa|thi tran|dac khu|tinh|thanh pho) (?=\S)/, '');
}
/** Các dấu theo thứ tự, để phân biệt Văn Lang với Văn Lăng mà vẫn coi Hoà với Hòa là một. */
const marks = (s) => s.toLowerCase().normalize('NFD').replace(/[^\u0300-\u036fđ]/g, '');

/** Tên trong bản tin có phải là xã này không. `twins`: xã khác cùng tỉnh, bỏ dấu thì trùng tên. */
export function sameCommune(place, name, province) {
  if (fold(province) !== fold(place.province) || fold(name) !== fold(place.name)) return false;
  return !TWINS.has(`${place.pcode} ${fold(place.name)}`) || marks(name.replace(/^(P|X|TT)\.\s*/, '')) === marks(place.name);
}
export const TWINS = new Set(['19 van lang', '31 cam giang', '38 dong tien', '51 son ha', '51 ba to', '75 loc thanh', '79 thanh an', '80 tan thanh', '82 my tho', '82 tan thanh']);

/** Tìm theo tên xã, có thể kèm tên tỉnh: "tan thanh ca mau". */
export function search(list, text, max = 30) {
  const q = fold(text); if (!q) return [];
  const words = q.split(' '); const score = [];
  for (const p of list) {
    const name = fold(p.name); const all = `${name} ${fold(p.province)}`;
    if (!words.every((w) => ` ${all}`.includes(` ${w}`))) continue;
    score.push([name === q ? 0 : all.startsWith(q) ? 1 : ` ${name}`.includes(` ${q}`) ? 2 : 3, p]);
  }
  const near = score.filter(([n]) => n < 3); // có tên trùng thì bỏ các kết quả chỉ trùng từng chữ
  return (near.length ? near : score).sort((a, b) => a[0] - b[0] || a[1].name.localeCompare(b[1].name, 'vi') || a[1].province.localeCompare(b[1].province, 'vi')).slice(0, max).map(([, p]) => p);
}

export function km(a, b) {
  const r = Math.PI / 180;
  const x = (b.lon - a.lon) * r * Math.cos(((a.lat + b.lat) / 2) * r);
  return Math.hypot(x, (b.lat - a.lat) * r) * 6371;
}
export const kmTo = (place, point) => Math.min(...spots(place).map((s) => km(s, point)));

/** Các xã có tâm gần điểm này nhất. */
export const around = (list, point, n = 12) => list.map((place) => ({ place, d: kmTo(place, point) })).sort((a, b) => a.d - b.d).slice(0, n);

/** Điểm có nằm trong ranh giới không. Ranh giới lưu dạng hiệu số, đơn vị 0,0005 độ. */
export function inside(rings, point) {
  const px = point.lon / 0.0005; const py = point.lat / 0.0005; let hit = false;
  for (const r of rings) {
    let x = r[0]; let y = r[1];
    for (let i = 2; i < r.length; i += 2) {
      const nx = x + r[i]; const ny = y + r[i + 1];
      if ((y > py) !== (ny > py) && px < ((nx - x) * (py - y)) / (ny - y) + x) hit = !hit;
      x = nx; y = ny;
    }
  }
  return hit;
}

/** Xã chứa điểm này. `borders(pcode)` tải ranh giới của một tỉnh. Trả null khi ở ngoài Việt Nam. */
export async function locate(list, point, borders) {
  const near = around(list, point);
  if (near[0].d > (near[0].place.far ? 250 : 80)) return null;
  for (const pcode of [...new Set(near.map((x) => x.place.pcode))].slice(0, 3)) {
    let b; try { b = await borders(pcode); } catch { continue; }
    for (const { place } of near) if (place.pcode === pcode && b[place.id] && inside(b[place.id], point)) return { place, exact: true };
  }
  return near[0].d <= (near[0].place.far ? 250 : 15) ? { place: near[0].place, exact: false } : null;
}
