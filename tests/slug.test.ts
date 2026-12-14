import test from 'node:test';
import assert from 'node:assert/strict';
import { generateUniqueSlug, slugify } from '../lib/slug';

test('slugify lowercases and collapses non-alphanumerics into single hyphens', () => {
  assert.equal(slugify('  Kennerspiel des Jahres!! '), 'kennerspiel-des-jahres');
  assert.equal(slugify('!!!'), '');
});

test('generateUniqueSlug appends an increasing suffix while candidates are taken', async () => {
  const taken = new Set(['spiel-des-jahres', 'spiel-des-jahres-2']);
  const slug = await generateUniqueSlug('Spiel des Jahres', async (candidate) => taken.has(candidate));
  assert.equal(slug, 'spiel-des-jahres-3');
});

test('generateUniqueSlug uses the fallback when the base has no usable characters', async () => {
  const slug = await generateUniqueSlug('???', async () => false, 'organization');
  assert.equal(slug, 'organization');
});
