/**
 * Nơi nhận tín hiệu cầu cứu, CHẾ ĐỘ DIỄN TẬP.
 * Chạy bằng Google Apps Script trong tài khoản trường, miễn phí, không cần khóa nào.
 * Thư chỉ gửi về chính hộp thư của tài khoản triển khai. Không có chỗ nào để nhập địa chỉ khác:
 * muốn gửi cho cơ quan thật thì phải sửa mã, sau khi cơ quan đó đồng ý nhận.
 */
var LIMIT_PER_HOUR = 20;
var LIMIT_PER_DAY = 60;
var AREA = { south: 6, north: 23.6, west: 101.8, east: 118 }; // cả nước, gồm Hoàng Sa và Trường Sa

function doGet() {
  return reply_({ ok: true, mode: 'dien-tap' });
}

function doPost(e) {
  var body;
  try {
    if (!e || !e.postData || e.postData.contents.length > 4000) throw new Error();
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return reply_({ ok: false, why: 'Tín hiệu sai dạng.' });
  }
  var s = clean_(body, Date.now());
  if (s.why) return reply_({ ok: false, id: s.id, why: s.why });

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return reply_({ ok: false, id: s.id, why: 'Máy chủ đang bận.' });
  try {
    var cache = CacheService.getScriptCache();
    var before = cache.get('id-' + s.id);
    if (before) return reply_({ ok: true, id: s.id, at: Number(before) });
    var hour = Number(cache.get('hour') || 0);
    var props = PropertiesService.getScriptProperties();
    var today = Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd');
    var day = props.getProperty('day') === today ? Number(props.getProperty('count')) : 0;
    if (hour >= LIMIT_PER_HOUR || day >= LIMIT_PER_DAY || MailApp.getRemainingDailyQuota() < 1) {
      return reply_({ ok: false, id: s.id, why: 'Đã quá số thư diễn tập cho phép.' });
    }
    var now = Date.now();
    MailApp.sendEmail({ to: Session.getEffectiveUser().getEmail(), subject: subject_(s), body: text_(s, now) });
    cache.put('id-' + s.id, String(now), 21600);
    cache.put('hour', String(hour + 1), 3600);
    props.setProperties({ day: today, count: String(day + 1) });
    return reply_({ ok: true, id: s.id, at: now });
  } catch (err) {
    return reply_({ ok: false, id: s.id, why: 'Máy chủ chưa gửi được thư.' });
  } finally {
    lock.releaseLock();
  }
}

/** Chỉ giữ những ô đã biết, đúng kiểu, đúng khoảng. */
function clean_(b, now) {
  if (!b || typeof b !== 'object') return { why: 'Tín hiệu sai dạng.' };
  var id = /^[a-z0-9-]{8,40}$/.test(b.id) ? b.id : null;
  if (!id) return { why: 'Thiếu mã tín hiệu.' };
  var bad = function (why) { return { id: id, why: why }; };
  if (b.website) return bad('Tín hiệu không hợp lệ.'); // ô ẩn, chỉ máy tự động mới điền
  if (b.practice !== true) return bad('Máy chủ này chỉ nhận diễn tập.');
  if (typeof b.at !== 'number' || now - b.at > 6 * 3600e3 || b.at - now > 600e3) return bad('Tín hiệu đã quá cũ hoặc sai giờ.');
  var p = null;
  if (b.point) {
    if (typeof b.point.lat !== 'number' || typeof b.point.lon !== 'number') return bad('Vị trí sai dạng.');
    p = { lat: b.point.lat, lon: b.point.lon, acc: Math.round(Number(b.point.acc) || 0) };
    if (p.lat < AREA.south || p.lat > AREA.north || p.lon < AREA.west || p.lon > AREA.east) return bad('Vị trí ngoài Việt Nam.');
  }
  var where = line_(b.where, 200);
  if (!p && where.length < 6) return bad('Thiếu vị trí.');
  var people = Math.round(Number(b.people));
  if (!(people >= 1 && people <= 500)) return bad('Số người chưa đúng.');
  return {
    id: id, at: b.at, point: p, where: where, people: people, place: line_(b.place, 60),
    phone: String(b.phone || '').replace(/[^\d+]/g, '').slice(0, 14),
    needs: (Array.isArray(b.needs) ? b.needs : []).slice(0, 8).map(function (n) { return line_(n, 40); })
  };
}

// Bỏ xuống dòng và bỏ đường dẫn, để thư không chở được liên kết lạ.
function line_(s, max) {
  return String(s || '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/(https?:|www\.)\S*/gi, '[bỏ liên kết]').trim().slice(0, max);
}

function subject_(s) {
  return '[DIỄN TẬP] Cầu cứu: ' + s.people + ' người, ' + (s.place || 'chưa rõ xã');
}

function text_(s, now) {
  var t = function (ms) { return Utilities.formatDate(new Date(ms), 'Asia/Ho_Chi_Minh', 'HH:mm dd/MM/yyyy'); };
  return [
    'ĐÂY LÀ DIỄN TẬP. Không có người cần cứu thật và không cơ quan nào nhận được thư này.',
    '',
    'Bấm lúc: ' + t(s.at),
    'Máy chủ nhận lúc: ' + t(now),
    'Số người: ' + s.people,
    'Cần giúp: ' + (s.needs.join('; ') || 'không ghi'),
    'Xã: ' + (s.place || 'không ghi'),
    'Chỗ ở: ' + (s.where || 'không ghi'),
    'Tọa độ: ' + (s.point ? s.point.lat.toFixed(5) + ', ' + s.point.lon.toFixed(5) + ' (sai số khoảng ' + s.point.acc + ' m)' : 'không có'),
    s.point ? 'Bản đồ: https://maps.google.com/?q=' + s.point.lat.toFixed(5) + ',' + s.point.lon.toFixed(5) : '',
    'Điện thoại: ' + (s.phone || 'không ghi'),
    'Mã: ' + s.id
  ].join('\n');
}

function reply_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
