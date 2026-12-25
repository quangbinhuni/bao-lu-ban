import { parseBulletin, factsFor } from '../src/parse.js';
import { hazardEn, meaning, sayRain, sayRainEn, sayTime, sayTimeEn, templateMessage } from '../src/message.js';
import { checkDraft, approve } from '../src/check.js';
import { TEXT } from './text.js';

const FILES = ['mot-tinh', 'nhieu-tinh', 'bi-loi'];
const $ = (id) => document.getElementById(id);
const el = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
const lang = document.documentElement.lang === 'en' ? 'en' : 'vi'; const T = TEXT[lang]; const en = lang === 'en';
let sample = 0;
let bulletin; let facts;

const time = en ? sayTimeEn : sayTime;
const now = () => (facts?.sample ? facts.issued : Date.now());
const pressed = (button, on) => button.setAttribute('aria-pressed', String(on));

function labels() {
  $('samples').replaceChildren(...T.samples.map((name, i) => {
    const b = el('button', name); b.type = 'button'; pressed(b, i === sample); b.onclick = () => open(i); return b;
  }));
  $('mistakes').replaceChildren(...Object.entries(T.mistakes).map(([id, name]) => {
    const b = el('button', name); b.type = 'button'; b.onclick = () => spoil(id); return b;
  }));
}

async function open(i) {
  sample = i;
  const res = await fetch(`samples/${FILES[i]}.txt`);
  $('bulletin').value = await res.text();
  labels(); read();
}

function read() {
  const before = $('commune').value;
  bulletin = parseBulletin($('bulletin').value);
  $('problems').replaceChildren();
  if (!bulletin.ok) {
    const ul = el('ul', '');
    for (const p of bulletin.problems) ul.append(el('li', p.text ? `${T.problems[p.code]}: “${p.text}”` : T.problems[p.code]));
    $('problems').append(el('p', T.refused), ul);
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
  $('level').textContent = `${T.level} ${facts.level}`;
  $('where').textContent = `${facts.commune}, ${facts.province}`;
  const values = [facts.hazards.map((h) => (en ? `${hazardEn(h)} (${h})` : h)).join(', '), time(facts.until), facts.rain ? (en ? sayRainEn : sayRain)(facts.rain) : T.none, `${facts.id}, ${T.issued} ${time(facts.issued)}`];
  $('facts').replaceChildren(...T.facts.map((name, i) => { const d = el('div', ''); d.append(el('dt', name), el('dd', values[i])); return d; }));
  $('draft').value = templateMessage(facts); if (en) $('meaning').textContent = meaning(facts);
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
  const results = checkDraft($('draft').value, facts, bulletin, now());
  $('checks').replaceChildren(...results.map((r) => {
    const li = el('li', '', r.ok ? '' : 'bad');
    const note = r.id === 'current' && facts.sample ? T.simulated : !r.ok && r.found ? `: ${r.found}` : '';
    li.append(el('b', r.ok ? T.ok : T.bad), el('span', T.checks[r.id] + note));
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
  $('result').textContent = T.approved(done.reviewer);
};
$('lang').onclick = () => { try { localStorage.setItem('blb3-lang', JSON.stringify(en ? 'vi' : 'en')); } catch { /* chế độ riêng tư */ } };

labels();
open(0);
