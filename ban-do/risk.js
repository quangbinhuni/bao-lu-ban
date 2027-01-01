// Đổi số liệu thành mức nguy hiểm. Hàm thuần, không gọi mạng, để thử được từng ngưỡng.
// Đây là mức riêng của ứng dụng, KHÔNG phải "cấp độ rủi ro thiên tai" do Nhà nước công bố.
import { kmTo, sameCommune } from './places.js';
import { join, locale, t } from './lang.js';
import { when } from './time.js';

const HOUR = 3600e3;
/** Số liệu cũ hơn mức này thì coi như không có. */
export const MAX_AGE = { river: 24 * HOUR, weather: 3 * HOUR, sea: 6 * HOUR, official: 3 * HOUR, quakes: 2 * HOUR, storms: 12 * HOUR };

/** Tên bốn mức. Bản tiếng Anh dùng đúng bốn chữ này ở mọi chỗ. */
export const levelName = (n) => [t('Chưa thấy nguy hiểm', 'No danger seen'), t('Chú ý', 'Caution'), t('Nguy hiểm', 'Dangerous'), t('Rất nguy hiểm', 'Very dangerous')][n];
export const usable = (src, kind, now) => Boolean(src?.data) && now - src.at <= MAX_AGE[kind] && src.at - now < HOUR;

const missing = (text) => ({ level: null, state: 'missing', text });
const some = (level, text, extra = {}) => ({ level, state: 'ok', text, ...extra });
const round = (x) => (x >= 10 ? Math.round(x) : Math.round(x * 10) / 10).toLocaleString(locale());

export function riverRisk(place, src, now) {
  if (!usable(src, 'river', now)) return missing(t('Chưa nhận được số liệu sông mới.', 'No fresh river data yet.'));
  const d = src.data;
  if (d.none) return { level: null, state: 'none', text: t('Gần đây không có sông đủ lớn để mô hình theo dõi.', 'No river nearby is large enough for the model.') };
  const today = d.days.indexOf(vnDate(now));
  const mean = today < 0 ? [] : d.mean.slice(today, today + 3);
  if (!mean.length || mean.some((q) => q == null) || !(d.q2 > 0 && d.q5 >= d.q2)) return missing(t('Số liệu sông thiếu ngày hôm nay.', 'River data for today is missing.'));
  const peak = Math.max(...mean);
  const high = Math.max(peak, ...d.max.slice(today, today + 3).filter((q) => q != null));
  let level = peak >= d.q5 ? 3 : peak >= d.q2 ? 2 : peak >= d.q2 / 2 ? 1 : 0;
  if (!level && high >= d.q2) level = 1;
  const pct = Math.max(1, Math.round((peak / d.q2) * 100));
  const name = d.name ? t(d.name, `the ${d.name.replace(/^sông\s+/i, '')} River`) : t('sông lớn gần đây', 'the nearest large river');
  const text = [t(`Nước ${name} thấp trong ba ngày tới.`, `Water in ${name} stays low for three days.`), t(`Nước ${name} đang cao hoặc sắp lên.`, `Water in ${name} is high or about to rise.`), t(`Nước ${name} ngang trận lũ thường gặp mỗi năm.`, `Water in ${name} matches a flood seen in a normal year.`), t(`Nước ${name} ngang trận lũ lớn, vài năm mới có một lần.`, `Water in ${name} matches a big flood seen once in several years.`)][level];
  return some(level, text, { detail: t(`Lượng nước cao nhất trong ba ngày tới bằng khoảng ${pct}% một trận lũ thường gặp hằng năm.${d.name ? '' : ' Tính ở sông lớn nhất trong khoảng 8 km quanh giữa xã.'}`, `The highest flow in the next three days is about ${pct}% of a normal yearly flood.${d.name ? '' : ' Taken from the largest river within about 8 km of the commune centre.'}`) });
}

