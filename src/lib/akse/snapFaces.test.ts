import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  snapTargets,
  snapOffset,
  unionBounds,
  translateBounds,
  type Bounds,
} from './snapFaces.ts';

/** Boks fra midtpunkt + størrelse, slik figurene oppgis i Akse. */
function boks(
  [cx, cy, cz]: [number, number, number],
  [w, d, h]: [number, number, number],
): Bounds {
  return {
    min: [cx - w / 2, cy - d / 2, cz - h / 2],
    max: [cx + w / 2, cy + d / 2, cz + h / 2],
  };
}

/** En 20 mm kube som står på platen med midten i origo. */
const gulvkube = boks([0, 0, 10], [20, 20, 20]);

test('kanter, midtlinjer og arbeidsplaten er kandidater', () => {
  const t = snapTargets([gulvkube]);
  const xVerdier = t.filter(k => k.axis === 0).map(k => k.value).sort((a, b) => a - b);
  assert.deepEqual(xVerdier, [-10, 0, 10]);
  assert.ok(t.some(k => k.kind === 'ground' && k.axis === 2 && k.value === 0));
});

test('arbeidsplaten kan utelates', () => {
  assert.ok(!snapTargets([gulvkube], false).some(k => k.kind === 'ground'));
});

test('en figur som er nesten oppå en annen, lander på den', () => {
  // Kube som svever 0,4 mm over gulvkuben.
  const over = boks([0, 0, 30.4], [20, 20, 20]);
  const { offset, hits } = snapOffset(over, snapTargets([gulvkube]), 2);
  assert.equal(offset[2], -0.4, 'skal falle ned på taket av den under');
  const flyttet = translateBounds(over, offset);
  assert.equal(flyttet.min[2], gulvkube.max[2], 'bunnen skal møte taket nøyaktig');
  assert.ok(hits.some(h => h.axis === 2 && h.kind === 'edge'));
});

test('en figur som er nesten midt over en annen, sentreres', () => {
  const over = boks([0.6, -0.4, 30], [10, 10, 20]);
  const { offset } = snapOffset(over, snapTargets([gulvkube]), 2);
  assert.equal(offset[0], -0.6);
  assert.equal(offset[1], 0.4);
});

test('kant mot kant: to figurer legges inntil hverandre', () => {
  const ved_siden = boks([20.3, 0, 10], [20, 20, 20]);  // venstre kant 10,3 mot høyre kant 10
  const { offset } = snapOffset(ved_siden, snapTargets([gulvkube]), 2);
  assert.equal(offset[0], -0.3);
  assert.equal(translateBounds(ved_siden, offset).min[0], gulvkube.max[0]);
});

test('den minste bevegelsen vinner når flere kandidater er innenfor', () => {
  // En smalere kube 1,5 mm ved siden av midten: midtlinjen ligger 1,5 mm unna,
  // nærmeste kant 3,5 mm. Midtlinjen skal vinne.
  const over = boks([1.5, 0, 30], [10, 10, 20]);
  const { offset, hits } = snapOffset(over, snapTargets([gulvkube]), 10);
  assert.equal(offset[0], -1.5);
  assert.equal(hits.find(h => h.axis === 0)?.kind, 'center');
});

test('like store figurer: kant mot kant og senter mot senter er samme svar', () => {
  // Verdt å slå fast — det er derfor stabling av like klosser alltid treffer.
  const over = boks([1.5, 0, 30], [20, 20, 20]);
  const { offset } = snapOffset(over, snapTargets([gulvkube]), 10);
  assert.equal(offset[0], -1.5);
});

test('ingenting skjer når alt er lenger unna enn toleransen', () => {
  const langt = boks([40, 40, 40], [20, 20, 20]);
  const { offset, hits } = snapOffset(langt, snapTargets([gulvkube]), 2);
  assert.deepEqual(offset, [0, 0, 0]);
  assert.deepEqual(hits, []);
});

test('toleranse på null slår av snappingen', () => {
  const over = boks([0.1, 0, 30.1], [20, 20, 20]);
  assert.deepEqual(snapOffset(over, snapTargets([gulvkube]), 0).offset, [0, 0, 0]);
});

test('aksene kan begrenses — planet-draget skal ikke endre høyden', () => {
  const over = boks([0.5, 0, 30.5], [20, 20, 20]);
  const { offset } = snapOffset(over, snapTargets([gulvkube]), 2, [0, 1]);
  assert.equal(offset[0], -0.5);
  assert.equal(offset[2], 0, 'høyden skal stå urørt');
});

test('en figur som svever litt over platen, lander på den', () => {
  const svever = boks([0, 0, 10.3], [20, 20, 20]);
  const { offset, hits } = snapOffset(svever, snapTargets([]), 2);
  assert.equal(offset[2], -0.3);
  assert.equal(hits[0].kind, 'ground');
});

test('flere akser kan snappe samtidig', () => {
  const nesten = boks([0.3, -0.2, 30.4], [20, 20, 20]);
  const { offset, hits } = snapOffset(nesten, snapTargets([gulvkube]), 2);
  assert.deepEqual(offset, [-0.3, 0.2, -0.4]);
  assert.equal(hits.length, 3);
});

test('treffene sier hvor langt figuren ble flyttet', () => {
  const over = boks([0, 0, 30.4], [20, 20, 20]);
  const { hits } = snapOffset(over, snapTargets([gulvkube]), 2);
  const z = hits.find(h => h.axis === 2)!;
  assert.equal(z.delta, -0.4);
  assert.equal(z.value, 20, 'verdien er taket på kuben under');
});

test('unionBounds rammer inn hele utvalget', () => {
  const u = unionBounds([gulvkube, boks([40, 0, 5], [10, 10, 10])])!;
  assert.deepEqual(u.min, [-10, -10, 0]);
  assert.deepEqual(u.max, [45, 10, 20]);
});

test('unionBounds av ingenting er ingenting', () => {
  assert.equal(unionBounds([]), null);
});

test('forskyvningen rundes til 0,1 mm', () => {
  const over = boks([0, 0, 30 + 0.04999], [20, 20, 20]);
  const { offset } = snapOffset(over, snapTargets([gulvkube]), 2);
  assert.equal(offset[2], Math.round(offset[2] * 10) / 10);
});
