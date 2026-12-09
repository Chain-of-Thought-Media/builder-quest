// The Wrangler configuration: an environment inherits no vars or bindings, so staging must repeat them all.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const text = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
// JSONC: drop // comments outside strings, then trailing commas.
const json = text.replace(/("(?:[^"\\]|\\.)*")|\/\/[^\n]*/g, (m, str) => str || '').replace(/,(\s*[}\]])/g, '$1');
const cfg = JSON.parse(json);

test('staging names every var the top level does, and has its own database', () => {
  const st = cfg.env && cfg.env.staging;
  assert.ok(st, 'a staging environment');
  assert.deepEqual(Object.keys(st.vars).sort(), Object.keys(cfg.vars).sort());
  assert.equal(st.vars.MAINTENANCE, '0'); assert.equal(st.vars.ADA_OFF, '0');
  assert.equal(st.d1_databases.length, 1); assert.equal(st.d1_databases[0].binding, 'DB');
  assert.notEqual(st.d1_databases[0].database_id, cfg.d1_databases[0].database_id, 'never the production database');
  assert.notEqual(st.d1_databases[0].database_name, cfg.d1_databases[0].database_name);
});