export function rainRisk(src, now) {
  if (!usable(src, 'weather', now)) return missing(t('Chưa nhận được số liệu mưa mới.', 'No fresh rain data yet.'));
  const { past, next } = src.data;
  if (![past, next].every(Number.isFinite)) return missing(t('Số liệu mưa bị thiếu.', 'Rain data is incomplete.'));
  const most = Math.max(past, next);
  const level = most >= 200 ? 3 : most >= 100 ? 2 : most >= 50 ? 1 : 0;
  const text = [t('Không có mưa to.', 'No heavy rain.'), t('Mưa to.', 'Heavy rain.'), t('Mưa rất to.', 'Very heavy rain.'), t('Mưa đặc biệt to.', 'Extremely heavy rain.')][level];
  return some(level, text, { detail: t(`24 giờ qua khoảng ${round(past)} mm, 24 giờ tới khoảng ${round(next)} mm. Từ 50 mm trong một ngày là mưa to.`, `About ${round(past)} mm in the past 24 hours, about ${round(next)} mm in the next 24. Heavy rain means 50 mm or more in a day.`) });
}

// Cấp gió Bô-pho theo km/giờ: từ cấp 6 trở lên là gió mạnh.
const WIND = [[118, 12], [103, 11], [89, 10], [75, 9], [62, 8], [50, 7], [39, 6], [29, 5], [20, 4], [12, 3], [6, 2], [1, 1]];
export const windForce = (kmh) => WIND.find(([v]) => Math.round(kmh) >= v)?.[1] ?? 0;
export function windRisk(src, now) {
  if (!usable(src, 'weather', now)) return missing(t('Chưa nhận được số liệu gió mới.', 'No fresh wind data yet.'));
  const { wind, gust } = src.data;
  if (![wind, gust].every(Number.isFinite)) return missing(t('Số liệu gió bị thiếu.', 'Wind data is incomplete.'));
  const w = windForce(wind); const g = windForce(gust);
  const level = w >= 10 || g >= 12 ? 3 : w >= 8 || g >= 10 ? 2 : w >= 6 || g >= 8 ? 1 : 0;
  const text = [t('Không có gió mạnh.', 'No strong wind.'), t('Gió mạnh.', 'Strong wind.'), t('Gió rất mạnh, cây có thể gãy.', 'Very strong wind. Trees may break.'), t('Gió cực mạnh, mái nhà có thể tốc.', 'Extreme wind. Roofs may blow off.')][level];
  return some(level, text, { detail: t(`24 giờ tới gió mạnh nhất khoảng cấp ${w}, giật khoảng cấp ${g}.`, `Strongest wind in the next 24 hours: about Beaufort force ${w}, gusts about force ${g}.`) });
}

export function seaRisk(src, now) {
  if (!usable(src, 'sea', now)) return missing(t('Chưa nhận được số liệu sóng mới.', 'No fresh wave data yet.'));
  const { wave } = src.data;
  if (wave == null) return { level: null, state: 'none', text: t('Mô hình sóng không có số liệu ở chỗ này.', 'The wave model has no data here.') };
  const level = wave >= 6 ? 3 : wave >= 4 ? 2 : wave >= 2.5 ? 1 : 0;
  const text = [t('Sóng không cao.', 'Waves are not high.'), t('Biển động, nguy hiểm cho thuyền nhỏ.', 'Rough sea, dangerous for small boats.'), t('Biển động rất mạnh.', 'Very rough sea.'), t('Sóng dữ dội, có thể tràn vào bờ.', 'Violent waves that may wash over the shore.')][level];
  return some(level, text, { detail: t(`24 giờ tới sóng cao nhất khoảng ${round(Math.round(wave * 2) / 2)} m ở vùng biển gần đây.`, `Highest waves in the next 24 hours: about ${round(Math.round(wave * 2) / 2)} m in the sea nearby.`) });
}

