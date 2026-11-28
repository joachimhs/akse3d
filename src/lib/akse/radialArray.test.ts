import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  radialPlacements,
  type RadialAxis,
  normalizeRadialCount,
  MIN_RADIAL_COUNT,
  MAX_RADIAL_COUNT,
  DEFAULT_RADIAL_COUNT,
} from './radialArray.ts';
import type { Shape } from '../models.ts';

const kube = (o: Partial<Shape> = {}): Shape => ({
  id: 'k', kind: 'box', position: [30, 0, 10], rotation: [0, 0, 0],
  size: [20, 20, 20], color: '#4a90e2', mode: 'solid', groupId: null, ...o,
});

const MIDTEN: [number, number, number] = [0, 0, 0];

test('seks i alt gir fem kopier', () => {
  const p = radialPlacements([kube()], 6, 2, MIDTEN);
  assert.equal(p.length, 5);
  assert.deepEqual(p.map(x => x.copyIndex), [1, 2, 3, 4, 5]);
});

test('kopiene fordeles jevnt rundt punktet', () => {
  // En figur 30 mm ut langs x, fire i alt: kopiene skal lande på 90°, 180°, 270°.
  const p = radialPlacements([kube()], 4, 2, MIDTEN);
  const nær = (a: number, b: number) => Math.abs(a - b) < 0.11;
  assert.ok(nær(p[0].position[0], 0) && nær(p[0].position[1], 30), `1: ${p[0].position}`);
  assert.ok(nær(p[1].position[0], -30) && nær(p[1].position[1], 0), `2: ${p[1].position}`);
  assert.ok(nær(p[2].position[0], 0) && nær(p[2].position[1], -30), `3: ${p[2].position}`);
});

test('figurene dreier også om sin egen akse', () => {
  // Ellers ville alle armene i en snøkrystall pekt samme vei.
  const p = radialPlacements([kube({ rotation: [0, 0, 10] })], 4, 2, MIDTEN);
  assert.deepEqual(p.map(x => x.rotation[2]), [100, 190, 280]);
});

test('egen vinkel holder seg i [0, 360)', () => {
  const p = radialPlacements([kube({ rotation: [0, 0, 300] })], 4, 2, MIDTEN);
  assert.deepEqual(p.map(x => x.rotation[2]), [30, 120, 210]);
});

test('avstanden til punktet er den samme for alle kopiene', () => {
  const p = radialPlacements([kube({ position: [40, 25, 10] })], 7, 2, [5, -5, 0]);
  const avstand = (x: number, y: number) => Math.hypot(x - 5, y + 5);
  const original = avstand(40, 25);
  for (const k of p) {
    assert.ok(
      Math.abs(avstand(k.position[0], k.position[1]) - original) < 0.15,
      `${original} → ${avstand(k.position[0], k.position[1])}`,
    );
  }
});

test('høyden er uendret — kopieringen skjer i planet', () => {
  const p = radialPlacements([kube({ position: [30, 0, 17] })], 5, 2, MIDTEN);
  for (const k of p) assert.equal(k.position[2], 17);
});

test('en figur som står i punktet blir stående', () => {
  const p = radialPlacements([kube({ position: [0, 0, 10] })], 5, 2, MIDTEN);
  for (const k of p) {
    assert.ok(Math.abs(k.position[0]) < 1e-9 && Math.abs(k.position[1]) < 1e-9);
  }
});

test('flere figurer kopieres som ett bilde', () => {
  const figs = [kube({ id: 'a', position: [30, 0, 10] }), kube({ id: 'b', position: [40, 0, 10] })];
  const p = radialPlacements(figs, 3, 2, MIDTEN);
  assert.equal(p.length, 4, 'to figurer × to kopier');
  // Innbyrdes avstand skal være bevart i hver kopi.
  for (const i of [1, 2]) {
    const [a, b] = p.filter(x => x.copyIndex === i);
    assert.ok(
      Math.abs(Math.hypot(a.position[0] - b.position[0], a.position[1] - b.position[1]) - 10) < 0.15,
    );
  }
});

