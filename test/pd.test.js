import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pdCountries, pdBasis } from '../src/lib/pd.js';
test('authors dead over 100 years: open everywhere', () => { assert.deepEqual(pdCountries(1817, 2026), ['*']); assert.deepEqual(pdCountries(1925, 2026), ['*']); });
test('recent or unknown authors: United States only', () => { assert.deepEqual(pdCountries(1926, 2026), ['US']); assert.deepEqual(pdCountries(1950, 2026), ['US']); assert.deepEqual(pdCountries(null, 2026), ['US']); assert.deepEqual(pdCountries(NaN, 2026), ['US']); });
test('the boundary moves with the calendar', () => { assert.deepEqual(pdCountries(1926, 2027), ['*']); });
test('explains its basis', () => { assert.match(pdBasis(1851, 2026), /1851/); assert.equal(pdBasis(1950, 2026), 'public domain in the United States'); });
