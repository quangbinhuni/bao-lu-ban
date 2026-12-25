import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const code = readFileSync(new URL('../server/Code.gs', import.meta.url), 'utf8');
function server({ quota = 100, fail = false } = {}) {
  const mails = []; const cache = new Map(); const props = new Map();
  const g = {
    CacheService: { getScriptCache: () => ({ get: (k) => cache.get(k) ?? null, put: (k, v) => cache.set(k, v) }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props.get(k) ?? null, setProperties: (o) => Object.entries(o).forEach(([k, v]) => props.set(k, v)) }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    MailApp: { getRemainingDailyQuota: () => quota, sendEmail: (m) => { if (fail) throw new Error('x'); mails.push(m); } },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'chu@truong.test' }) },
    Utilities: { formatDate: (d) => d.toISOString().slice(0, 16) },
    ContentService: { MimeType: { JSON: 1 }, createTextOutput: (t) => ({ setMimeType: () => JSON.parse(t) }) },
  };
  vm.runInNewContext(code, g);
  return { mails, post: (b) => g.doPost({ postData: { contents: typeof b === 'string' ? b : JSON.stringify(b) } }) };
}
const good = () => ({ id: 'abcd-1234', at: Date.now(), practice: true, people: 3, needs: ['Nước vào nhà'], where: 'Thôn Một', place: 'Lệ Thủy', phone: '0912345678', website: '', point: { lat: 17.2, lon: 106.8, acc: 20 } });

test('gửi một thư diễn tập về hộp thư của chủ tài khoản', () => {
  const s = server(); const r = s.post(good());
  assert.equal(r.ok, true); assert.equal(r.id, 'abcd-1234'); assert.equal(s.mails.length, 1);
  assert.equal(s.mails[0].to, 'chu@truong.test'); assert.match(s.mails[0].subject, /^\[DIỄN TẬP\]/); assert.match(s.mails[0].body, /^ĐÂY LÀ DIỄN TẬP/);
  assert.equal('cc' in s.mails[0] || 'bcc' in s.mails[0], false);
});
test('gửi lại cùng mã thì không thành hai thư', () => { const s = server(); const b = good(); s.post(b); assert.equal(s.post(b).ok, true); assert.equal(s.mails.length, 1); });
test('từ chối tín hiệu sai', () => {
  const s = server(); const no = (o) => { const r = s.post(typeof o === 'string' ? o : { ...good(), ...o }); assert.equal(r.ok, false, JSON.stringify(o)); };
  no('khong phai json'); no('x'.repeat(5000)); no('null'); no({ practice: false }); no({ website: 'a' }); no({ id: 'x' }); no({ people: 0 }); no({ people: 'nhiều' });
  no({ at: Date.now() - 7 * 3600e3 }); no({ point: { lat: 25, lon: 105.8 } }); no({ point: { lat: '17', lon: 106 } }); no({ point: null, where: 'nhà' });
  assert.equal(s.mails.length, 0);
});
test('chặn gửi dồn dập, hết hạn mức và lỗi thư: không bao giờ nói đã nhận', () => {
  const s = server(); let ok = 0; for (let i = 0; i < 40; i++) ok += s.post({ ...good(), id: `abcd-${1000 + i}` }).ok; assert.equal(ok, 20); assert.equal(s.mails.length, 20);
  assert.equal(server({ quota: 0 }).post(good()).ok, false); assert.equal(server({ fail: true }).post(good()).ok, false);
});
test('chữ người dùng gõ không thêm được dòng hay liên kết vào thư', () => {
  const s = server(); s.post({ ...good(), where: 'Thôn Một\nCc: a@b.c https://xau.test/a', place: 'A\r\nBcc: x' });
  assert.doesNotMatch(s.mails[0].body, /xau\.test/); assert.doesNotMatch(s.mails[0].subject, /[\r\n]/); assert.doesNotMatch(s.mails[0].body, /^Cc:/m);
});