/** Danh sách chính thức đọc được nhưng không nêu xã nào. Không có nghĩa là an toàn. */
export const blankList = (src, now) => usable(src, 'official', now) && !src.data.rows.length;
export const blankText = (src, now) => t(`Danh sách lũ quét, sạt lở của cơ quan khí tượng không có xã nào, đọc lúc ${when(src.at, now)}. Có thể là chưa có cảnh báo, cũng có thể hệ thống đó đang ngừng.`, `The national flash flood and landslide list named no communes when read at ${when(src.at, now)}. There may be no warnings, or that system may be down.`);
const WORDS = { 'trung bình': 1, cao: 2, 'rất cao': 3 };
export function slideRisk(place, src, now) {
  if (!usable(src, 'official', now)) return missing(t('Chưa nhận được danh sách cảnh báo mới.', 'No fresh warning list yet.'));
  if (blankList(src, now)) return some(0, t('Không có xã nào trong danh sách cảnh báo.', 'No commune is on the warning list.'), { blank: true, detail: `${blankText(src, now)} ${t('Không có tên không có nghĩa là chắc chắn an toàn.', 'Not being on it does not prove a place is safe.')}` });
  const hit = src.data.rows.filter((r) => sameCommune(place, r.commune, r.province));
  let level = 0; let words = [];
  for (const r of hit) for (const [kind, value] of [[t('lũ quét', 'flash floods'), r.flood], [t('sạt lở đất', 'landslides'), r.slide]]) {
    if (!value) continue;
    const v = WORDS[String(value).trim().toLowerCase()];
    if (!v) return missing(t('Cảnh báo có mức lạ, chưa đọc được.', 'The warning uses a level this app cannot read.'));
    if (v > level) { level = v; words = []; }
    if (v === level) words.push(kind);
  }
  if (!level) return some(0, t('Xã này không có trong danh sách cảnh báo.', 'This commune is not on the warning list.'), { detail: t('Danh sách cho sáu giờ tới. Không có tên không có nghĩa là chắc chắn an toàn.', 'The list covers the next six hours. Not being on it does not prove a place is safe.') });
  const name = ['', 'trung bình', 'cao', 'rất cao'][level];
  const what = join([...new Set(words)]);
  return some(level, t(`Nguy cơ ${what} mức ${name}.`, `${['', 'Moderate', 'High', 'Very high'][level]} risk of ${what}.`), { detail: t('Mức này do cơ quan khí tượng thủy văn quốc gia đưa ra cho sáu giờ tới.', `Set by Vietnam's national weather service for the next six hours. Official wording: “${name}”.`) });
}

/** Độ rung ước tính (thang 1-12) từ độ lớn và khoảng cách. Công thức gần đúng, chỉ để xếp mức. */
export const shaking = (mag, dist, depth) => 1.5 * mag - 3.5 * Math.log10(Math.max(5, Math.hypot(dist, depth || 10))) + 3;

export function quakeRisk(place, src, now) {
  if (!usable(src, 'quakes', now)) return missing(t('Chưa nhận được số liệu động đất mới.', 'No fresh earthquake data yet.'));
  let top = null;
  for (const q of src.data) {
    const age = now - q.time;
    if (age < -HOUR || age > 24 * HOUR) continue;
    const d = kmTo(place, q); const i = shaking(q.mag, d, q.depth);
    if (!top || i > top.i) top = { ...q, d, i };
  }
  const level = !top || top.i < 3.5 ? 0 : top.i < 5 ? 1 : top.i < 7 ? 2 : 3;
  if (!level) return some(0, t('Không có động đất đáng kể trong 24 giờ qua.', 'No significant earthquake in the past 24 hours.'), { detail: t('Trận rất nhỏ có thể không có trong danh sách quốc tế.', 'Very small ones may be missing from the international list.') });
  return some(level, ['', t('Có thể thấy rung nhẹ.', 'Light shaking may be felt.'), t('Rung mạnh, đồ vật có thể rơi.', 'Strong shaking. Objects may fall.'), t('Rung rất mạnh, nhà có thể hư hại.', 'Very strong shaking. Buildings may be damaged.')][level], { detail: t(`Động đất độ lớn ${round(top.mag)}, cách đây khoảng ${Math.round(top.d)} km.`, `Magnitude ${round(top.mag)}, about ${Math.round(top.d)} km away.`) });
}

export function stormRisk(place, src, now) {
  if (!usable(src, 'storms', now)) return missing(t('Chưa nhận được số liệu bão mới.', 'No fresh storm data yet.'));
  let best = null;
  for (const s of src.data) { const d = kmTo(place, s); if (!best || d < best.d) best = { ...s, d }; }
  const level = !best || best.d > 1000 ? 0 : best.d > 500 ? 1 : best.d > 200 ? 2 : 3;
  if (!level) return some(0, t('Không có bão trong vòng 1.000 km.', 'No storm within 1,000 km.'), { detail: t('Vị trí tâm bão lấy từ hệ thống cảnh báo thiên tai toàn cầu.', 'Storm positions come from the global disaster alert system.') });
  return some(level, t(`Bão ${best.name} cách đây khoảng ${Math.round(best.d / 10) * 10} km.`, `Storm ${best.name} is about ${Math.round(best.d / 10) * 10} km away.`), { detail: t('Xem đường đi của bão ở bản tin chính thức.', 'See the official bulletin for its track.') });
}

