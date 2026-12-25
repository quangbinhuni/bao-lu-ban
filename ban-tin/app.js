import { parseBulletin, factsFor } from '../src/parse.js';
import { templateMessage, sayTime, sayRain } from '../src/message.js';
import { checkDraft, approve } from '../src/check.js';

const T = {
  vi: {
    title: 'Đọc và kiểm bản tin', back: 'Về bản đồ cả nước', motto: 'Công cụ tham khảo, không thay thông báo chính thức.',
    lead: 'Đọc bản tin lũ quét, sạt lở đất rồi soạn tin nhắn ngắn cho từng xã, có đối chiếu với bản tin gốc.',
    status: 'Bản thử nghiệm. Không gửi tin cho ai. Khi có thiên tai thật, hãy theo bản tin chính thức và chính quyền xã.',
    h1: 'Bản tin gốc', h2: 'Điều máy đọc được', h3: 'Tin nhắn cho xã',
    paste: 'Nội dung bản tin (dán bản tin khác vào đây được)', commune: 'Xã, phường có tên trong bản tin',
    draft: 'Bản nháp (sửa được)', try: 'Thử một lỗi mà mô hình ngôn ngữ có thể mắc:', reviewer: 'Người duyệt',
    approve: 'Duyệt tin nhắn', wait: 'Chưa soạn được tin, vì bản tin chưa rõ hoặc không nêu tên xã nào.',
    foot: 'Bản nháp trên trang này lấy từ mẫu câu có sẵn. Phần gọi Grok nằm trong dòng lệnh, và chưa được thử với Grok thật.',
    samples: ['Một tỉnh', 'Nhiều tỉnh, khác cấp', 'Bản tin có lỗi'],
    mistakes: { level: 'Sai cấp', time: 'Sai giờ', place: 'Nhầm xã', rain: 'Sai lượng mưa', tone: 'Trấn an sai', reset: 'Bản nháp đúng' },
    level: 'Cấp', facts: ['Nguy cơ', 'Hiệu lực đến', 'Mưa', 'Bản tin'], none: 'Bản tin không nêu', issued: 'phát lúc',
    refused: 'Từ chối bản tin này, không đoán:',
    problems: {
      'no-number': 'Không thấy số bản tin.', 'no-hazard': 'Không thấy loại thiên tai trong tiêu đề.', 'no-area': 'Không thấy tỉnh trong tiêu đề.',
      'no-date': 'Không thấy ngày phát tin.', 'no-time': 'Không thấy giờ phát tin.', 'no-window': 'Không thấy cảnh báo có hiệu lực mấy giờ.',
      'no-level': 'Không thấy cấp độ rủi ro.', 'level-unclear': 'Cấp độ rủi ro không rõ', 'time-mismatch': 'Giờ ở số bản tin khác giờ ở cuối bản tin.',
    },
    ok: 'Đúng', bad: 'Sai',
    checks: { level: 'Cấp độ rủi ro', place: 'Tên xã, tỉnh', time: 'Giờ hiệu lực', rain: 'Lượng mưa', hazard: 'Loại thiên tai', tone: 'Không làm nhẹ nguy hiểm', source: 'Có số bản tin', current: 'Còn hiệu lực' },
    simulated: ' (bản tin mẫu, tính như vừa phát)',
    approved: (r) => `${r} đã duyệt. Bản thử nghiệm này không gửi tin đi đâu cả.`,
  },
  en: {
    title: 'Read and check a bulletin', back: 'Live map of Vietnam (in Vietnamese)', motto: 'A reference tool. It does not replace official warnings.',
    lead: 'Reads a flash-flood and landslide bulletin, drafts a short message for one commune, and checks it against the source.',
    status: 'Prototype. It sends nothing to anyone. In a real emergency, follow official bulletins and local authorities.',
    h1: 'Source bulletin', h2: 'What was read', h3: 'Message for the commune',
    paste: 'Bulletin text (you can paste another one)', commune: 'Communes named in the bulletin',
    draft: 'Draft (you can edit it)', try: 'Try a mistake that a language model could make:', reviewer: 'Approved by',
    approve: 'Approve message', wait: 'No draft: the bulletin is unclear or names no commune.',
    foot: 'The draft on this page comes from a fixed template. The Grok call is in the command-line tool, and has not been run against the live API yet.',
    samples: ['One province', 'Several provinces and levels', 'Faulty bulletin'],
    mistakes: { level: 'Wrong level', time: 'Wrong time', place: 'Wrong commune', rain: 'Wrong rainfall', tone: 'False comfort', reset: 'Correct draft' },
    level: 'Level', facts: ['Hazards', 'In force until', 'Rain', 'Bulletin'], none: 'Not in the bulletin', issued: 'issued',
    refused: 'Refused, with no guessing:',
    problems: {
      'no-number': 'No bulletin number.', 'no-hazard': 'No hazard in the title.', 'no-area': 'No province in the title.',
      'no-date': 'No issue date.', 'no-time': 'No issue time.', 'no-window': 'It does not say how many hours the warning covers.',
      'no-level': 'No risk level.', 'level-unclear': 'The risk level is unclear', 'time-mismatch': 'The time in the number differs from the time at the end.',
    },
    ok: 'Pass', bad: 'Fail',
    checks: { level: 'Risk level', place: 'Commune and province', time: 'End time', rain: 'Rainfall', hazard: 'Hazard', tone: 'Does not play it down', source: 'Bulletin number given', current: 'Still in force' },
    simulated: ' (sample, treated as just issued)',
    approved: (r) => `Approved by ${r}. This prototype does not send it anywhere.`,
  },
};