test('tomt utvalg eller for få kopier gir ingenting', () => {
  assert.deepEqual(radialPlacements([], 6, 2, MIDTEN), []);
  assert.deepEqual(radialPlacements([kube()], 1, 2, MIDTEN), []);
  assert.deepEqual(radialPlacements([kube()], 0, 2, MIDTEN), []);
});

test('ugyldig punkt gir ingenting i stedet for NaN-posisjoner', () => {
  assert.deepEqual(radialPlacements([kube()], 6, 2, [ NaN,  0, 0]), []);
});

test('antall klemmes til et brukbart område', () => {
  assert.equal(normalizeRadialCount(1), MIN_RADIAL_COUNT);
  assert.equal(normalizeRadialCount(1000), MAX_RADIAL_COUNT);
  assert.equal(normalizeRadialCount(6.4), 6);
  assert.equal(normalizeRadialCount(NaN), DEFAULT_RADIAL_COUNT);
});

test('en full runde lander tilbake der den startet', () => {
  // Siste kopi i en 4-deling pluss ett steg = originalen igjen.
  const p = radialPlacements([kube()], 4, 2, MIDTEN);
  const siste = p[p.length - 1];
  const rad = (90 * Math.PI) / 180;
  const x = siste.position[0] * Math.cos(rad) - siste.position[1] * Math.sin(rad);
  const y = siste.position[0] * Math.sin(rad) + siste.position[1] * Math.cos(rad);
  assert.ok(Math.abs(x - 30) < 0.15 && Math.abs(y) < 0.15, `${x}, ${y}`);
});

// ── Aksevalg ────────────────────────────────────────────────────────────────

test('z-aksen gir en krans som ligger flatt', () => {
  const p = radialPlacements([kube({ position: [30, 0, 10] })], 4, 2, MIDTEN);
  for (const k of p) assert.equal(k.position[2], 10, 'høyden skal være uendret');
});

test('x-aksen gir en ring som står på høykant', () => {
  // 30 mm ut langs y, en kvart omdreining om x: skal havne 30 mm opp.
  const p = radialPlacements([kube({ position: [0, 30, 0] })], 4, 0, MIDTEN);
  const nær = (a: number, b: number) => Math.abs(a - b) < 0.11;
  assert.ok(nær(p[0].position[1], 0) && nær(p[0].position[2], 30), `1: ${p[0].position}`);
  assert.ok(nær(p[1].position[1], -30) && nær(p[1].position[2], 0), `2: ${p[1].position}`);
  for (const k of p) assert.equal(k.position[0], 0, 'x skal være uendret');
});

test('y-aksen dreier z mot x', () => {
  const p = radialPlacements([kube({ position: [0, 0, 30] })], 4, 1, MIDTEN);
  const nær = (a: number, b: number) => Math.abs(a - b) < 0.11;
  assert.ok(nær(p[0].position[0], 30) && nær(p[0].position[2], 0), `1: ${p[0].position}`);
  for (const k of p) assert.equal(k.position[1], 0, 'y skal være uendret');
});

test('egen-rotasjonen legges på den aksen man dreier om', () => {
  for (const akse of [0, 1, 2] as RadialAxis[]) {
    const p = radialPlacements([kube()], 4, akse, MIDTEN);
    assert.deepEqual(p.map(x => x.rotation[akse]), [90, 180, 270], `akse ${akse}`);
    // De to andre står urørt.
    for (const annen of [0, 1, 2]) {
      if (annen === akse) continue;
      for (const k of p) assert.equal(k.rotation[annen], 0);
    }
  }
});

test('avstanden til dreieaksen er den samme uansett akse', () => {
  for (const akse of [0, 1, 2] as RadialAxis[]) {
    const fig = kube({ position: [12, 25, 18] });
    const p = radialPlacements([fig], 5, akse, [3, -4, 7]);
    const pivot = [3, -4, 7];
    const [a, b] = akse === 0 ? [1, 2] : akse === 1 ? [2, 0] : [0, 1];
    const r = (pos: number[]) => Math.hypot(pos[a] - pivot[a], pos[b] - pivot[b]);
    const original = r(fig.position);
    for (const k of p) {
      assert.ok(Math.abs(r(k.position) - original) < 0.15, `akse ${akse}: ${original} → ${r(k.position)}`);
    }
  }
});
