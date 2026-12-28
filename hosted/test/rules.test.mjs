import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { allowed, isDoc, isCollection } from '../src/rules.js';

const RULES = JSON.parse(readFileSync(new URL('../../web/capabilities.json', import.meta.url))).db.rules;
const can = (path, op, uid, role) => allowed(RULES, path, op, uid, role);

// [path, op, uid, role, expected]. Every row that should be refused would let one player act as another.
const TABLE = [
  ['players', 'read', 'ann', 'interact', true],
  ['players/bob', 'read', 'ann', 'interact', true],
  ['players/ann', 'write', 'ann', 'interact', true],
  ['players/bob', 'write', 'ann', 'interact', false],
  ['players/bob', 'write', 'own', 'owner', true],
  ['square/ann', 'write', 'ann', 'interact', true],
  ['square/bob', 'write', 'ann', 'interact', false],
  ['square/bob', 'write', 'adm', 'admin', false],
  ['cheers/bob', 'write', 'ann', 'interact', false],
  ['hidden/square', 'read', 'ann', 'interact', true],
  ['hidden/square', 'write', 'ann', 'interact', false],
  ['hidden/square', 'write', 'adm', 'admin', false],
  ['hidden/square', 'write', 'own', 'owner', true],
  ['beta/ann', 'read', 'ann', 'interact', true],
  ['beta/ann', 'write', 'ann', 'interact', true],
  ['beta/bob', 'read', 'ann', 'interact', false],
  ['beta/bob', 'read', 'adm', 'admin', true],
  ['beta', 'read', 'ann', 'interact', false],
  ['suggestions/bob', 'read', 'ann', 'interact', false],
  ['evals/run-1', 'write', 'ann', 'interact', false],
  ['evals/run-1', 'write', 'adm', 'admin', true],
  ['data/users/ann', 'read', 'ann', 'interact', true],
  ['data/users/ann/town', 'write', 'ann', 'interact', true],
  ['data/users/bob/town', 'read', 'ann', 'interact', false],
  ['data/users/bob/town', 'write', 'ann', 'interact', false],
  ['data/users/bob/town', 'read', 'own', 'owner', false],
  ['data/other/x', 'read', 'ann', 'interact', false],
  ['unlisted/x', 'read', 'ann', 'view', true],
  ['unlisted/x', 'write', 'ann', 'view', false],
  ['unlisted/x', 'write', 'ann', 'interact', true],
  ['players/../square', 'write', 'ann', 'owner', false],
  ['players//ann', 'write', 'ann', 'interact', false],
  ['players/ann', 'write', '', 'interact', false],
];

for (const [path, op, uid, role, want] of TABLE) {
  test(`${role} ${uid || '(nobody)'} ${op} ${path} -> ${want}`, () => assert.equal(can(path, op, uid, role), want));
}

test('a {self} rule never matches someone else, and a self-level prefix refuses everyone', () => {
  const rules = [{ path: 'signoffs', read: 'view', write: 'self' }, { path: 'signoffs/{self}', read: 'view', write: 'interact' }];
  assert.equal(allowed(rules, 'signoffs/ann', 'write', 'ann', 'interact'), true);
  assert.equal(allowed(rules, 'signoffs/bob', 'write', 'ann', 'owner'), false);
});

test('documents have even segment counts, collections odd', () => {
  assert.equal(isDoc('players/ann'), true);
  assert.equal(isCollection('players'), true);
  assert.equal(isCollection('data/users/ann'), true);
  assert.equal(isDoc('data/users/ann'), false);
});
