// Đổi số liệu thành mức nguy hiểm. Hàm thuần, không gọi mạng, để thử được từng ngưỡng.
// Đây là mức riêng của ứng dụng, KHÔNG phải "cấp độ rủi ro thiên tai" do Nhà nước công bố.
import { kmTo, sameCommune } from './places.js';

const HOUR = 3600e3;
/** Số liệu cũ hơn mức này thì coi như không có. */
export const MAX_AGE = { river: 24 * HOUR, weather: 3 * HOUR, sea: 6 * HOUR, official: 3 * HOUR, quakes: 2 * HOUR, storms: 12 * HOUR };

export const LEVELS = ['Chưa thấy nguy hiểm', 'Chú ý', 'Nguy hiểm', 'Rất nguy hiểm'];
export const usable = (src, kind, now) => Boolean(src?.data) && now - src.at <= MAX_AGE[kind] && src.at - now < HOUR;

const missing = (text) => ({ level: null, state: 'missing', text });
const some = (level, text, extra = {}) => ({ level, state: 'ok', text, ...extra });
const round = (x) => (x >= 10 ? Math.round(x) : Math.round(x * 10) / 10).toLocaleString('vi-VN');

export function riverRisk(place, src, now) {
  if (!usable(src, 'river', now)) return missing('Chưa nhận được số liệu sông mới.');
  const d = src.data;
  if (d.none) return { level: null, state: 'none', text: 'Gần đây không có sông đủ lớn để mô hình theo dõi.' };
  const today = d.days.indexOf(vnDate(now));
  const mean = today < 0 ? [] : d.mean.slice(today, today + 3);
  if (!mean.length || mean.some((q) => q == null) || !(d.q2 > 0 && d.q5 >= d.q2)) return missing('Số liệu sông thiếu ngày hôm nay.');
  const peak = Math.max(...mean);
  const high = Math.max(peak, ...d.max.slice(today, today + 3).filter((q) => q != null));
  let level = peak >= d.q5 ? 3 : peak >= d.q2 ? 2 : peak >= d.q2 / 2 ? 1 : 0;
  if (!level && high >= d.q2) level = 1;
  const pct = Math.max(1, Math.round((peak / d.q2) * 100));
  const name = d.name ?? 'sông lớn gần đây';
  const text = [`Nước ${name} thấp trong ba ngày tới.`, `Nước ${name} đang cao hoặc sắp lên.`, `Nước ${name} ngang trận lũ thường gặp mỗi năm.`, `Nước ${name} ngang trận lũ lớn, vài năm mới có một lần.`][level];
  return some(level, text, { detail: `Lượng nước cao nhất trong ba ngày tới bằng khoảng ${pct}% một trận lũ thường gặp hằng năm.${d.name ? '' : ' Tính ở sông lớn nhất trong khoảng 8 km quanh giữa xã.'}` });
}

export function rainRisk(src, now) {
  if (!usable(src, 'weather', now)) return missing('Chưa nhận được số liệu mưa mới.');
  const { past, next } = src.data;
  if (![past, next].every(Number.isFinite)) return missing('Số liệu mưa bị thiếu.');
  const most = Math.max(past, next);
  const level = most >= 200 ? 3 : most >= 100 ? 2 : most >= 50 ? 1 : 0;
  const text = ['Không có mưa to.', 'Mưa to.', 'Mưa rất to.', 'Mưa đặc biệt to.'][level];
  return some(level, text, { detail: `24 giờ qua khoảng ${round(past)} mm, 24 giờ tới khoảng ${round(next)} mm. Từ 50 mm trong một ngày là mưa to.` });
}

// Cấp gió Bô-pho theo km/giờ: từ cấp 6 trở lên là gió mạnh.
const WIND = [[118, 12], [103, 11], [89, 10], [75, 9], [62, 8], [50, 7], [39, 6], [29, 5], [20, 4], [12, 3], [6, 2], [1, 1]];
export const windForce = (kmh) => WIND.find(([v]) => Math.round(kmh) >= v)?.[1] ?? 0;
export function windRisk(src, now) {
  if (!usable(src, 'weather', now)) return missing('Chưa nhận được số liệu gió mới.');
  const { wind, gust } = src.data;
  if (![wind, gust].every(Number.isFinite)) return missing('Số liệu gió bị thiếu.');
  const w = windForce(wind); const g = windForce(gust);
  const level = w >= 10 || g >= 12 ? 3 : w >= 8 || g >= 10 ? 2 : w >= 6 || g >= 8 ? 1 : 0;
  const text = ['Không có gió mạnh.', 'Gió mạnh.', 'Gió rất mạnh, cây có thể gãy.', 'Gió cực mạnh, mái nhà có thể tốc.'][level];
  return some(level, text, { detail: `24 giờ tới gió mạnh nhất khoảng cấp ${w}, giật khoảng cấp ${g}.` });
}

