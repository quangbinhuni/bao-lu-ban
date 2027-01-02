// Viết ra năm trang tĩnh từ một mẫu chung, để hai tiếng luôn khớp nhau: node tools/pages.mjs
//   index.html      địa chỉ chính, tự chọn tiếng trước khi hiện
//   vi/  en/        mỗi tiếng một địa chỉ riêng cho người gửi liên kết và máy tìm kiếm
//   ban-tin/  bulletin/   phần đọc bản tin
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TEXT } from '../ban-tin/text.js';

const ROOT = new URL('../', import.meta.url); const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
export const SITE = 'https://quangbinhuni.github.io/bao-lu-ban/';
const NAME = 'Cảnh Báo Thiên Tai Bão Lũ';

/** Chọn tiếng: lựa chọn đã lưu, rồi tới múi giờ của máy. Không đọc được múi giờ thì dùng tiếng Việt.
 *  Nhiều máy Windows ở Việt Nam đặt vùng khác nên báo Asia/Bangkok; khi đó xem thêm trình duyệt có dùng tiếng Việt không. */
export function pickLang(saved, zone, languages) {
  if (saved === 'vi' || saved === 'en') return saved;
  if (!zone || zone === 'Asia/Ho_Chi_Minh' || zone === 'Asia/Saigon') return 'vi';
  if (zone === 'Asia/Bangkok' && /(^|,)vi\b/i.test(String(languages || ''))) return 'vi';
  return 'en';
}
const squeeze = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\n\s*/g, '\n').replace(/\n+/g, '\n').trim();
const css = (p) => squeeze(read(p)).replace(/\n/g, '');

const HAZARDS = [['slide', 'Lũ quét, sạt lở', 'Flash floods, landslides'], ['river', 'Lũ sông', 'River floods'], ['rain', 'Mưa', 'Rain'], ['wind', 'Gió mạnh', 'Strong wind'], ['sea', 'Sóng biển', 'Waves'], ['storm', 'Bão', 'Storms'], ['quake', 'Động đất', 'Earthquakes']];
const TITLE = { vi: `${NAME}: bản đồ tình hình từng xã trên cả nước`, en: 'Vietnam flood, storm and landslide warning map by commune' };
const ABOUT = {
  vi: 'Bản đồ mức nguy hiểm lũ quét, sạt lở, lũ sông, mưa, gió, bão, động đất ở từng xã của Việt Nam, gồm Hoàng Sa và Trường Sa, có ảnh vệ tinh và cách cầu cứu. Công cụ tham khảo, không thay thông báo chính thức.',
  en: 'Live map of flash floods, landslides, river floods, rain, wind, storms and earthquakes for every commune in Vietnam, with satellite images and an SOS guide. A reference tool; it does not replace official warnings.',
};

