// Giờ Việt Nam, dùng chung cho mọi chỗ hiện giờ.
const MINUTE = 60e3; const HOUR = 60 * MINUTE;
const two = (n) => String(n).padStart(2, '0');
export const vn = (ms) => new Date(ms + 7 * HOUR);
export const clock = (ms) => { const t = vn(ms); return `${two(t.getUTCHours())}:${two(t.getUTCMinutes())}`; };
export const dayText = (ms) => { const t = vn(ms); return `${t.getUTCDate()}/${t.getUTCMonth() + 1}/${t.getUTCFullYear()}`; };
export const when = (ms, now = Date.now()) => (dayText(ms) === dayText(now) ? clock(ms) : `${clock(ms)} ngày ${dayText(ms)}`);
export const ago = (ms, now = Date.now()) => { const m = Math.max(0, Math.round((now - ms) / MINUTE)); return m < 1 ? 'vừa xong' : m < 60 ? `${m} phút trước` : m < 48 * 60 ? `${Math.round(m / 60)} giờ trước` : `${Math.round(m / 1440)} ngày trước`; };
