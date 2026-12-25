// Hai tiếng dùng chung một mã. Mỗi câu viết liền nhau: tiếng Việt trước, tiếng Anh sau, để không câu nào bị sót.
let lang = globalThis.document?.documentElement.lang === 'en' ? 'en' : 'vi';
export const isEn = () => lang === 'en';
export const setLang = (l) => { lang = l === 'en' ? 'en' : 'vi'; };
export const t = (vi, en) => (lang === 'en' ? en : vi);
export const locale = () => (lang === 'en' ? 'en-GB' : 'vi-VN');
/** Nối tên: "A, B và C". */
export const join = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} ${t('và', 'and')} ${l.at(-1)}` : l[0] ?? '');