const ICON = {
  map: '<path d="M12 21s7-7.2 7-12a7 7 0 0 0-14 0c0 4.8 7 12 7 12Z"/><circle cx="12" cy="9" r="2.5"/>',
  alerts: '<path d="M12 3.5 21 19.5H3Z"/><path d="M12 10v4M12 16.8v.01"/>',
  saved: '<path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4.2L6 20V5a1 1 0 0 1 1-1Z"/>',
  ready: '<path d="M5 9.5h14l1 10.5H4Z"/><path d="M8.5 9.5V7a3.5 3.5 0 0 1 7 0v2.5M12 12.8v4M10 14.8h4"/>',
  gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  layers: '<path d="m12 3.5 8.5 4.5L12 12.5 3.5 8Z"/><path d="m4 12.5 8 4.2 8-4.2M4 16.5l8 4.2 8-4.2"/>',
  locate: '<path d="m20.5 3.5-7 17-2.8-7.2-7.2-2.8Z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>', down: '<path d="m7 10 5 5 5-5"/>', search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
};
const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
/** Đồ trong túi khẩn cấp và ba tờ hướng dẫn. Soạn theo hướng dẫn của UNICEF Việt Nam, Cục Quản lý đê điều và Phòng, chống thiên tai, Ready.gov. */
const KIT = [
  ['water', 'Nước uống cho ba ngày', 'Drinking water for three days'], ['food', 'Đồ ăn khô, mở ra là ăn được', 'Dry food that needs no cooking'],
  ['light', 'Đèn pin, pin dự phòng đã sạc', 'Torch and a charged power bank'], ['medicine', 'Thuốc đang dùng, bông băng', 'Daily medicine and bandages'],
  ['papers', 'Giấy tờ, tiền mặt bọc ni lông', 'Papers and cash in a plastic bag'], ['whistle', 'Còi để gọi người tới cứu', 'Whistle to call for help'],
  ['raincoat', 'Áo mưa, áo phao, dây', 'Raincoat, life jacket, rope'], ['phones', 'Số điện thoại người thân ghi ra giấy', 'Family phone numbers on paper'],
];
const GUIDES = [
  ['Khi nước lên', 'When water rises', [
    ['Lên tầng cao hoặc chỗ cao ngay, đừng chờ nước vào nhà.', 'Go upstairs or to high ground at once. Do not wait for water to enter.'],
    ['Không lội, không đi xe qua nước chảy, ngầm, tràn. Nước chảy xiết sâu khoảng 15 cm đã có thể xô ngã người lớn.', 'Do not walk or drive through moving water. About 15 cm of fast-moving water can knock an adult down.'],
    ['Ngắt cầu dao nếu chỗ đứng còn khô. Tay ướt hoặc đang đứng trong nước thì không chạm vào điện.', 'Switch off the mains only if you are standing somewhere dry. Never touch electrics with wet hands or while in water.'],
    ['Không trốn lên gác mái kín, vì nước dâng sẽ không có lối ra.', 'Do not climb into a closed attic. Rising water can trap you there.'],
    ['Không vớt củi, không bắt cá khi nước đang lên.', 'Do not collect driftwood or fish while water is rising.'],
  ]],
  ['Khi đất có dấu hiệu sạt', 'Signs of a landslide', [
    ['Dấu hiệu: nước suối đang trong hóa đục, có tiếng đất đá va nhau, tiếng cây gãy, tiếng lạ trong lòng đất.', 'Signs: clear streams turning muddy, rocks knocking together, trees cracking, odd sounds from the ground.'],
    ['Rời đi ngay, chạy sang ngang, tránh hướng đất đổ xuống. Đừng quay lại lấy đồ.', 'Leave at once. Move sideways, out of the path of the slide. Do not go back for belongings.'],
    ['Gọi to cho cả xóm, rồi báo trưởng thôn và xã.', 'Shout to warn neighbours, then tell the village head and the commune.'],
    ['Mưa to nhiều ngày thì ban đêm nên ngủ nhờ chỗ xa sườn dốc, khe suối.', 'After days of heavy rain, sleep away from steep slopes and stream beds.'],
    ['Chỉ về nhà khi xã báo đã an toàn.', 'Return only when the commune says it is safe.'],
  ]],
  ['Mất điện, mất mạng', 'No power, no internet', [
    ['Bật tiết kiệm pin, giảm sáng màn hình, tắt ứng dụng không dùng.', 'Turn on battery saver, dim the screen and close unused apps.'],
    ['Mất mạng vẫn gọi 112 và nhắn tin được nếu còn sóng điện thoại.', 'Without internet you can still call 112 and send texts if there is phone signal.'],
    ['Hẹn giờ mở máy, mỗi lần vài phút, báo cho người thân biết giờ đó.', 'Switch the phone on for a few minutes at set times, and tell family when.'],
    ['Nghe loa của xã hoặc đài bằng radio dùng pin.', 'Listen to the commune loudspeakers or a battery radio.'],
    ['Không chạy máy phát điện trong nhà, vì khói gây ngạt.', 'Never run a generator indoors. The fumes can kill.'],
    ['Nước chưa xử lý phải đun sôi ít nhất ba phút rồi mới uống.', 'Boil untreated water for at least three minutes before drinking.'],
  ]],
];

