// Parsers for Ada's raw answers.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Prompts = require('../core/prompts.js');

test('lastJSON returns the last top-level object, ignoring braces inside strings', () => {
  const v = Prompts.lastJSON('Here: {"a":1} then {"checks":[true],"verdict":"pass","feedback":"a } brace"} done');
  assert.deepEqual(v, { checks: [true], verdict: 'pass', feedback: 'a } brace' });
});

test('lastJSON skips a closed but invalid brace group before a real object', () => {
  assert.deepEqual(Prompts.lastJSON('{not json} {"ok":true}'), { ok: true });
});

test('lastJSON never returns a fragment from inside a cut-off object', () => {
  assert.equal(Prompts.lastJSON('{"checks":[true],"meta":{"n":2}'), null);
  assert.deepEqual(Prompts.lastJSON('{"a":1} {"checks":[true],"meta":{"n":2}'), { a: 1 });
});

test('lastJSON returns null for no object, a cut-off object, or only an array', () => {
  assert.equal(Prompts.lastJSON('no json here'), null);
  assert.equal(Prompts.lastJSON('{"cut": "off'), null);
  assert.equal(Prompts.lastJSON('[1,2]'), null);
  assert.equal(Prompts.lastJSON(undefined), null);
});

test('lastJSON keeps a complete object when the answer ends in a cut-off fragment', () => {
  assert.deepEqual(Prompts.lastJSON('{"a":1} tail {"b":'), { a: 1 });
});

test('lastJSON handles escaped quotes and backslashes inside strings', () => {
  assert.deepEqual(Prompts.lastJSON(String.raw`{"f":"x\"y"} {"g":2}`), { g: 2 });
  assert.deepEqual(Prompts.lastJSON(String.raw`{"f":"a\\"} {"h":"}"}`), { h: '}' });
  assert.deepEqual(Prompts.lastJSON(String.raw`{"f":"a\\"}`), { f: 'a' + String.fromCharCode(92) });
});
