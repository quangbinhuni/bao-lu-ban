// Soạn tín hiệu cầu cứu và gửi phần thư. Gọi 112 và nhắn tin do chính điện thoại làm, không qua máy chủ.
import { fold } from './places.js';

const HOUR = 3600e3;
/**
 * Nút cầu cứu chỉ hiện khi máy đã đo được vị trí và xã ở đó đang ở mức Nguy hiểm trở lên.
 * was: nút đang hiện. Khi mất số liệu thì giữ nút, chỉ cất đi khi có số liệu đủ và mức đã hạ.
 */
export const showSos = (was, located, overall) => Boolean(located) && ((overall?.level ?? 0) >= 2 || (Boolean(was) && (overall?.level == null || overall.gaps.length > 0)));
export const NEEDS = ['Nước vào nhà', 'Cần lên chỗ cao', 'Có người già, trẻ nhỏ', 'Có người bị thương', 'Hết nước uống, thức ăn', 'Sạt lở, nhà sập'];
const plain = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/\s+/g, ' ').trim();
export const coords = (p) => `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`;
const clock = (ms) => { const t = new Date(ms + 7 * HOUR).toISOString(); return `${t.slice(11, 16)} ${t.slice(8, 10)}/${t.slice(5, 7)}`; };

/** Tin nhắn không dấu, để gọn và máy nào cũng đọc được. */
export function smsText(s) {
  return [
    s.practice ? 'DIEN TAP, KHONG PHAI THAT.' : 'CAN CUU.',
    s.point ? `Toa do ${coords(s.point)}${s.point.acc ? ` (sai so ${Math.round(s.point.acc)}m)` : ''}.` : '',
    s.where ? `Cho o: ${plain(s.where)}.` : '',
    s.place ? `Gan ${plain(s.place)}.` : '',
    `${s.people} nguoi.`,
    s.needs.length ? `${plain(s.needs.join('; '))}.` : '',
    s.phone ? `Goi lai: ${s.phone}.` : '',
    `Luc ${clock(s.at)}.`,
    s.point ? `https://maps.google.com/?q=${coords(s.point)}` : '',
  ].filter(Boolean).join(' ');
}

const APPLE = /iP(hone|ad|od)/;
export function smsLink(text, to = '', ua = globalThis.navigator?.userAgent ?? '') {
  return `sms:${to.replace(/[^\d+]/g, '')}${APPLE.test(ua) ? '&' : '?'}body=${encodeURIComponent(text)}`;
}

export function problems(s) {
  const out = [];
  if (!s.point && fold(s.where ?? '').length < 6) out.push('Cần vị trí: bấm lấy vị trí, hoặc ghi chỗ ở (thôn, xã, gần đâu).');
  if (s.phone && !/^\+?\d{9,12}$/.test(s.phone.replace(/[\s.]/g, ''))) out.push('Số điện thoại chưa đúng.');
  if (!(s.people >= 1 && s.people <= 500)) out.push('Số người từ 1 đến 500.');
  return out;
}

export function payload(s) {
  return {
    id: s.id, at: s.at, practice: true, people: s.people, needs: s.needs, where: (s.where ?? '').slice(0, 200),
    phone: (s.phone ?? '').slice(0, 20), place: s.place, website: s.website ?? '',
    point: s.point && { lat: +s.point.lat.toFixed(5), lon: +s.point.lon.toFixed(5), acc: Math.round(s.point.acc ?? 0) },
  };
}

/** Gửi tới máy chủ. Chỉ trả về "nhận" khi máy chủ nói đã nhận đúng mã tín hiệu này. */
export async function send(body, endpoint, { fetch = globalThis.fetch, timeout = 20000 } = {}) {
  if (!endpoint) return { state: 'off' };
  try {
    const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeout) });
    const r = await res.json();
    if (r.ok && r.id === body.id) return { state: 'received', at: r.at };
    return { state: 'refused', why: String(r.why ?? 'Máy chủ không nhận.') };
  } catch { return { state: 'waiting' }; }
}

const KEY = 'blb-sos-cho-gui';
/** Tín hiệu chờ mạng: chỉ giữ một cái, tự xóa sau sáu giờ hoặc ngay khi máy chủ đã nhận. */
export function outbox(store) {
  return {
    put(body) { try { store.setItem(KEY, JSON.stringify(body)); return true; } catch { return false; } },
    get(now = Date.now()) {
      try { const b = JSON.parse(store.getItem(KEY)); if (!b) return null; if (now - b.at > 6 * HOUR) { store.removeItem(KEY); return null; } return b; } catch { return null; }
    },
    clear() { try { store.removeItem(KEY); } catch { /* không lưu được thì cũng không có gì để xóa */ } },
  };
}
