#!/usr/bin/env node
// node bin/cli.js samples/mot-tinh.txt "Quảng Trị" "Tà Rụt" [--grok]
import { readFile } from 'node:fs/promises';
import { parseBulletin, factsFor } from '../src/parse.js';
import { templateMessage } from '../src/message.js';
import { checkDraft } from '../src/check.js';
import { grokMessage } from '../src/grok.js';

const [file, province, commune] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!file) { console.error('Usage: node bin/cli.js <bulletin.txt> <province> <commune> [--grok]'); process.exit(2); }

const bulletin = parseBulletin(await readFile(file, 'utf8'));
if (!bulletin.ok) { console.error('Bulletin refused:', bulletin.problems); process.exit(1); }
const facts = factsFor(bulletin, province, commune);
if (!facts) { console.error('This bulletin does not name that commune. Communes read:', bulletin.communes); process.exit(1); }

const draft = process.argv.includes('--grok')
  ? await grokMessage(facts, { apiKey: process.env.XAI_API_KEY, model: process.env.XAI_MODEL || undefined })
  : templateMessage(facts);
// A sample bulletin is checked as if it had just been issued.
const checks = checkDraft(draft, facts, bulletin, facts.sample ? facts.issued : Date.now());
console.log(draft, '\n');
for (const c of checks) console.log(c.ok ? 'ok  ' : 'FAIL', c.id, c.found);
console.log('\nDraft only. A person must approve it before anyone receives it.');
process.exit(checks.every((c) => c.ok) ? 0 : 1);