function body(l, root) {
  const T = (vi, en) => (l === 'en' ? en : vi); const other = l === 'en' ? 'vi' : 'en';
  const close = `<button class="close" type="button" aria-label="${T('Đóng', 'Close')}">${icon('close')}</button>`;
  const zoom = (id) => `<div class="zoom"><button id="${id}-in" type="button" aria-label="${T('Phóng to', 'Zoom in')}">${icon('plus')}</button><button id="${id}-out" type="button" aria-label="${T('Thu nhỏ', 'Zoom out')}">${icon('minus')}</button></div>`;
  const wait = T('Đang lấy số liệu.', 'Loading data.');
  const swap = (id, cls) => `<a${id ? ` id="${id}"` : ''} class="lang ${cls}" href="${other}/" hreflang="${other}" lang="${other}">${T('English', 'Tiếng Việt')}</a>`;
  const gear = (cls) => `<button type="button" class="gear ${cls}" aria-haspopup="dialog" aria-label="${T('Cài đặt và nguồn số liệu', 'Settings and data sources')}">${icon('gear')}</button>`;
  const motto = T('Công cụ tham khảo, không thay thông báo chính thức.', 'A reference tool. Not an official warning service.');
  const tab = (k, vi, en) => `<button type="button" data-go="${k}"${k === 'map' ? ' aria-current="page"' : ''}>${icon(k)}<span>${T(vi, en)}</span>${k === 'alerts' ? '<i id="alert-count" hidden></i>' : ''}</button>`;
  return `<p id="notice" class="notice" role="status" hidden></p>
<section id="country" class="stage" aria-labelledby="now">
<canvas id="sky" tabindex="0" role="img" aria-label="${T('Bản đồ Việt Nam tô màu theo tình hình lúc này. Danh sách bằng chữ ở mục Cảnh báo.', 'Map of Vietnam coloured by the current danger level. The same list is written out under Alerts.')}"></canvas>
<div class="top">
<div id="headline" class="glass">
<p class="over"><b lang="vi">${NAME}</b>${swap('', 'mini')}</p>
<h1 id="now" role="status">${T('Đang xem tình hình cả nước', 'Checking all of Vietnam')}</h1>
<p id="now-sub">${wait}</p>
</div>
<p id="sky-tape" class="tape" role="status" hidden></p>
</div>
<div id="tools">
${gear('glass')}
<div class="glass capsule"><button id="layers-open" type="button" aria-expanded="false" aria-controls="layers-box" aria-label="${T('Chọn lớp bản đồ', 'Choose a map layer')}">${icon('layers')}</button><button id="map-locate" type="button" aria-label="${T('Tới vị trí của tôi', 'Go to my location')}">${icon('locate')}</button></div>
${zoom('sky').replace('class="zoom"', 'class="glass capsule"')}
</div>
</section>
<div id="layers-box">
<div class="head"><h2>${T('Lớp bản đồ', 'Map layers')}</h2>${close}</div>
<div id="layers" class="tiles" role="group" aria-label="${T('Lớp bản đồ', 'Map layer')}"></div>
<ul id="legend-now" class="keys"><li><i class="k0"></i>${T('Chưa thấy nguy hiểm', 'No danger seen')}</li><li><i class="k1">!</i>${T('Chú ý', 'Caution')}</li><li><i class="k2">!!</i>${T('Nguy hiểm', 'Dangerous')}</li><li><i class="k3">!!!</i>${T('Rất nguy hiểm', 'Very dangerous')}</li><li><i class="kx"></i>${T('Chưa đủ số liệu', 'Not enough data')}</li></ul>
<div id="sky-box" hidden>
<div id="sky-kinds" class="seg" role="group" aria-label="${T('Loại ảnh vệ tinh', 'Satellite image type')}"></div>
<div class="row"><button id="sky-play" type="button" class="plain">${T('Xem mây ba giờ qua', 'Play the past three hours')}</button></div>
<p id="sky-help" class="small"></p>
</div>
<div id="prone-box" hidden>
<ul class="keys"><li><i class="q3"></i>${T('Lũ mười năm một lần có thể tới', 'A once-in-ten-years flood can reach')}</li><li><i class="q2"></i>${T('Chỉ lũ rất lớn, hiếm gặp mới tới', 'Only a very large, rare flood')}</li><li><i class="q1"></i>${T('Đất thấp sát sông suối', 'Low ground beside water')}</li></ul>
<p class="small">${T('Phóng to rồi chạm vào chỗ mình ở để đọc. Màu càng đậm, nước càng sâu. Bản đồ tô rộng để khỏi sót, chưa tính đê, cống và nước biển dâng. Chỗ không tô màu vẫn có thể ngập.', 'Zoom in and tap where you live. Darker means deeper. The map errs on the wide side and ignores dykes, drains and storm surge. Places without colour can still flood.')}</p>
</div>
<div id="fire-box" hidden>
<ul class="keys"><li><i class="h1"></i>${T('Lượt bay mới nhất', 'Latest pass')}</li><li><i class="h2"></i>${T('Các lượt trước, từ hôm qua', 'Earlier passes, since yesterday')}</li></ul>
<h3 id="fire-h" role="status"></h3>
<p id="fire-note" class="small"></p>
<div id="fire-top"></div>
<p class="small">${T('Chạm vào một chấm để xem giờ thấy, xã và nền đất. Chấm càng to, nhiệt càng mạnh. Chỗ nóng có thể là cháy rừng, đốt nương, đốt rơm rạ hoặc nhà máy. Đây là số liệu vệ tinh của NASA, không phải cảnh báo cháy rừng.', 'Tap a dot for the time, commune and land cover. Bigger dots are hotter. Heat can come from forest fires, field burning or factories. This is NASA satellite data, not a forest fire warning.')}</p>
</div>
<p id="tap-now" class="small">${T('Chạm vào một tỉnh hay một đảo để đọc tin. Dấu hình thoi là cảnh báo chính thức, dấu tròn là ước tính của ứng dụng.', 'Tap a province or an island for details. A diamond is an official warning; a circle is an estimate by this app.')}</p>
</div>

<nav id="tabs" class="glass" aria-label="${T('Các mục', 'Sections')}">${tab('map', 'Bản đồ', 'Map')}${tab('alerts', 'Cảnh báo', 'Alerts')}${tab('saved', 'Đã lưu', 'Saved')}${tab('ready', 'Chuẩn bị', 'Prepare')}</nav>

<main id="panel">
<header class="brand"><div><b class="name" lang="vi">${NAME}</b><p class="motto">${motto}</p></div>${swap('', 'chip')}${gear('round')}</header>

<div class="view" data-view="map">
<button id="grab" type="button" aria-label="${T('Kéo lên để xem chi tiết', 'Show details')}"><i></i></button>
<div id="invite" class="invite" role="status"><p>${T('Bật vị trí để xem đúng nơi mình và có nút cầu cứu khi nguy hiểm.', 'Turn on location to see your area, with an SOS button when it is in danger.')}</p><button type="button">${T('Dùng vị trí', 'Use location')}</button></div>
<section id="top" class="card" data-level="wait" aria-labelledby="status-for">
<div id="gauge" role="img" aria-label="${T('Thước mức nguy hiểm', 'Danger gauge')}"></div>
<div class="status" aria-live="polite">
<h2><button id="place" type="button" aria-haspopup="dialog"><span class="sr">${T('Đổi nơi xem, đang là ', 'Change place, now ')}</span><span id="status-for">${T('Phường Đồng Hới, Quảng Trị', 'Đồng Hới Ward, Quảng Trị')}</span>${icon('down')}</button></h2>
<p id="title" class="big">${T('Đang lấy số liệu', 'Loading data')}</p>
<p id="cause"></p>
<p id="advice"></p>
<p id="stamp"></p>
</div>
</section>
<p class="small only-phone">${motto}</p>
<div class="row"><button type="button" id="favorite-toggle" class="plain" aria-pressed="false">${T('Lưu nơi này', 'Save this place')}</button><button type="button" id="place-other" class="plain">${T('Chọn nơi khác', 'Choose another place')}</button></div>
<section aria-labelledby="h-risk">
<h2 id="h-risk">${T('Từng loại thiên tai ở nơi này', 'Each hazard here')}</h2>
<div id="risks" class="group">${HAZARDS.map(([k, vi, en]) => `<details data-k="${k}"><summary><span class="steps" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="what"><b>${T(vi, en)}</b><span>${wait}</span></span><strong class="word wx">${T('Đang lấy', 'Loading')}</strong></summary></details>`).join('')}</div>
<p id="far-note" class="small" hidden>${T('Lũ quét, sạt lở núi và lũ sông không xét ở quần đảo này. Mưa, gió, sóng lấy ở nơi xấu nhất trong các đảo chính.', 'Flash floods, landslides and river floods do not apply to this archipelago. Rain, wind and waves are the worst found among its main islands.')}</p>
<div id="low" class="group pad" hidden><p id="low-text"></p><button id="low-go" type="button" class="plain">${T('Xem vùng dễ ngập', 'See flood-prone areas')}</button></div>
<p class="small">${T('Bốn mức này do ứng dụng tự xếp để dễ nhìn, không phải cấp độ rủi ro thiên tai Nhà nước công bố. Khi khác nhau, hãy theo bản tin chính thức và xã.', 'These four levels are this app\'s own, made to be easy to read. They are not Vietnam\'s official disaster risk levels. If they differ, follow the official bulletin and local authorities.')}</p>
</section>
<section id="flood" aria-labelledby="h-map">
<h2 id="h-map">${T('Nước dâng tới đâu', 'How far water could rise')}</h2>
<p id="map-note" class="small">${T('Mô phỏng từ địa hình và lượng nước sông.', 'Simulated from terrain and river flow.')}</p>
<div id="areas" class="seg" role="group" aria-label="${T('Vùng trên bản đồ', 'Map area')}"></div>
<div id="modes" class="seg" role="group" aria-label="${T('Kiểu bản đồ', 'Map mode')}"></div>
<div id="map" class="map">
<p id="tape" class="tape">${T('Đang mở bản đồ', 'Opening the map')}</p>
<canvas id="canvas" tabindex="0" role="img" aria-label="${T('Bản đồ vùng nước', 'Map of flooded areas')}"></canvas>
${zoom('zoom')}
</div>
<div id="controls"></div>
<p id="readout" class="readout" role="status"></p>
<button id="drill" type="button" class="plain" hidden>${T('Tập cầu cứu (diễn tập)', 'Practise calling for help (drill)')}</button>
<ul id="legend" class="legend"></ul>
<p id="map-source" class="small"></p>
</section>
</div>

<div class="view" data-view="alerts">
<h1>${T('Cảnh báo', 'Alerts')}</h1>
<div id="scope" class="seg" role="group" aria-label="${T('Phạm vi', 'Area')}"></div>
<section id="scope-all" aria-labelledby="hot-title">
<h2 id="hot-title">${T('Các nơi cần để ý', 'Places to watch')}</h2>
<p class="kinds"><span><i class="mk official"></i>${T('Tin chính thức', 'Official warning')}</span><span><i class="mk"></i>${T('Ứng dụng ước tính', 'Estimate by this app')}</span></p>
<div id="hots" class="group"><p>${wait}</p></div>
<p class="small">${T('Cảnh báo lũ quét, sạt lở có đủ mọi xã trong bản tin. Mưa, gió, nước sông chỉ đọc ở khoảng tám mươi nơi trải đều cả nước, nên nơi không có tên ở đây chưa chắc đã an toàn.', 'Flash flood and landslide warnings include every commune in the official list. Rain, wind and rivers are read at only about eighty points across the country, so a place not named here is not proven safe.')}</p>
</section>
<section id="scope-mine" aria-labelledby="mine-title" hidden>
<h2 id="mine-title">${T('Nơi đang xem và nơi đã lưu', 'This place and saved places')}</h2>
<div id="mine"></div>
</section>
<section aria-labelledby="h-news">
<h2 id="h-news">${T('Đọc và kiểm bản tin', 'Read and check a bulletin')}</h2>
<div class="group pad">
<p>${T('Dán bản tin lũ quét, sạt lở vào để tách ra từng xã, soạn tin nhắn ngắn và soát lại cấp, giờ, tên xã trước khi chuyển cho bà con.', 'Paste an official flash flood or landslide bulletin. The reader finds each commune, drafts a short message, and checks the level, time and place before anyone passes it on.')}</p>
<a class="plain" href="${T('ban-tin/', 'bulletin/')}">${T('Mở phần đọc bản tin', 'Open the bulletin reader')}</a>
</div>
<p class="small">${T('Tin chính thức: <a href="https://nchmf.gov.vn/">Trung tâm Dự báo khí tượng thủy văn quốc gia</a> và <a href="https://luquetsatlo.nchmf.gov.vn/">hệ thống cảnh báo lũ quét, sạt lở</a>.', 'Official information, in Vietnamese: <a href="https://nchmf.gov.vn/">National Center for Hydro-Meteorological Forecasting</a> and its <a href="https://luquetsatlo.nchmf.gov.vn/">flash flood and landslide warning system</a>.')}</p>
</section>
</div>

<div class="view" data-view="saved">
<h1 id="h-favorites">${T('Nơi đã lưu', 'Saved places')}</h1>
<p id="favorite-empty" class="small">${T('Lưu nhà mình, nhà bố mẹ, trường của con để xem tất cả ở một chỗ. Danh sách chỉ nằm trên máy này.', 'Save your home, family or hotel to see them all in one place. The list stays on this device.')}</p>
<ul id="favorite-list" class="favorite-list" aria-labelledby="h-favorites"></ul>
<button type="button" id="favorite-add" class="wide second">${T('Thêm một nơi', 'Add a place')}</button>
</div>

<div class="view" data-view="ready">
<h1>${T('Chuẩn bị', 'Be prepared')}</h1>
<p class="help">${T('Cần cứu nạn: <a href="tel:112">gọi 112</a>, miễn phí, suốt ngày đêm. Nút cầu cứu chỉ hiện khi máy biết vị trí và nơi đó đang nguy hiểm.', 'Need rescue in Vietnam: <a href="tel:112">call 112</a>, free, day and night. The SOS button appears only when your phone knows where you are and that place is in danger.')}</p>
<p id="kept" class="small" role="status"></p>
<section aria-labelledby="h-kit">
<h2 id="h-kit">${T('Túi khẩn cấp', 'Emergency bag')}</h2>
<p id="kit-count" class="small" role="status"></p>
<div id="kit" class="group">${KIT.map(([k, vi, en]) => `<label class="tick"><input type="checkbox" value="${k}"><span>${T(vi, en)}</span></label>`).join('')}</div>
</section>
<section aria-labelledby="h-guide">
<h2 id="h-guide">${T('Nên làm gì', 'What to do')}</h2>
<div class="group guides">${GUIDES.map(([vi, en, rows]) => `<details><summary><b>${T(vi, en)}</b></summary><ul>${rows.map(([a, b]) => `<li>${T(a, b)}</li>`).join('')}</ul></details>`).join('')}</div>
<p class="small">${T('Soạn theo hướng dẫn của <a href="https://www.unicef.org/vietnam/vi/an-toan-lu-quet-sat-lo-dat">UNICEF Việt Nam</a> và <a href="https://www.ready.gov/floods">Ready.gov</a>. Khi xã có hướng dẫn riêng, hãy theo xã.', 'Based on advice from <a href="https://www.unicef.org/vietnam/vi/an-toan-lu-quet-sat-lo-dat">UNICEF Vietnam</a> (in Vietnamese) and <a href="https://www.ready.gov/floods">Ready.gov</a>. If local authorities say otherwise, follow them.')}</p>
</section>
</div>
</main>
<div id="sos-bar" hidden><a id="sos" href="tel:112" role="button"><b>${T('Cầu cứu ngay', 'SOS: get help now')}</b><span id="sos-hint">${T('Gọi 112, nhắn vị trí', 'Call 112, text your location')}</span></a></div>
<noscript><p class="notice">${T('Điện thoại này không chạy được bản đồ. Cần cứu thì <a href="tel:112">gọi 112</a>.', 'This phone cannot run the map. If you need rescue, <a href="tel:112">call 112</a>.')}</p></noscript>

<dialog id="settings-dialog" aria-labelledby="set-h">
<div class="head"><h2 id="set-h">${T('Cài đặt', 'Settings')}</h2>${close}</div>
<div class="group lines">
<button type="button" id="set-locate"><b>${T('Vị trí của tôi', 'My location')}</b><span id="set-place"></span></button>
${swap('lang', 'line')}
<p><b>${T('Nền sáng, nền tối', 'Light or dark')}</b><span>${T('Theo cài đặt của máy', 'Follows your device')}</span></p>
</div>
<p class="small">${T('Vị trí chỉ dùng trên máy này để tìm ra xã, không gửi đi. Máy chỉ nhớ tên xã.', 'Your location is used only on this device to find the commune. It is not sent anywhere; only the commune name is remembered.')}</p>
<h3 id="h-src">${T('Nguồn số liệu', 'Data sources')}</h3>
<div id="sources" class="group"></div>
<p class="small">${T('Bản thử nghiệm của ThS. Hoàng Anh Vũ, chưa phải dịch vụ của trường hay của cơ quan nhà nước. Tên và ranh giới 3.321 xã, phường, đặc khu cập nhật tới ngày 20/9/2026.', 'A prototype by Hoàng Anh Vũ, MSc. It is not a service of the university or of any government agency. Names and borders of the 3,321 communes, wards and special zones are as of 20 September 2026.')}</p>
</dialog>

<dialog id="sheet" aria-labelledby="sheet-h">
<div class="head"><h2 id="sheet-h"></h2>${close}</div>
<div id="sheet-body"></div>
</dialog>

<dialog id="place-dialog" aria-labelledby="pd-h">
<div class="head"><h2 id="pd-h">${T('Chọn nơi xem', 'Choose a place')}</h2>${close}</div>
<button id="locate" class="wide" type="button">${T('Lấy vị trí của tôi', 'Use my location')}</button>
<p id="locate-note" class="small" role="status"></p>
<p class="small">${T('Vị trí chỉ dùng trên máy này để tìm ra xã, không gửi đi. Máy chỉ nhớ tên xã.', 'Your location is used only on this device to find the commune. It is not sent anywhere; only the commune name is remembered.')}</p>
<form id="place-form" role="search">
<label for="place-find">${T('Hoặc gõ tên xã, phường, đặc khu', 'Or type a commune, ward or special zone')}</label>
<input id="place-find" type="search" autocomplete="off" enterkeyhint="search" placeholder="${T('Ví dụ: Lệ Thủy, Trường Sa', 'For example: Le Thuy, Truong Sa')}">
</form>
<p id="place-hint" class="small" role="status"></p>
<div id="place-list"></div>
<label for="place-province">${T('Hoặc chọn theo tỉnh, thành phố', 'Or choose by province or city')}</label>
<select id="place-province"><option value="">${T('Chọn tỉnh, thành phố', 'Choose a province or city')}</option></select>
<select id="place-commune" aria-label="${T('Xã, phường, đặc khu', 'Commune, ward or special zone')}" hidden></select>
</dialog>

<dialog id="sos-dialog" aria-labelledby="sd-h">
<div class="head"><h2 id="sd-h">${T('Cầu cứu', 'Get help')}</h2>${close}</div>
<div id="practice" class="practice" hidden><p><b>${T('Đang diễn tập.', 'This is a drill.')}</b> ${T('Nước trên bản đồ là mô phỏng.', 'The water on the map is simulated.')}</p><button id="real" type="button">${T('Tôi cần cứu thật', 'I really need rescue')}</button></div>
<a id="call" class="call" href="tel:112"><b>${T('Gọi 112', 'Call 112')}</b><span>${T('Miễn phí, suốt ngày đêm. Gọi trước tiên.', 'Free, day and night. Do this first.')}</span></a>
<p id="call-off" class="call off" hidden><b>${T('Bước 1: gọi 112', 'Step 1: call 112')}</b><span>${T('Khi diễn tập, đừng gọi số này.', 'Do not call it during a drill.')}</span></p>
<p class="small" id="other-calls">${T('Cứu hỏa, cứu nạn: <a href="tel:114">114</a>. Cấp cứu y tế: <a href="tel:115">115</a>.', 'Fire and rescue: <a href="tel:114">114</a>. Ambulance: <a href="tel:115">115</a>. The person who answers may speak only Vietnamese; ask someone nearby to help, or read out the coordinates.')}</p>
<h3>${T('Tôi đang ở đâu', 'Where I am')}</h3>
<button id="sos-locate" class="wide" type="button">${T('Lấy vị trí của tôi', 'Get my location')}</button>
<p id="sos-point" class="small" role="status">${T('Vị trí chỉ lấy khi bấm nút này.', 'Your location is read only when you press this button.')}</p>
<label for="where">${T('Chỗ ở: thôn, xã, gần đâu', 'Address: village, commune, landmark')}</label>
<input id="where" autocomplete="off" maxlength="200">
<div class="two">
<div><label for="people">${T('Số người', 'People')}</label><div class="stepper"><button id="people-less" type="button" aria-label="${T('Bớt một người', 'One fewer')}">${icon('minus')}</button><input id="people" type="number" inputmode="numeric" min="1" max="500" value="1"><button id="people-more" type="button" aria-label="${T('Thêm một người', 'One more')}">${icon('plus')}</button></div></div>
<div><label for="phone">${T('Điện thoại gọi lại', 'Phone to call back')}</label><input id="phone" type="tel" autocomplete="tel" maxlength="16"></div>
</div>
<fieldset><legend>${T('Đang cần gì', 'What is wrong')}</legend><div id="needs"></div></fieldset>
<input id="website" class="trap" tabindex="-1" autocomplete="off" aria-hidden="true">
<h3>${T('Nhắn tin kèm tọa độ', 'Text your coordinates')}</h3>
<p class="small">${T('Tin nhắn vẫn có thể đi khi mất mạng dữ liệu. Hãy gửi cho người thân, trưởng thôn. Chưa rõ số 112 có nhận tin nhắn hay không.', 'A text can go through even without mobile data. Send it to family, a neighbour, your hotel or the village head. It is not known whether 112 accepts texts.')}</p>
<label for="to">${T('Gửi tới số (để trống thì chọn trong danh bạ)', 'Send to (leave empty to pick from contacts)')}</label>
<input id="to" type="tel" autocomplete="off" maxlength="16">
<a id="sms" class="wide link" href="sms:">${T('Mở tin nhắn soạn sẵn', 'Open the ready-made text')}</a>
<button id="share" class="wide second" type="button" hidden>${T('Chia sẻ tin này qua ứng dụng khác', 'Share this message in another app')}</button>
<details><summary>${T('Xem nội dung tin nhắn', 'See the text message')}</summary>${l === 'en' ? '<p class="small">Written in Vietnamese, so that local people can act on it:</p>' : ''}<p id="sms-text" class="quote" lang="vi"></p>${l === 'en' ? '<p class="small">In English:</p><p id="sms-en" class="quote"></p>' : ''}</details>
<h3>${T('Gửi thư, đang thử nghiệm', 'Email, still being tested')}</h3>
<p class="small"><b>${T('Chưa có đội cứu hộ nào nhận thư này.', 'No rescue team receives this email.')}</b> ${T('Thư diễn tập chỉ về hộp thư của người làm ứng dụng, gồm vị trí, số điện thoại và những gì ghi ở trên.', 'The drill email goes only to the mailbox of the person who makes this app, with the location, phone number and details written above.')}</p>
<button id="mail" class="wide second" type="button">${T('Gửi thư diễn tập', 'Send a drill email')}</button>
<div id="mail-state" role="status"></div>
</dialog>`;
}

