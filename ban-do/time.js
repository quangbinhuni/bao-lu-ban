// Giờ Việt Nam, dùng chung cho mọi chỗ hiện giờ.
import { isEn, t } from './lang.js';
const MINUTE = 60e3; const HOUR = 60 * MINUTE;
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const two = (n) => String(n).padStart(2, '0');
export const vn = (ms) => new Date(ms + 7 * HOUR);
export const clock = (ms) => { const d = vn(ms); return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`; };
export const dayText = (ms) => { const d = vn(ms); return isEn() ? `${d.getUTCDate()} ${MONTH[d.getUTCMonth()]} ${d.getUTCFullYear()}` : `${d.getUTCDate()}/${d.getUTCMonth() + 1}/${d.getUTCFullYear()}`; };
export const moment = (ms) => `${clock(ms)}${t(' ngày ', ', ')}${dayText(ms)}`;
export const when = (ms, now = Date.now()) => (dayText(ms) === dayText(now) ? clock(ms) : moment(ms));
export const ago = (ms, now = Date.now()) => {
  const m = Math.max(0, Math.round((now - ms) / MINUTE)); const h = Math.round(m / 60); const d = Math.round(m / 1440);
  return m < 1 ? t('vừa xong', 'just now') : m < 60 ? t(`${m} phút trước`, `${m} min ago`) : m < 48 * 60 ? t(`${h} giờ trước`, `${h} h ago`) : t(`${d} ngày trước`, `${d} days ago`);
};
