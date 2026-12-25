import { clock } from './parse.js';

const two = (n) => String(n).padStart(2, '0');
export const sayTime = (ms) => { const t = clock(ms); return `${two(t.h)} giờ ${two(t.min)} ngày ${t.d}/${t.m}`; };
export const sayRain = (r) => `Mưa ${r.from}-${r.to} mm${r.local ? `, có nơi ${r.over ? 'trên ' : ''}${r.local} mm` : ''}.`;

/** The baseline draft. It uses no language model, so it also works when Grok can't be reached. */
export function templateMessage(f) {
  return [
    f.sample ? '[MẪU THỬ, KHÔNG CÓ THẬT]' : '',
    `Khu vực ${f.commune}, ${f.province}: nguy cơ ${f.hazards.join(', ')} đến ${sayTime(f.until)}.`,
    `Rủi ro thiên tai cấp ${f.level}.`,
    f.rain ? sayRain(f.rain) : '',
    'Không qua ngầm, suối khi nước chảy xiết. Tránh xa sườn dốc. Làm theo hướng dẫn của xã.',
    `Nguồn: bản tin ${f.id}, phát lúc ${sayTime(f.issued)}.`,
  ].filter(Boolean).join(' ');
}

const HAZARD_EN = { 'lũ quét': 'flash floods', 'sạt lở đất': 'landslides', 'sụt lún đất': 'ground subsidence' };
export const sayTimeEn = (ms) => { const t = clock(ms); return `${two(t.h)}:${two(t.min)} on ${t.d} ${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][t.m - 1]}`; };
export const sayRainEn = (r) => `Rain ${r.from}-${r.to} mm${r.local ? `, ${r.over ? 'over ' : ''}${r.local} mm in places` : ''}.`;
export const hazardEn = (h) => HAZARD_EN[h.toLowerCase()] ?? h;
/** What the template says, for people who do not read Vietnamese. It is never sent. */
export function meaning(f) {
  return [
    f.sample ? '[TEST SAMPLE, NOT REAL]' : '', `${f.commune} area, ${f.province}: risk of ${f.hazards.map(hazardEn).join(', ')} until ${sayTimeEn(f.until)}.`, `Disaster risk level ${f.level}.`, f.rain ? sayRainEn(f.rain) : '',
    'Do not cross flooded roads or streams when the water runs fast. Keep away from steep slopes. Follow the commune\'s instructions.', `Source: bulletin ${f.id}, issued ${sayTimeEn(f.issued)}.`,
  ].filter(Boolean).join(' ');
}