const OLD = `if(!Array.prototype.at)Array.prototype.at=String.prototype.at=function(i){return this[i<0?this.length+i:i]};
if(window.AbortSignal&&!AbortSignal.timeout)AbortSignal.timeout=function(ms){var c=new AbortController();setTimeout(function(){c.abort()},ms);return c.signal};`;
// Tải song song, để điện thoại không phải chờ từng tệp gọi nhau.
const MODULES = ['app.js', 'config.js', ...['lang', 'time', 'places', 'points', 'risk', 'sources', 'sos', 'hot', 'vnmap', 'sky', 'prone', 'fire', 'country', 'khung'].map((n) => `ban-do/${n}.js`)];
const links = (vi, en, any) => `<link rel="alternate" hreflang="vi" href="${SITE}${vi}">\n<link rel="alternate" hreflang="en" href="${SITE}${en}">\n<link rel="alternate" hreflang="x-default" href="${SITE}${any}">`;

/** mode: root, vi hoặc en */
export function mapPage(mode) {
  const l = mode === 'en' ? 'en' : 'vi'; const root = mode === 'root'; const url = SITE + (root ? '' : `${mode}/`);
  return `<!DOCTYPE html>
<!-- Tệp do tools/pages.mjs viết ra. Đừng sửa ở đây. -->
<html lang="${l}">
<head>
<meta charset="utf-8">${root ? '' : '\n<base href="../">'}
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${TITLE[l]}</title>
<meta name="description" content="${ABOUT[l]}">
${root ? `<script>
${squeeze(pickLang.toString())}
(function(d){var s,z;try{s=JSON.parse(localStorage.getItem('blb3-lang'))}catch(e){}try{z=Intl.DateTimeFormat().resolvedOptions().timeZone}catch(e){}
if(pickLang(s,z,navigator.languages||navigator.language)==='en'){d.lang='en';d.className='swap';document.title=${JSON.stringify(TITLE.en)}}})(document.documentElement);
</script>
` : ''}<link rel="canonical" href="${url}">
${links('vi/', 'en/', '')}
<meta property="og:title" content="${l === 'en' ? TITLE.en : NAME}">
<meta property="og:description" content="${ABOUT[l]}">
<meta property="og:site_name" content="${NAME}">
<meta property="og:type" content="website">
<meta property="og:url" content="${url}">
<meta property="og:locale" content="${l === 'en' ? 'en_GB' : 'vi_VN'}">
<meta name="theme-color" content="#eef2f4" media="(prefers-color-scheme:light)">
<meta name="theme-color" content="#0a1115" media="(prefers-color-scheme:dark)">
<link rel="icon" href="icon.svg" type="image/svg+xml">
<link rel="manifest" href="manifest${l === 'en' ? '-en' : ''}.webmanifest">
<style>${css('style.css')}</style>
<link rel="preload" href="maps/vn.json" as="fetch" crossorigin>
${MODULES.map((m) => `<link rel="modulepreload" href="${m}">`).join('\n')}
</head>
<body>
${body(l, root)}
${root ? `<template id="en">\n${body('en', root)}\n</template>\n<script>
(function(d,e){d.className='';if(d.lang!=='en')return e.remove();document.body.replaceChildren(e.content);var m=document.querySelector('[rel=manifest]');if(m)m.href='manifest-en.webmanifest'})(document.documentElement,document.getElementById('en'));
</script>
` : ''}<script>${OLD}</script>
<script type="module" src="app.js"></script>
</body>
</html>
`;
}

