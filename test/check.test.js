import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseBulletin, factsFor } from '../src/parse.js';
import { templateMessage } from '../src/message.js';
import { checkDraft, approve } from '../src/check.js';
import { grokMessage } from '../src/grok.js';

const load = async (f) => parseBulletin(await readFile(new URL(`../samples/${f}`, import.meta.url), 'utf8'));
const bulletin = await load('nhieu-tinh.txt');
const facts = factsFor(bulletin, 'Quảng Trị', 'Tà Rụt');
const now = facts.issued;
const good = templateMessage(facts);
const failed = (draft, at = now) => checkDraft(draft, facts, bulletin, at).filter((c) => !c.ok).map((c) => c.id);

test('the template passes for every commune in the samples', async () => {
  for (const b of [bulletin, await load('mot-tinh.txt')]) {
    for (const [p, communes] of Object.entries(b.communes)) for (const c of communes) {
      const f = factsFor(b, p, c);
      assert.deepEqual(checkDraft(templateMessage(f), f, b, f.issued).filter((x) => !x.ok), [], `${p}, ${c}`);
    }
  }
});

const mistakes = {
  'a lower level': ['cấp 2', 'cấp 1', 'level'],
  'two levels': ['cấp 2.', 'cấp 2, có nơi cấp 3.', 'level'],
  'another commune': ['Tà Rụt', 'La Lay', 'place'],
  'another province': ['Quảng Trị', 'Huế', 'place'],
  'a wrong end time': ['03 giờ 40', '05 giờ 40', 'time'],
  'a wrong end date': ['1/11', '2/11', 'time'],
  'invented rainfall': ['30-60 mm', '30-600 mm', 'rain'],
  'an invented hazard': ['lũ quét', 'lũ quét, vỡ đập', 'hazard'],
  'words that play the danger down': ['Làm theo', 'Bà con yên tâm. Làm theo', 'tone'],
  'no source': ['MAU_002', '', 'source'],
};
for (const [name, [from, to, id]] of Object.entries(mistakes)) {
  test(`catches ${name}`, () => {
    assert.ok(good.includes(from), from);
    assert.ok(failed(good.replaceAll(from, to)).includes(id));
  });
}

test('an expired warning cannot be approved', () => {
  assert.deepEqual(failed(good, facts.until), ['current']);
  assert.throws(() => approve({ draft: good, facts, bulletin, reviewer: 'A', now: facts.until }), /current/);
});

test('approval needs a person and a draft that passes', () => {
  assert.throws(() => approve({ draft: good, facts, bulletin, reviewer: ' ', now }), /person/);
  assert.throws(() => approve({ draft: good.replace('cấp 2', 'cấp 1'), facts, bulletin, reviewer: 'A', now }), /level/);
  assert.equal(approve({ draft: good, facts, bulletin, reviewer: 'A', now }).source, 'MAU_002');
});

// These use a stand-in for the network. They do not show how well Grok writes.
const answer = (message) => async (url, req) => {
  answer.last = { url, body: JSON.parse(req.body), auth: req.headers.Authorization };
  return { ok: true, json: async () => ({ output: [{ type: 'reasoning', summary: [] }, { type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ message }) }] }] }) };
};

test('sends Grok only the facts, and does not store the request', async () => {
  const out = await grokMessage(facts, { apiKey: 'k', fetch: answer('xin chào') });
  assert.match(out, /xin chào$/);
  assert.equal(answer.last.body.store, false);
  assert.equal(JSON.parse(answer.last.body.input[1].content).level, 2);
  assert.equal(answer.last.auth, 'Bearer k');
});

test('a wrong answer from the model is caught like any other draft', async () => {
  const draft = await grokMessage(facts, { apiKey: 'k', fetch: answer(good.replace('cấp 2', 'cấp 1')) });
  assert.deepEqual(failed(draft), ['level']);
});

test('needs a key, and reports an error status', async () => {
  await assert.rejects(grokMessage(facts, {}), /XAI_API_KEY/);
  await assert.rejects(grokMessage(facts, { apiKey: 'k', fetch: async () => ({ ok: false, status: 429 }) }), /429/);
});
