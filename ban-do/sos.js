// Soạn tín hiệu cầu cứu và gửi phần thư. Gọi 112 và nhắn tin do chính điện thoại làm, không qua máy chủ.
import { fold } from './places.js';
import { t } from './lang.js';

const HOUR = 3600e3;
/**
 * Nút cầu cứu chỉ hiện khi máy đã đo được vị trí và xã ở đó đang ở mức Nguy hiểm trở lên.
 * was: nút đang hiện. Khi mất số liệu thì giữ nút, chỉ cất đi khi có số liệu đủ và mức đã hạ.
 */
export const showSos = (was, located, overall) => Boolean(located) && ((overall?.level ?? 0) >= 2 || (Boolean(was) && (overall?.level == null || overall.gaps.length > 0 || Boolean(overall.blank))));
/** Tin gửi đi luôn viết bằng tiếng Việt vì người nhận là người địa phương; bản tiếng Anh chỉ để người bấm hiểu. */
export const NEEDS = ['Nước vào nhà', 'Cần lên chỗ cao', 'Có người già, trẻ nhỏ', 'Có người bị thương', 'Hết nước uống, thức ăn', 'Sạt lở, nhà sập'];
const NEEDS_EN = ['Water in the house', 'Need higher ground', 'Older people or small children', 'Someone is injured', 'Out of drinking water or food', 'Landslide or collapsed house'];
export const needName = (n) => t(n, NEEDS_EN[NEEDS.indexOf(n)] ?? n);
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

/** Nghĩa của tin nhắn bằng tiếng Anh, chỉ để hiện trên màn hình. */
export function smsMeaning(s) {
  return [
    s.practice ? 'DRILL, NOT REAL.' : 'NEED RESCUE.', s.point ? `Coordinates ${coords(s.point)}${s.point.acc ? ` (within ${Math.round(s.point.acc)} m)` : ''}.` : '', s.where ? `Address: ${s.where}.` : '', s.place ? `Near ${s.place}.` : '',
    `${s.people} ${s.people === 1 ? 'person' : 'people'}.`, s.needs.length ? `${s.needs.map((n) => NEEDS_EN[NEEDS.indexOf(n)] ?? n).join('; ')}.` : '', s.phone ? `Call back: ${s.phone}.` : '', `At ${clock(s.at)}.`,
  ].filter(Boolean).join(' ');
}

const APPLE = /iP(hone|ad|od)/;
export function smsLink(text, to = '', ua = globalThis.navigator?.userAgent ?? '') {
  return `sms:${to.replace(/[^\d+]/g, '')}${APPLE.test(ua) ? '&' : '?'}body=${encodeURIComponent(text)}`;
}

export function problems(s) {
  const out = [];
  if (!s.point && fold(s.where ?? '').length < 6) out.push(t('Cần vị trí: bấm lấy vị trí, hoặc ghi chỗ ở (thôn, xã, gần đâu).', 'A location is needed: get your location, or write where you are (village, commune, landmark).'));
  if (s.phone && !/^\+?\d{9,12}$/.test(s.phone.replace(/[\s.]/g, ''))) out.push(t('Số điện thoại chưa đúng.', 'Check the phone number.'));
  if (!(s.people >= 1 && s.people <= 500)) out.push(t('Số người từ 1 đến 500.', 'Enter 1 to 500 people.'));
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
    return { state: 'refused', why: String(r.why ?? t('Máy chủ không nhận.', 'The server did not accept it.')) };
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