export function readerPage(l) {
  const T = TEXT[l]; const dir = l === 'en' ? 'bulletin/' : 'ban-tin/'; const other = l === 'en' ? 'vi' : 'en'; const otherDir = l === 'en' ? 'ban-tin/' : 'bulletin/';
  return `<!DOCTYPE html>
<!-- Tệp do tools/pages.mjs viết ra. Đừng sửa ở đây. -->
<html lang="${l}">
<head>
<meta charset="utf-8">
<base href="../">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${T.head}</title>
<meta name="description" content="${T.about}">${l === 'vi' ? "\n<script>if(/[?&]lang=en/.test(location.search))location.replace('bulletin/')</script>" : ''}
<link rel="canonical" href="${SITE}${dir}">
${links('ban-tin/', 'bulletin/', 'bulletin/')}
<link rel="icon" href="icon.svg" type="image/svg+xml">
<meta name="theme-color" content="#eef2f4" media="(prefers-color-scheme:light)">
<meta name="theme-color" content="#0a1115" media="(prefers-color-scheme:dark)">
<style>${css('style.css')}${css('ban-tin/style.css')}</style>
</head>
<body class="reader">
<header class="wrap">
<div><a class="home" href="${l}/">${T.back}</a><h1>${T.title}</h1><p class="motto">${T.motto}</p></div>
<a id="lang" class="chip" href="${otherDir}" hreflang="${other}" lang="${other}">${l === 'en' ? 'Tiếng Việt' : 'English'}</a>
</header>
<div class="wrap"><p>${T.lead}</p><p class="help">${T.status}</p></div>
<main class="wrap">
<section>
<h2>${T.h1}</h2>
<div id="samples" class="picks" role="group" aria-label="${T.pick}"></div>
<label for="bulletin">${T.paste}</label>
<textarea id="bulletin" rows="15" spellcheck="false" lang="vi"></textarea>
</section>
<section>
<h2>${T.h2}</h2>
<div id="problems" role="status"></div>
<div id="read">
<label for="commune">${T.commune}</label>
<select id="commune"></select>
<p class="level"><b id="level"></b><span id="where"></span></p>
<p class="small">${T.scale}</p>
<dl id="facts" class="group"></dl>
</div>
</section>
<section>
<h2>${T.h3}</h2>
<div id="write">
<label for="draft">${T.draft}</label>
<textarea id="draft" rows="8" lang="vi"></textarea>${l === 'en' ? `\n<p class="small">${T.meaning}</p>\n<p id="meaning" class="quote"></p>` : ''}
<p class="small">${T.try}</p>
<div id="mistakes" class="picks" role="group" aria-label="${T.try}"></div>
<ul id="checks" class="group" aria-live="polite"></ul>
<label for="reviewer">${T.reviewer}</label>
<input id="reviewer" autocomplete="off">
<button id="approve" class="wide" type="button">${T.approve}</button>
<p id="result" role="status"></p>
</div>
<p id="wait">${T.wait}</p>
<p class="small">${T.foot}</p>
</section>
</main>
<script type="module" src="ban-tin/app.js"></script>
</body>
</html>
`;
}