export function seaRisk(src, now) {
  if (!usable(src, 'sea', now)) return missing('Chưa nhận được số liệu sóng mới.');
  const { wave } = src.data;
  if (wave == null) return { level: null, state: 'none', text: 'Mô hình sóng không có số liệu ở chỗ này.' };
  const level = wave >= 6 ? 3 : wave >= 4 ? 2 : wave >= 2.5 ? 1 : 0;
  const text = ['Sóng không cao.', 'Biển động, nguy hiểm cho thuyền nhỏ.', 'Biển động rất mạnh.', 'Sóng dữ dội, có thể tràn vào bờ.'][level];
  return some(level, text, { detail: `24 giờ tới sóng cao nhất khoảng ${round(Math.round(wave * 2) / 2)} m ở vùng biển gần đây.` });
}

const WORDS = { 'trung bình': 1, cao: 2, 'rất cao': 3 };
export function slideRisk(place, src, now) {
  if (!usable(src, 'official', now)) return missing('Chưa nhận được danh sách cảnh báo mới.');
  const hit = src.data.rows.filter((r) => sameCommune(place, r.commune, r.province));
  let level = 0; let words = [];
  for (const r of hit) for (const [kind, value] of [['lũ quét', r.flood], ['sạt lở đất', r.slide]]) {
    if (!value) continue;
    const v = WORDS[String(value).trim().toLowerCase()];
    if (!v) return missing('Cảnh báo có mức lạ, chưa đọc được.');
    if (v > level) { level = v; words = []; }
    if (v === level) words.push(kind);
  }
  if (!level) return some(0, 'Xã này không có trong danh sách cảnh báo.', { detail: 'Danh sách cho sáu giờ tới. Không có tên không có nghĩa là chắc chắn an toàn.' });
  const name = ['', 'trung bình', 'cao', 'rất cao'][level];
  return some(level, `Nguy cơ ${[...new Set(words)].join(' và ')} mức ${name}.`, { detail: 'Mức này do cơ quan khí tượng thủy văn quốc gia đưa ra cho sáu giờ tới.' });
}

/** Độ rung ước tính (thang 1-12) từ độ lớn và khoảng cách. Công thức gần đúng, chỉ để xếp mức. */
export const shaking = (mag, dist, depth) => 1.5 * mag - 3.5 * Math.log10(Math.max(5, Math.hypot(dist, depth || 10))) + 3;

export function quakeRisk(place, src, now) {
  if (!usable(src, 'quakes', now)) return missing('Chưa nhận được số liệu động đất mới.');
  let top = null;
  for (const q of src.data) {
    const age = now - q.time;
    if (age < -HOUR || age > 24 * HOUR) continue;
    const d = kmTo(place, q); const i = shaking(q.mag, d, q.depth);
    if (!top || i > top.i) top = { ...q, d, i };
  }
  const level = !top || top.i < 3.5 ? 0 : top.i < 5 ? 1 : top.i < 7 ? 2 : 3;
  if (!level) return some(0, 'Không có động đất đáng kể trong 24 giờ qua.', { detail: 'Trận rất nhỏ có thể không có trong danh sách quốc tế.' });
  return some(level, ['', 'Có thể thấy rung nhẹ.', 'Rung mạnh, đồ vật có thể rơi.', 'Rung rất mạnh, nhà có thể hư hại.'][level], { detail: `Động đất độ lớn ${round(top.mag)}, cách đây khoảng ${Math.round(top.d)} km.` });
}

