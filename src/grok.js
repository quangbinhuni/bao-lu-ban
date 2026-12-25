import { sayTime } from './message.js';

const URL = 'https://api.grok.com/v1/responses';

const RULES = `You rewrite one official Vietnamese flood and landslide bulletin as one short message for people in a remote village.
Write plain Vietnamese that a person can read aloud over a loudspeaker, in at most 60 words.
Use only the facts given. Copy the risk level, place names, times and rainfall exactly. Add no other number, place or hazard.
Do not play the danger down and do not exaggerate it.
Always give: the commune, the hazard, "cấp" and the level, the end time as "HH giờ MM ngày D/M", and the bulletin id.`;

/**
 * Asks Grok for a draft. The result is only a draft: run checkDraft on it, then let a person approve it.
 * Keep the API key on a server or in your shell. Never put it in the web page.
 */
export async function grokMessage(facts, { apiKey, model = 'grok-4.7', fetch = globalThis.fetch } = {}) {
  if (!apiKey) throw new Error('Set XAI_API_KEY to use Grok.');
  const given = {
    commune: facts.commune, province: facts.province, hazards: facts.hazards, level: facts.level,
    until: sayTime(facts.until), issued: sayTime(facts.issued), rain_mm: facts.rain && { from: facts.rain.from, to: facts.rain.to, local: facts.rain.local, local_is_minimum: facts.rain.over },
    bulletin_id: facts.id,
  };
  const res = await fetch(URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      store: false,
      input: [{ role: 'system', content: RULES }, { role: 'user', content: JSON.stringify(given) }],
      text: {
        format: {
          type: 'json_schema',
          name: 'village_message',
          schema: { type: 'object', properties: { message: { type: 'string' } }, required: ['message'], additionalProperties: false },
        },
      },
    }),
  });
  if (!res.ok) throw new Error(`Grok answered with status ${res.status}.`);
  const body = await res.json();
  const text = body.output?.find((o) => o.type === 'message')?.content?.find((c) => c.type === 'output_text')?.text;
  if (!text) throw new Error('Grok sent no text.');
  const { message } = JSON.parse(text);
  return facts.sample ? `[MẪU THỬ, KHÔNG CÓ THẬT] ${message}` : message;
}