export const PAGES = { 'index.html': () => mapPage('root'), 'vi/index.html': () => mapPage('vi'), 'en/index.html': () => mapPage('en'), 'ban-tin/index.html': () => readerPage('vi'), 'bulletin/index.html': () => readerPage('en') };
/** Tên kho của sw.js: mã của mọi tệp mà nó giữ. */
export function cacheName(sw, page) {
  const h = createHash('sha256');
  for (const f of [...sw.match(/const FILES = \[(.*?)\];/s)[1].matchAll(/'([^']+)'/g)].map((m) => m[1])) { const p = f === './' ? 'index.html' : f.endsWith('/') ? `${f}index.html` : f; h.update(p); h.update(PAGES[p] ? page(p) : readFileSync(new URL(p, ROOT))); }
  return `cbtt-${h.digest('hex').slice(0, 10)}`;
}
export const swFile = () => { const sw = read('sw.js'); return sw.replace(/const CACHE = '[^']*'/, `const CACHE = '${cacheName(sw, (p) => PAGES[p]())}'`); };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [path, make] of Object.entries(PAGES)) { const at = new URL(path, ROOT); const dir = new URL('./', at); if (!existsSync(dir)) mkdirSync(dir); writeFileSync(at, make()); }
  writeFileSync(new URL('sw.js', ROOT), swFile());
}
