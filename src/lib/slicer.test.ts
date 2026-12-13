import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimateFilamentGrams, formatPrintTime } from './slicer.ts';

test('estimateFilamentGrams regner ut PLA-vekt i gram fra lengde i mm', () => {
  // 18 240 mm av 1,75 mm PLA (1,24 g/cm³) ≈ 54,4 g
  const grams = estimateFilamentGrams(18240);
  assert.ok(grams > 53 && grams < 56, `forventet ~54,4 g, fikk ${grams}`);
  assert.equal(estimateFilamentGrams(0), 0);
  assert.equal(estimateFilamentGrams(-100), 0);
});

test('formatPrintTime formaterer sekunder på norsk og engelsk', () => {
  assert.equal(formatPrintTime(0, 'no'), '< 1 min');
  assert.equal(formatPrintTime(60 * 18, 'no'), '18 min');
  assert.equal(formatPrintTime(60 * 60 * 2, 'no'), '2 t');
  assert.equal(formatPrintTime(60 * 60 * 4 + 60 * 34, 'no'), '4 t 34 min');
  assert.equal(formatPrintTime(60 * 60 * 4 + 60 * 34, 'en'), '4 h 34 min');
});