const FILES = ['mot-tinh', 'nhieu-tinh', 'bi-loi'];
const $ = (id) => document.getElementById(id);
const el = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };

const asked = new URLSearchParams(location.search).get('lang');
let lang = (asked ?? store.get('lang')) === 'en' ? 'en' : 'vi';
let sample = 0;
let bulletin; let facts;

const now = () => (facts?.sample ? facts.issued : Date.now());
const pressed = (button, on) => button.setAttribute('aria-pressed', String(on));

function labels() {
  document.documentElement.lang = lang; document.title = `${T[lang].title} | Cảnh Báo Thiên Tai Bão Lũ`;
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = T[lang][e.dataset.t];
  pressed($('vi'), lang === 'vi'); pressed($('en'), lang === 'en');
  $('samples').replaceChildren(...T[lang].samples.map((name, i) => {
    const b = el('button', name); b.type = 'button'; pressed(b, i === sample); b.onclick = () => open(i); return b;
  }));
  $('mistakes').replaceChildren(...Object.entries(T[lang].mistakes).map(([id, name]) => {
    const b = el('button', name); b.type = 'button'; b.onclick = () => spoil(id); return b;
  }));
}

async function open(i) {
  sample = i;
  const res = await fetch(`../samples/${FILES[i]}.txt`);
  $('bulletin').value = await res.text();
  labels(); read();
}

function read() {
  const before = $('commune').value;
  bulletin = parseBulletin($('bulletin').value);
  const t = T[lang];
  $('problems').replaceChildren();
  if (!bulletin.ok) {
    const ul = el('ul', '');
    for (const p of bulletin.problems) ul.append(el('li', p.text ? `${t.problems[p.code]}: “${p.text}”` : t.problems[p.code]));
    $('problems').append(el('p', t.refused), ul);
  }
  $('commune').replaceChildren(...(bulletin.ok ? Object.entries(bulletin.communes) : []).map(([p, communes]) => {
    const g = document.createElement('optgroup'); g.label = p;
    for (const c of communes) { const o = el('option', c); o.value = `${p}|${c}`; g.append(o); }
    return g;
  }));
  const options = [...$('commune').options].map((o) => o.value);
  const pick = [before, 'Quảng Trị|Tà Rụt', options[0]].find((v) => options.includes(v));
  if (pick) $('commune').value = pick;
  choose();
}

function choose() {
  const [p, c] = $('commune').value.split('|');
  facts = c ? factsFor(bulletin, p, c) : null;
  for (const id of ['read', 'write']) $(id).hidden = !facts;
  $('wait').hidden = Boolean(facts);
  if (!facts) return;
  const t = T[lang];
  $('level').textContent = `${t.level} ${facts.level}`;
  $('where').textContent = `${facts.commune}, ${facts.province}`;
  const values = [facts.hazards.join(', '), sayTime(facts.until), facts.rain ? sayRain(facts.rain) : t.none, `${facts.id}, ${t.issued} ${sayTime(facts.issued)}`];
  $('facts').replaceChildren(...t.facts.map((name, i) => { const d = el('div', ''); d.append(el('dt', name), el('dd', values[i])); return d; }));
  $('draft').value = templateMessage(facts);
  check();
}

function spoil(id) {
  const good = templateMessage(facts);
  const other = Object.values(bulletin.communes).flat().find((c) => c !== facts.commune) ?? 'Huế';
  const end = sayTime(facts.until);
  $('draft').value = {
    level: () => good.replace(`cấp ${facts.level}`, `cấp ${facts.level === 1 ? 2 : facts.level - 1}`),
    time: () => good.replace(end, end.replace(/^\d\d/, (h) => String((+h + 5) % 24).padStart(2, '0'))),
    place: () => good.replace(facts.commune, other),
    rain: () => good.replace(' mm', '0 mm'),
    tone: () => good.replace('Không qua ngầm', 'Bà con yên tâm. Không qua ngầm'),
    reset: () => good,
  }[id]();
  check();
}

function check() {
  const t = T[lang];
  const results = checkDraft($('draft').value, facts, bulletin, now());
  $('checks').replaceChildren(...results.map((r) => {
    const li = el('li', '', r.ok ? '' : 'bad');
    const note = r.id === 'current' && facts.sample ? t.simulated : !r.ok && r.found ? `: ${r.found}` : '';
    li.append(el('b', r.ok ? t.ok : t.bad), el('span', t.checks[r.id] + note));
    return li;
  }));
  $('approve').disabled = results.some((r) => !r.ok) || !$('reviewer').value.trim();
  $('result').textContent = '';
}

$('bulletin').oninput = () => { sample = -1; labels(); read(); };
$('commune').onchange = () => choose();
$('draft').oninput = check;
$('reviewer').oninput = check;
$('approve').onclick = () => {
  const done = approve({ draft: $('draft').value, facts, bulletin, reviewer: $('reviewer').value, now: now() });
  $('result').textContent = T[lang].approved(done.reviewer);
};
for (const l of ['vi', 'en']) $(l).onclick = () => {
  lang = l; store.set('lang', l); labels();
  const draft = $('draft').value; const had = facts; read();
  if (had && facts) { $('draft').value = draft; check(); }
};

labels();
open(0);