export const hazardName = (k) => ({ slide: t('Lũ quét, sạt lở', 'Flash floods, landslides'), river: t('Lũ sông', 'River floods'), rain: t('Mưa', 'Rain'), wind: t('Gió mạnh', 'Strong wind'), sea: t('Sóng biển', 'Waves'), storm: t('Bão', 'Storms'), quake: t('Động đất', 'Earthquakes') })[k];

const CALL = () => t('Cần cứu thì gọi 112.', 'If you need rescue, call 112.');
const ADVICE = () => [
  t('Vẫn để ý trời và nước quanh nhà.', 'Keep an eye on the sky and the water around you.'),
  t('Theo dõi tin báo. Sạc điện thoại, chuẩn bị đèn pin và nước uống.', 'Follow the news. Charge your phone, get a torch and drinking water ready.'),
  t('Không đi qua ngầm, suối. Đưa người già, trẻ nhỏ lên chỗ cao.', 'Do not cross flooded roads or streams. Take children and older people to higher ground.'),
  `${t('Lên chỗ cao ngay.', 'Go to higher ground now.')} ${CALL()}`,
];
const SEA_ADVICE = () => ['', t('Thuyền nhỏ không ra khơi, neo thuyền cho chắc.', 'Small boats should stay in port and be tied up well.'), t('Không ra khơi. Tránh xa bờ kè, bãi đá.', 'Do not go to sea. Keep away from sea walls and rocks.'), `${t('Rời chỗ sát biển, lên nhà chắc chắn.', 'Leave the shoreline for a solid building.')} ${CALL()}`];
const QUAKE_ADVICE = () => ['', t('Đứng xa tường nứt và đồ dễ rơi.', 'Stay away from cracked walls and things that can fall.'), t('Chui xuống gầm bàn chắc, che đầu. Hết rung thì ra chỗ trống.', 'Get under a sturdy table and cover your head. When the shaking stops, go to open ground.'), `${t('Ra chỗ trống khi hết rung. Đề phòng rung tiếp.', 'Go to open ground when the shaking stops. Expect aftershocks.')} ${CALL()}`];

/** Việc nên làm cho một loại thiên tai ở một mức. */
export const advice = (kind, level) => ({ quake: QUAKE_ADVICE, sea: SEA_ADVICE }[kind] ?? ADVICE)()[level];

/** Mức chung là mức cao nhất. Thiếu số liệu thì không bao giờ nói "chưa thấy nguy hiểm". */
export function overall(risks, { mainland = false } = {}) {
  // Sóng mức Chú ý chỉ nguy hiểm cho thuyền nhỏ, nên không kéo mức chung của xã trong đất liền lên; vẫn ghi thành một câu.
  const boats = mainland && risks.sea?.level === 1;
  const known = Object.entries(risks).filter(([k, r]) => r.level != null && !(boats && k === 'sea'));
  const gaps = Object.entries(risks).filter(([, r]) => r.state === 'missing').map(([k]) => k);
  const level = known.length ? Math.max(...known.map(([, r]) => r.level)) : null;
  if (level == null || (level === 0 && gaps.length)) {
    return { level: null, title: known.length ? t('Chưa đủ số liệu', 'Not enough data') : t('Không có số liệu', 'No data'), advice: `${t('Hãy nhìn trời, nhìn nước và nghe loa của xã.', 'Watch the sky and the water, and listen to the commune loudspeakers.')} ${CALL()}`, gaps };
  }
  const cause = known.filter(([, r]) => r.level === level).map(([k]) => k);
  return { level, title: levelName(level), advice: advice(level > 0 && cause.length === 1 ? cause[0] : null, level), cause: level ? cause : [], gaps, boats, blank: Object.values(risks).some((r) => r.blank) };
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
