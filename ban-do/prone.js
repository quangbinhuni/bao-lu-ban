// Lớp "Vùng dễ ngập": nơi nước lũ có thể tới, tính sẵn từ bản đồ nguy cơ lũ của JRC và độ cao so với dòng nước gần nhất.
// Đây là thông tin nền, không phải cảnh báo lúc này, và không tham gia vào mức nguy hiểm.
import { t } from './lang.js';

const DEPTH = () => [t('dưới 0,5 m, tới đầu gối', 'under 0.5 m, knee-deep'), t('0,5 đến 1,5 m, tới ngực', '0.5 to 1.5 m, chest-deep'), t('trên 1,5 m, quá đầu trẻ em', 'over 1.5 m, above a child\'s head')];

/** Đổi màu của một điểm trên ô ảnh về hạng: 0 trống, 1 sông hồ, 2 đất thấp, 3-5 chỉ lũ hiếm, 6-14 lũ mười năm. -1: không đọc được. */
export function classOf(r, g, b, a) {
  if (a < 128) return 0; // chỗ trống trong Việt Nam để mờ gần như trong suốt
  if (r === 120) return 1; if (r === 196) return 2;
  if (r === 128) return 3 + (b - 238);
  const deep = [63, 44, 24].indexOf(r); return deep < 0 ? -1 : 6 + deep * 3 + (b - [214, 190, 150][deep]);
}
/** Lời cho người đọc ở một điểm. */
export function pointText(c) {
  const d = DEPTH();
  if (c === 1) return t('Chỗ này là sông, hồ hoặc nước quanh năm.', 'This spot is a river, lake or permanent water.');
  if (c === 2) return t('Đất thấp sát sông suối. Nước lên nhanh thì dễ ngập; chưa có số liệu độ sâu.', 'Low ground beside a river or stream. It can flood when water rises fast; depth is not known.');
  if (c >= 6) { const ten = Math.floor((c - 6) / 3); const rare = (c - 6) % 3; return t(`Dễ ngập. Trận lũ khoảng mười năm một lần có thể tới đây, sâu ${d[ten]}.${rare > ten ? ` Trận rất lớn, hiếm gặp có thể sâu ${d[rare]}.` : ''}`, `Flood-prone. A flood seen about once in ten years can reach here, ${d[ten]}.${rare > ten ? ` A very large, rare flood could be ${d[rare]}.` : ''}`); }
  if (c >= 3) return t(`Trận lũ rất lớn, hiếm gặp mới tới đây, sâu ${d[c - 3]}.`, `Only a very large, rare flood would reach here, ${d[c - 3]}.`);
  if (c === 0) return t('Không nằm trong vùng dễ ngập của bản đồ này. Vẫn có thể ngập khi mưa rất to, cống nghẹt hoặc suối nhỏ dâng.', 'Not in a flood-prone area on this map. It can still flood in very heavy rain, from blocked drains or small streams.');
  return t('Chưa đọc được bản đồ ở chỗ này.', 'The map could not be read here.');
}
/** share: [phần trăm đất lũ mười năm tới, cả lũ hiếm, cả đất thấp]. */
export function shareText(name, s) {
  if (!s) return t(`Chưa có số liệu vùng dễ ngập cho ${name}.`, `No flood-prone data for ${name}.`);
  const [often, , all] = s; if (all < 1) return t(`Gần như không có đất dễ ngập ở ${name}.`, `Almost no flood-prone land in ${name}.`);
  return t(`Khoảng ${all}% đất của ${name} là nơi dễ ngập${often >= 1 ? `, trong đó ${often}% là nơi lũ mười năm một lần có thể tới` : ''}.`, `About ${all}% of the land in ${name} is flood-prone${often >= 1 ? `, including ${often}% that a once-in-ten-years flood can reach` : ''}.`);
}
export const FAR = () => t('Bản đồ này chỉ tính lũ sông trong đất liền, chưa có số liệu cho quần đảo.', 'This map covers river floods on the mainland only. It has no data for the archipelagos.');
export const CAUTION = () => t('Độ sâu là ước tính của mô hình. Bản đồ tô rộng để khỏi sót, chưa tính đê, cống và nước biển dâng. Chỗ không tô màu vẫn có thể ngập.', 'Depths are model estimates. The map errs on the wide side and ignores dykes, drains and storm surge. Places without colour can still flood.');

/** Ô ảnh: mức 6 cho cả nước, mức 9 khi phóng to. data.tiles là các ô có thật. */
export function proneLayer(data, z) {
  const level = z < 7.6 ? 6 : 9; const have = data.set ??= new Set(data.tiles);
  return { z: level, url: (x, y) => (have.has(`${level}_${x}_${y}`) ? `maps/ngap/${level}_${x}_${y}.png` : null) };
}
/** Hạng tại một điểm, đọc thẳng từ ô mức 9. p: { x, y } trong tọa độ bản đồ 0-1. */
export async function probe(data, p) {
  const n = 512; const x = Math.floor(p.x * n); const y = Math.floor(p.y * n); const url = proneLayer(data, 9).url(x, y); if (!url) return 0;
  const img = new Image(); img.src = url; try { await img.decode(); } catch { return -1; }
  const c = document.createElement('canvas'); c.width = 1; c.height = 1; const g = c.getContext('2d'); g.drawImage(img, -Math.floor((p.x * n - x) * img.width), -Math.floor((p.y * n - y) * img.height));
  return classOf(...g.getImageData(0, 0, 1, 1).data);
}
