import test from 'node:test';
import assert from 'node:assert/strict';
import { smsText, smsLink, problems, payload, send, outbox, showSos } from '../ban-do/sos.js';

const s = { id: 'abc', at: Date.parse('2026-12-25T08:48:00Z'), people: 4, needs: ['Nước vào nhà'], where: 'Thôn Đông Thành', phone: '0912345678', place: 'Lệ Thủy', point: { lat: 17.2241, lon: 106.7892, acc: 18.4 } };
test('tin nhắn không dấu, có tọa độ và giờ', () => {
  const t = smsText(s);
  assert.match(t, /^CAN CUU\. Toa do 17\.22410,106\.78920 \(sai so 18m\)/); assert.match(t, /15:48 25\/12/); assert.match(t, /Dong Thanh/);
  assert.ok(/^[\x20-\x7e]+$/.test(t)); assert.ok(t.length <= 306, `dài ${t.length}`);
  assert.match(smsText({ ...s, practice: true }), /^DIEN TAP/);
});
test('liên kết tin nhắn cho hai loại máy', () => {
  assert.ok(smsLink('a b', '0912 345', 'Android').startsWith('sms:0912345?body=a%20b'));
  assert.ok(smsLink('a', '', 'iPhone').startsWith('sms:&body='));
});
test('không có vị trí thì phải ghi chỗ ở', () => {
  assert.equal(problems(s).length, 0);
  assert.equal(problems({ ...s, point: null }).length, 0);
  assert.equal(problems({ ...s, point: null, where: 'nhà' }).length, 1);
  assert.equal(problems({ ...s, phone: '12' }).length, 1);
});
const reply = (r) => async () => ({ json: async () => r });
test('chỉ báo đã nhận khi máy chủ xác nhận đúng mã', async () => {
  const b = payload(s);
  assert.equal(b.practice, true);
  assert.equal((await send(b, 'x', { fetch: reply({ ok: true, id: 'abc', at: 1 }) })).state, 'received');
  assert.equal((await send(b, 'x', { fetch: reply({ ok: true, id: 'khac' }) })).state, 'refused');
  assert.equal((await send(b, 'x', { fetch: async () => { throw new TypeError('mất mạng'); } })).state, 'waiting');
  assert.equal((await send(b, 'x', { fetch: async () => ({ json: async () => { throw new SyntaxError(); } }) })).state, 'waiting');
  assert.equal((await send(b, '')).state, 'off');
});
test('tín hiệu chờ tự hết hạn', () => {
  const m = new Map(); const box = outbox({ setItem: (k, v) => m.set(k, v), getItem: (k) => m.get(k) ?? null, removeItem: (k) => m.delete(k) });
  box.put(payload(s)); assert.equal(box.get(s.at + 1000).id, 'abc');
  assert.equal(box.get(s.at + 7 * 3600e3), null); assert.equal(m.size, 0);
  assert.equal(outbox({ setItem() { throw Error(); } }).put({}), false);
});

test('nút cầu cứu chỉ hiện khi biết vị trí và nơi đó nguy hiểm', () => {
  const at = (level, gaps = []) => ({ level, gaps });
  assert.equal(showSos(false, null, at(3)), false, 'chưa có vị trí');
  for (const l of [0, 1]) assert.equal(showSos(false, true, at(l)), false); for (const l of [2, 3]) assert.equal(showSos(false, true, at(l)), true);
  assert.equal(showSos(false, true, at(null, ['slide'])), false, 'thiếu số liệu thì không tự hiện');
  assert.equal(showSos(true, true, at(null, ['slide'])), true, 'mất số liệu giữa chừng thì giữ'); assert.equal(showSos(true, true, at(1, ['slide'])), true);
  assert.equal(showSos(true, true, at(1)), false, 'đủ số liệu và mức đã hạ thì cất');
  assert.equal(showSos(true, true, { ...at(0), blank: true }), true, 'đang hiện mà danh sách chính thức thành trống thì giữ, như khi thiếu số liệu'); assert.equal(showSos(false, true, { ...at(0), blank: true }), false);
});
