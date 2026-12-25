import { normalise, readProvinces, PROVINCES, has } from './places.js';

const HAZARDS = ['lũ quét', 'sạt lở đất', 'sụt lún đất'];
const HOUR = 3600e3;

// Times in bulletins are Vietnam time (UTC+7, no daylight saving).
const vnTime = (y, m, d, h, min) => Date.UTC(y, m - 1, d, h - 7, min);

export function clock(ms) {
  const t = new Date(ms + 7 * HOUR);
  return { h: t.getUTCHours(), min: t.getUTCMinutes(), d: t.getUTCDate(), m: t.getUTCMonth() + 1, y: t.getUTCFullYear() };
}

function readLevels(flat, problems) {
  const section = flat.match(/cấp độ rủi ro thiên tai(.*?)(?=\s5\.\s|Tin phát lúc|$)/iu)?.[1];
  const levels = { all: null, by: {} };
  for (const part of (section ?? '').replace(/TP\./g, 'TP').split(/[;.]/)) {
    if (!/cấp/iu.test(part)) continue;
    const m = part.match(/^(.*?)cấp\s*(\d)\s*$/iu);
    if (!m || +m[2] < 1 || +m[2] > 5) { problems.push({ code: 'level-unclear', text: part.trim() }); continue; }
    const provinces = readProvinces(m[1]);
    if (provinces.length) for (const p of provinces) levels.by[p] = +m[2];
    else if (levels.all === null) levels.all = +m[2];
    else problems.push({ code: 'level-unclear', text: part.trim() });
  }
  if (levels.all === null && !Object.keys(levels.by).length && !problems.some((p) => p.code === 'level-unclear')) problems.push({ code: 'no-level' });
  return levels;
}

function readRain(flat) {
  const section = flat.match(/lượng mưa tích lũy phổ biến(.*?)(?=\s3\.\s|$)/iu)?.[1] ?? '';
  const amount = /(\d+)\s*-\s*(\d+)\s*mm(?:\s*,?\s*có (?:nơi|mưa)\s*(trên\s*)?(\d+)\s*mm)?/iu;
  return section.split(';').flatMap((part) => {
    const m = part.match(amount);
    return m ? [{ provinces: readProvinces(part.slice(0, m.index)), from: +m[1], to: +m[2], local: m[4] ? +m[4] : null, over: Boolean(m[3]) }] : [];
  });
}

const names = (text) => text.split(/[,;]/).map((s) => s.trim().replace(/\.$/, '')).filter(Boolean);

function readCommunes(flat, lines, provinces) {
  const out = {};
  const inline = flat.match(/đặc biệt tại các xã\/phường:?\s*(.*?)(?=\.\s*(?:\d\.\s|Chi tiết|Tin phát|$)|\s4\.\s)/iu)?.[1];
  if (inline && provinces.length === 1) out[provinces[0]] = names(inline);
  // Appendix: one line for each province, "Quảng Trị: Tà Rụt; Ba Lòng, Đakrông", which may wrap.
  let current = null;
  const start = lines.findIndex((l) => /^phụ lục/iu.test(l));
  if (start >= 0) for (const line of lines.slice(start + 1)) {
    const m = line.match(/^[-•\s]*(?:TP\.?\s*|Tỉnh\s+)?([^:]+):\s*(.*)$/u);
    const p = m && PROVINCES.find((x) => normalise(m[1]).trim() === x);
    if (p) { current = p; out[p] = names(m[2]); }
    else if (current && line) out[current].push(...names(line));
  }
  return out;
}

/**
 * Reads one bulletin. It never guesses: what it can't read goes to `problems`,
 * and `ok` is false, so nothing can be drafted from it.
 */
export function parseBulletin(raw) {
  const problems = [];
  const lines = normalise(raw).split(/\r?\n/).map((l) => l.replace(/ +/g, ' ').trim());
  const flat = lines.join(' ').replace(/ +/g, ' ').trim();

  const number = flat.match(/Số:\s*([^\s/]+)\/(\d{1,2})h(\d{2})\/([^\s]+)/u);
  if (!number) problems.push({ code: 'no-number' });

  const title = flat.match(/TIN CẢNH BÁO[^\p{Ll}]*/u)?.[0].replace(/\s*\d\.\s*\p{Lu}?$/u, '').trim() ?? '';
  const hazards = HAZARDS.filter((h) => has(title, h));
  if (!hazards.length) problems.push({ code: 'no-hazard' });
  const provinces = readProvinces(title.split(/KHU VỰC/u).slice(1).join(' '));
  if (!provinces.length) problems.push({ code: 'no-area' });

  const date = flat.match(/ngày\s+(\d{1,2})\s+tháng\s+(\d{1,2})\s+năm\s+(\d{4})/iu);
  const closing = flat.match(/Tin phát lúc:?\s*(\d{1,2})h(\d{2})/iu);
  let issued = null;
  if (!date) problems.push({ code: 'no-date' });
  if (!closing) problems.push({ code: 'no-time' });
  if (date && closing) {
    issued = vnTime(+date[3], +date[2], +date[1], +closing[1], +closing[2]);
    if (number && (+number[2] !== +closing[1] || +number[3] !== +closing[2])) problems.push({ code: 'time-mismatch' });
  }

  const window = flat.match(/Trong\s+(?:\d{1,2}\s*-\s*)?(\d{1,2})\s+giờ tới,?\s*nguy cơ/iu);
  if (!window) problems.push({ code: 'no-window' });

  const levels = readLevels(flat, problems);
  return {
    ok: problems.length === 0,
    problems,
    sample: /BẢN TIN GIẢ ĐỊNH/u.test(flat),
    id: number?.[1] ?? null,
    hazards,
    provinces,
    issued,
    until: issued !== null && window ? issued + +window[1] * HOUR : null,
    levels,
    rain: readRain(flat),
    communes: readCommunes(flat, lines, provinces),
  };
}

/** Everything the bulletin says about one commune, or null when it does not name that commune. */
export function factsFor(bulletin, province, commune) {
  if (!bulletin.ok || !bulletin.communes[province]?.includes(commune)) return null;
  const level = bulletin.levels.by[province] ?? bulletin.levels.all;
  if (level === null) return null;
  const rain = bulletin.rain.find((r) => r.provinces.includes(province))
    ?? (bulletin.rain.length === 1 && !bulletin.rain[0].provinces.length ? bulletin.rain[0] : null);
  const { id, hazards, issued, until, sample } = bulletin;
  return { id, province, commune, level, hazards, issued, until, rain, sample };
}
