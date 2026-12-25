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