export function stormRisk(place, src, now) {
  if (!usable(src, 'storms', now)) return missing('Chưa nhận được số liệu bão mới.');
  let best = null;
  for (const s of src.data) { const d = kmTo(place, s); if (!best || d < best.d) best = { ...s, d }; }
  const level = !best || best.d > 1000 ? 0 : best.d > 500 ? 1 : best.d > 200 ? 2 : 3;
  if (!level) return some(0, 'Không có bão trong vòng 1.000 km.', { detail: 'Vị trí tâm bão lấy từ hệ thống cảnh báo thiên tai toàn cầu.' });
  return some(level, `Bão ${best.name} cách đây khoảng ${Math.round(best.d / 10) * 10} km.`, { detail: 'Xem đường đi của bão ở bản tin chính thức.' });
}

export const HAZARDS = { slide: 'Lũ quét, sạt lở', river: 'Lũ sông', rain: 'Mưa', wind: 'Gió mạnh', sea: 'Sóng biển', storm: 'Bão', quake: 'Động đất' };

const ADVICE = [
  'Vẫn để ý trời và nước quanh nhà.',
  'Theo dõi tin báo. Sạc điện thoại, chuẩn bị đèn pin và nước uống.',
  'Không đi qua ngầm, suối. Đưa người già, trẻ nhỏ lên chỗ cao.',
  'Lên chỗ cao ngay. Cần cứu thì gọi 112.',
];
const SEA_ADVICE = ['', 'Thuyền nhỏ không ra khơi, neo thuyền cho chắc.', 'Không ra khơi. Tránh xa bờ kè, bãi đá.', 'Rời chỗ sát biển, lên nhà chắc chắn. Cần cứu thì gọi 112.'];
const QUAKE_ADVICE = ['', 'Đứng xa tường nứt và đồ dễ rơi.', 'Chui xuống gầm bàn chắc, che đầu. Hết rung thì ra chỗ trống.', 'Ra chỗ trống khi hết rung. Đề phòng rung tiếp. Cần cứu thì gọi 112.'];

/** Việc nên làm cho một loại thiên tai ở một mức. */
export const advice = (kind, level) => ({ quake: QUAKE_ADVICE, sea: SEA_ADVICE }[kind] ?? ADVICE)[level];

/** Mức chung là mức cao nhất. Thiếu số liệu thì không bao giờ nói "chưa thấy nguy hiểm". */
export function overall(risks, { mainland = false } = {}) {
  // Sóng mức Chú ý chỉ nguy hiểm cho thuyền nhỏ, nên không kéo mức chung của xã trong đất liền lên; vẫn ghi thành một câu.
  const boats = mainland && risks.sea?.level === 1;
  const known = Object.entries(risks).filter(([k, r]) => r.level != null && !(boats && k === 'sea'));
  const gaps = Object.entries(risks).filter(([, r]) => r.state === 'missing').map(([k]) => k);
  const level = known.length ? Math.max(...known.map(([, r]) => r.level)) : null;
  if (level == null || (level === 0 && gaps.length)) {
    return { level: null, title: known.length ? 'Chưa đủ số liệu' : 'Không có số liệu', advice: 'Hãy nhìn trời, nhìn nước và nghe loa của xã. Cần cứu thì gọi 112.', gaps };
  }
  const cause = known.filter(([, r]) => r.level === level).map(([k]) => k);
  const only = level > 0 && cause.length === 1 ? { quake: QUAKE_ADVICE, sea: SEA_ADVICE }[cause[0]] : null;
  return { level, title: LEVELS[level], advice: (only ?? ADVICE)[level], cause: level ? cause : [], gaps, boats };
}

/** Hoàng Sa, Trường Sa không xét lũ sông, lũ quét; sóng chỉ xét ở xã ven biển và đảo. */
export function assess(place, data, now) {
  const risks = {};
  if (!place.far) { risks.slide = slideRisk(place, data.official, now); risks.river = riverRisk(place, data.river, now); }
  risks.rain = rainRisk(data.weather, now);
  risks.wind = windRisk(data.weather, now);
  if (place.coast) risks.sea = seaRisk(data.sea, now);
  risks.storm = stormRisk(place, data.storms, now);
  risks.quake = quakeRisk(place, data.quakes, now);
  return { risks, overall: overall(risks, { mainland: place.type !== 2 }) };
}

/** Ngày theo giờ Việt Nam, dạng 2026-12-25. */
export const vnDate = (ms) => new Date(ms + 7 * HOUR).toISOString().slice(0, 10);
