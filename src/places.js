// The 34 provinces and cities in use since July 2025.
// COAST is ordered north to south, because bulletins write "từ Hà Tĩnh đến Đắk Lắk".
export const COAST = [
  'Quảng Ninh', 'Hải Phòng', 'Hưng Yên', 'Ninh Bình', 'Thanh Hóa', 'Nghệ An', 'Hà Tĩnh',
  'Quảng Trị', 'Huế', 'Đà Nẵng', 'Quảng Ngãi', 'Gia Lai', 'Đắk Lắk', 'Khánh Hòa', 'Lâm Đồng',
];
export const PROVINCES = [
  ...COAST, 'Hà Nội', 'Cao Bằng', 'Lạng Sơn', 'Lai Châu', 'Điện Biên', 'Sơn La', 'Lào Cai',
  'Thái Nguyên', 'Tuyên Quang', 'Phú Thọ', 'Bắc Ninh', 'Hồ Chí Minh', 'Đồng Nai', 'Tây Ninh',
  'Cần Thơ', 'Vĩnh Long', 'Đồng Tháp', 'Cà Mau', 'An Giang',
];

const TONE = {
  oà: 'òa', oá: 'óa', oả: 'ỏa', oã: 'õa', oạ: 'ọa', oè: 'òe', oé: 'óe', oẻ: 'ỏe', oẽ: 'õe', oẹ: 'ọe',
  uỳ: 'ùy', uý: 'úy', uỷ: 'ủy', uỹ: 'ũy', uỵ: 'ụy',
};

// One spelling for text that bulletins write two ways: "luỹ" and "lũy", "Hoà" and "Hòa".
export function normalise(text) {
  return text
    .normalize('NFC')
    .replace(/[\u00a0\t]/g, ' ')
    .replace(/[–—]/g, '-')
    .replace(/(?<![qQ])(oà|oá|oả|oã|oạ|oè|oé|oẻ|oẽ|oẹ|uỳ|uý|uỷ|uỹ|uỵ)(?!\p{L})/gu, (m) => TONE[m])
    .replace(/Đăk Lăk/g, 'Đắk Lắk');
}

const fold = (s) => normalise(s).toLocaleLowerCase('vi');

export function has(text, name) {
  const t = fold(text);
  const n = fold(name);
  for (let i = t.indexOf(n); i >= 0; i = t.indexOf(n, i + 1)) {
    const before = t[i - 1] ?? ' ';
    const after = t[i + n.length] ?? ' ';
    if (!/[\p{L}\d]/u.test(before) && !/[\p{L}\d]/u.test(after)) return true;
  }
  return false;
}

const inOrder = (text) => PROVINCES
  .filter((p) => has(text, p))
  .sort((a, b) => fold(text).indexOf(fold(a)) - fold(text).indexOf(fold(b)));

// Reads "Quảng Trị, Quảng Ngãi đến Đắk Lắk" as a list of provinces, with the range filled in.
export function readProvinces(text) {
  const out = [];
  for (const part of text.split(/,|\s+và\s+/iu)) {
    const found = inOrder(part);
    const range = /\s(đến|tới)\s/iu.test(` ${part} `) && found.length === 2;
    const a = COAST.indexOf(found[0]);
    const b = COAST.indexOf(found[1]);
    if (range && a >= 0 && b > a) out.push(...COAST.slice(a, b + 1));
    else out.push(...found);
  }
  return [...new Set(out)];
}
