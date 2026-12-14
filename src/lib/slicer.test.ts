import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAdaptiveLayerHeights,
  estimateFilamentGrams,
  formatPrintTime,
  getLayerMetrics,
  injectColorChangePauses,
} from './slicer.ts';

function makeBoxStl(sx: number, sy: number, sz: number): ArrayBuffer {
  const c: Array<[number, number, number]> = [
    [0, 0, 0], [sx, 0, 0], [sx, sy, 0], [0, sy, 0],
    [0, 0, sz], [sx, 0, sz], [sx, sy, sz], [0, sy, sz],
  ];
  const quad = (a: number, b: number, cc: number, d: number) => [
    [c[a], c[b], c[cc]],
    [c[a], c[cc], c[d]],
  ];
  const tris = [
    ...quad(0, 3, 2, 1), // bunn
    ...quad(4, 5, 6, 7), // topp
    ...quad(0, 1, 5, 4),
    ...quad(1, 2, 6, 5),
    ...quad(2, 3, 7, 6),
    ...quad(3, 0, 4, 7),
  ];
  const buf = new ArrayBuffer(84 + tris.length * 50);
  const dv = new DataView(buf);
  dv.setUint32(80, tris.length, true);
  for (let i = 0; i < tris.length; i++) {
    const base = 84 + i * 50;
    for (let v = 0; v < 3; v++) {
      dv.setFloat32(base + 12 + v * 12, tris[i][v][0], true);
      dv.setFloat32(base + 12 + v * 12 + 4, tris[i][v][1], true);
      dv.setFloat32(base + 12 + v * 12 + 8, tris[i][v][2], true);
    }
  }
  return buf;
}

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

test('computeAdaptiveLayerHeights bruker 0,28 mm på rette vegger og 0,20 mm ved toppen', () => {
  const stl = makeBoxStl(20, 20, 30);
  const bands = computeAdaptiveLayerHeights(stl);
  assert.ok(bands.length >= 4 && bands.length % 2 === 0, `forventet bånd-par, fikk ${JSON.stringify(bands)}`);
  // Midten av kuben (rette vertikale vegger) skal få 0,28 mm
  assert.equal(bands[0], 0);
  assert.equal(bands[1], 0.28);
  // Toppen skal trappe ned til 0,20 mm
  assert.equal(bands[bands.length - 1], 0.2);
});

test('injectColorChangePauses setter inn PAUSE før valgte lag og er idempotent', () => {
  const sample = [
    '; LAYER 0 Z0.280',
    'G1 X10 Y10 E1',
    '; LAYER 1 Z0.480',
    'G1 X20 Y20 E2',
    '; LAYER 2 Z0.680',
    'G1 X30 Y30 E3',
  ].join('\n');

  const once = injectColorChangePauses(sample, [3, 2]);
  assert.ok(once.includes('M117 Fargeskift (lag 2)\nPAUSE ; Fargeskift / Color change at layer 2\n; AKSE_COLOR_CHANGE_END\n; LAYER 1 Z0.480'));
  assert.ok(once.includes('M117 Fargeskift (lag 3)\nPAUSE ; Fargeskift / Color change at layer 3\n; AKSE_COLOR_CHANGE_END\n; LAYER 2 Z0.680'));
  // Lag 1 skal ignoreres (fargeskift gir ikke mening før første lag)
  const twice = injectColorChangePauses(once, [1, 3]);
  assert.ok(!twice.includes('layer 2'));
  assert.ok(twice.includes('layer 3'));
  // Tom liste fjerner alle tidligere pauser
  assert.equal(injectColorChangePauses(twice, []), sample);
});

test('getLayerMetrics regner ut laghøyde og fyllgrad per lag', () => {
  // Enkelt kvadratisk veggløp (20×20 mm = 400 mm²) + 100 mm infill (100 * 0.45 / 400 ≈ 11 %)
  const wallAndInfill = new Float32Array([
    0, 0, 0.56, 1, 20, 0, 0.56, 1,
    20, 0, 0.56, 1, 20, 20, 0.56, 1,
    20, 20, 0.56, 1, 0, 20, 0.56, 1,
    0, 20, 0.56, 1, 0, 0, 0.56, 1,
    // 5 infill-linjer à 20 mm = 100 mm
    0, 4, 0.56, 2, 20, 4, 0.56, 2,
    0, 8, 0.56, 2, 20, 8, 0.56, 2,
    0, 12, 0.56, 2, 20, 12, 0.56, 2,
    0, 16, 0.56, 2, 20, 16, 0.56, 2,
    0, 18, 0.56, 2, 20, 18, 0.56, 2,
  ]);
  const solidOnly = new Float32Array([
    0, 0, 0.28, 3, 20, 0, 0.28, 3,
  ]);
  const layers = [
    { idx: 0, z: 0.28, paths: solidOnly },
    { idx: 1, z: 0.56, paths: wallAndInfill },
    { idx: 2, z: 0.76, paths: new Float32Array([0, 0, 0.76, 1, 20, 0, 0.76, 1]) },
  ];

  const m0 = getLayerMetrics(layers, 0);
  assert.deepEqual(m0, { layerHeightMm: 0.28, infillPercent: 100, fillKind: 'solid' });

  const m1 = getLayerMetrics(layers, 1);
  assert.equal(m1?.layerHeightMm, 0.28);
  assert.equal(m1?.fillKind, 'infill');
  assert.equal(m1?.infillPercent, 11);

  const m2 = getLayerMetrics(layers, 2);
  assert.deepEqual(m2, { layerHeightMm: 0.2, infillPercent: 0, fillKind: 'none' });
});
