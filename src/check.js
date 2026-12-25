import { clock } from './parse.js';
import { normalise, PROVINCES, has } from './places.js';

const OTHER_HAZARDS = ['bão', 'sóng thần', 'động đất', 'vỡ đập', 'lốc xoáy', 'triều cường'];
const PLAYS_DOWN = ['yên tâm', 'không nguy hiểm', 'không đáng lo', 'đã an toàn', 'hết nguy hiểm', 'không cần sơ tán'];

const list = (set) => [...set].join(', ');

/**
 * Compares a draft with the facts read from the bulletin. It does not trust the writer,
 * whether that was the template, a language model or a person. One failed check blocks approval.
 */
export function checkDraft(draft, facts, bulletin, now = Date.now()) {
  const text = normalise(draft);
  const out = [];
  const add = (id, ok, found = '') => out.push({ id, ok, found });

  const levels = new Set([...text.matchAll(/cấp(?:\s+độ)?(?:\s+rủi ro)?\s*(\d+)/giu)].map((m) => +m[1]));
  add('level', levels.size === 1 && levels.has(facts.level), list(levels));

  const others = [
    ...PROVINCES.filter((p) => p !== facts.province),
    ...Object.values(bulletin.communes).flat().filter((c) => c !== facts.commune),
  ].filter((n) => !has(facts.commune, n) && !has(facts.province, n) && has(text, n));
  add('place', has(text, facts.commune) && !others.length, list(new Set(others)));

  const times = new Set([...text.matchAll(/(\d{1,2})\s*(?:giờ|h|:)\s*(\d{2})?(?:\s*(?:phút)?\s*(?:,|ngày|\s)*(\d{1,2})\/(\d{1,2}))?/giu)]
    .map((m) => `${+m[1]}:${+(m[2] ?? 0)}${m[3] ? ` ${+m[3]}/${+m[4]}` : ''}`));
  const say = (ms) => { const t = clock(ms); return `${t.h}:${t.min} ${t.d}/${t.m}`; };
  const until = say(facts.until);
  const allowed = new Set([until, say(facts.issued), until.split(' ')[0], say(facts.issued).split(' ')[0]]);
  const wrong = [...times].filter((t) => !allowed.has(t));
  add('time', times.has(until) && !wrong.length, list(wrong));

  const known = new Set(facts.rain ? [facts.rain.from, facts.rain.to, facts.rain.local] : []);
  const rain = [...text.matchAll(/(?:(\d+)\s*-\s*)?(\d+)\s*(?:mm|mi-?li-?mét)/giu)].flatMap((m) => [m[1], m[2]]).filter(Boolean).map(Number);
  const badRain = rain.filter((n) => !known.has(n));
  add('rain', !badRain.length, list(new Set(badRain)));

  const extra = OTHER_HAZARDS.filter((h) => has(text, h));
  add('hazard', facts.hazards.some((h) => has(text, h)) && !extra.length, list(extra));

  const soft = PLAYS_DOWN.filter((p) => has(text, p));
  add('tone', !soft.length, list(soft));

  add('source', text.includes(facts.id));
  add('current', now < facts.until);
  return out;
}

/** The only way to an approved message. It throws unless a named person approves a draft that passes. */
export function approve({ draft, facts, bulletin, reviewer, now = Date.now() }) {
  if (!reviewer?.trim()) throw new Error('A person must approve this message.');
  const failed = checkDraft(draft, facts, bulletin, now).filter((c) => !c.ok);
  if (failed.length) throw new Error(`Not approved. Failed checks: ${failed.map((c) => c.id).join(', ')}`);
  return { text: draft, reviewer: reviewer.trim(), approvedAt: new Date(now).toISOString(), source: facts.id };
}
