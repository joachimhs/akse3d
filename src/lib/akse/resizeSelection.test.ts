import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  selectionBox,
  handlePositions,
  anchorFor,
  draggedCorner,
  resizeSelection,
  resizeFactors,
  groundedDelta,
  MIN_SPAN_MM,
  type ResizeMember,
  type Vec3,
} from './resizeSelection.ts';

const kube = (o: Partial<ResizeMember> = {}): ResizeMember => ({
  id: 'k', position: [0, 0, 10], size: [20, 20, 20], ...o,
});

test('boksen rundt én figur er figuren selv', () => {
  const b = selectionBox([kube()])!;
  assert.deepEqual(b.min, [-10, -10, 0]);
  assert.deepEqual(b.max, [10, 10, 20]);
});

test('boksen rundt flere figurer rommer alle', () => {
  const b = selectionBox([
    kube({ id: 'a', position: [0, 0, 5], size: [10, 10, 10] }),
    kube({ id: 'b', position: [30, 0, 5], size: [10, 10, 10] }),
  ])!;
  assert.deepEqual(b.min, [-5, -5, 0]);
  assert.deepEqual(b.max, [35, 5, 10]);
});

test('tomt utvalg har ingen boks', () => {
  assert.equal(selectionBox([]), null);
});

test('det står fire håndtak i bunnflatens hjørner, og ett på toppen', () => {
  const b = selectionBox([kube()])!;
  const h = handlePositions(b);
  assert.equal(h.length, 5);
  const hjørner = h.filter((x) => x.id !== 'top');
  assert.equal(hjørner.length, 4);
  for (const { p } of hjørner) assert.equal(p[2], 0, 'hjørnene ligger i bunnflaten');
  assert.deepEqual(h.find((x) => x.id === 'top')!.p, [0, 0, 20]);
});

test('ankeret er motsatt hjørne, nede', () => {
  const b = selectionBox([kube()])!;
  assert.deepEqual(anchorFor('ne', b), [-10, -10, 0]);
  assert.deepEqual(anchorFor('sw', b), [10, 10, 0]);
  assert.deepEqual(draggedCorner('ne', b), [10, 10, 0]);
});

test('å dra i et hjørne løfter ikke figuren', () => {
  const start = [kube({ position: [0, 0, 10], size: [20, 20, 20] })];
  const b = selectionBox(start)!;
  const r = resizeSelection(start, b, 'sw', [-40, -40, 0]);
  assert.equal(r[0].size[2], 20, 'høyden står urørt');
  assert.equal(r[0].position[2], 10, 'bunnen blir liggende i 0');
});

// ── Strekket scenen bruker til forhåndsvisning ──────────────────────────────

test('faktorene svarer til målene figuren får', () => {
  const start = [kube()];
  const b = selectionBox(start)!;
  for (const [handle, punkt] of [
    ['ne', [30, 30, 0]],
    ['sw', [-40, -5, 0]],
    ['top', [0, 0, 35]],
  ] as const) {
    const f = resizeFactors(b, handle, punkt as any);
    const r = resizeSelection(start, b, handle, punkt as any);
    for (const a of [0, 1, 2]) {
      assert.ok(
        Math.abs(Math.abs(start[0].size[a] * f[a]) - r[0].size[a]) < 0.06,
        `${handle} akse ${a}: ${start[0].size[a]} × ${f[a]} ≠ ${r[0].size[a]}`,
      );
    }
  }
});

test('faktoren er 1 på aksene håndtaket ikke rører', () => {
  const b = selectionBox([kube()])!;
  assert.deepEqual(resizeFactors(b, 'ne', [30, 30, 0])[2], 1);
  const f = resizeFactors(b, 'top', [0, 0, 40]);
  assert.deepEqual([f[0], f[1]], [1, 1]);
});

test('toppen holder bunnen fast', () => {
  const b = selectionBox([kube()])!;
  assert.deepEqual(anchorFor('top', b), [0, 0, 0]);
  assert.deepEqual(draggedCorner('top', b), [0, 0, 20]);
});

// ── Selve dragningen ────────────────────────────────────────────────────────

test('å dra et hjørne dobbelt så langt ut gir dobbel bredde og dybde', () => {
  const start = [kube()];
  const b = selectionBox(start)!;
  const r = resizeSelection(start, b, 'ne', [30, 30, 20]);
  assert.deepEqual(r[0].size, [40, 40, 20], 'høyden står urørt');
  // Motsatt hjørne (−10, −10) skal stå stille: senteret flytter seg til (10, 10)
  assert.deepEqual(r[0].position, [10, 10, 10]);
});

test('motsatt hjørne står stille uansett hvor man drar', () => {
  const start = [kube()];
  const b = selectionBox(start)!;
  for (const p of [[25, 14, 20], [11, 40, 20], [60, 60, 20]] as Vec3[]) {
    const r = resizeSelection(start, b, 'ne', p);
    const hjørne = [r[0].position[0] - r[0].size[0] / 2, r[0].position[1] - r[0].size[1] / 2];
    assert.ok(Math.abs(hjørne[0] + 10) < 0.06 && Math.abs(hjørne[1] + 10) < 0.06, `${hjørne}`);
  }
});

test('toppen endrer bare høyden, og bunnen blir stående', () => {
  const start = [kube()];
  const b = selectionBox(start)!;
  const r = resizeSelection(start, b, 'top', [0, 0, 50]);
  assert.deepEqual(r[0].size, [20, 20, 50]);
  assert.equal(r[0].position[2], 25, 'bunnen står i 0');
  assert.deepEqual([r[0].position[0], r[0].position[1]], [0, 0]);
});

test('høyden kan ikke dras under minstemålet', () => {
  const start = [kube()];
  const b = selectionBox(start)!;
  const r = resizeSelection(start, b, 'top', [0, 0, -40]);
  assert.equal(r[0].size[2], MIN_SPAN_MM);
  assert.equal(r[0].position[2], MIN_SPAN_MM / 2);
});

test('bredden kan ikke klemmes helt sammen', () => {
  const start = [kube()];
  const b = selectionBox(start)!;
  const r = resizeSelection(start, b, 'ne', [-10, -10, 20]);
  assert.ok(r[0].size[0] >= MIN_SPAN_MM && r[0].size[1] >= MIN_SPAN_MM, `${r[0].size}`);
});

test('en gruppe skaleres som ett bilde', () => {
  // To kuber side om side, 40 mm bred boks i alt. Drar vi hjørnet til dobbel
  // bredde, skal avstanden mellom dem doble seg sammen med figurene.
  const start = [
    kube({ id: 'a', position: [-10, 0, 5], size: [10, 10, 10] }),
    kube({ id: 'b', position: [10, 0, 5], size: [10, 10, 10] }),
  ];
  const b = selectionBox(start)!;   // x: −15 … 15
  const r = resizeSelection(start, b, 'ne', [45, 5, 10]);  // x-spenn 15 → 60, faktor 2
  assert.equal(r[0].size[0], 20);
  assert.equal(r[1].size[0], 20);
  const avstand = r[1].position[0] - r[0].position[0];
  assert.equal(avstand, 40, 'avstanden mellom figurene følger med');
  // Venstre kant står stille
  assert.equal(r[0].position[0] - r[0].size[0] / 2, -15);
});

test('en gruppe beholder høyden når man drar i et hjørne', () => {
  const start = [
    kube({ id: 'a', position: [0, 0, 5], size: [10, 10, 10] }),
    kube({ id: 'b', position: [0, 0, 12], size: [6, 6, 4] }),
  ];
  const b = selectionBox(start)!;
  const r = resizeSelection(start, b, 'ne', [20, 20, 14]);
  assert.equal(r[0].size[2], 10);
  assert.equal(r[1].size[2], 4);
  assert.equal(r[1].position[2], 12);
});

test('toppen på en gruppe strekker alle figurene i høyden', () => {
  const start = [
    kube({ id: 'a', position: [0, 0, 5], size: [10, 10, 10] }),
    kube({ id: 'b', position: [0, 0, 15], size: [10, 10, 10] }),
  ];
  const b = selectionBox(start)!;   // z: 0 … 20
  const r = resizeSelection(start, b, 'top', [0, 0, 40]);
  assert.equal(r[0].size[2], 20);
  assert.equal(r[1].size[2], 20);
  assert.equal(r[0].position[2], 10);
  assert.equal(r[1].position[2], 30);
});

test('ingenting endres på aksene håndtaket ikke rører', () => {
  const start = [kube({ position: [3, 4, 10], size: [20, 20, 20] })];
  const b = selectionBox(start)!;
  const r = resizeSelection(start, b, 'top', [0, 0, 30]);
  assert.deepEqual([r[0].position[0], r[0].position[1]], [3, 4]);
  assert.deepEqual([r[0].size[0], r[0].size[1]], [20, 20]);
});

test('målene rundes til tiendedels millimeter', () => {
  const start = [kube()];
  const b = selectionBox(start)!;
  const r = resizeSelection(start, b, 'ne', [13.33333, 13.33333, 20]);
  for (const n of [...r[0].size, ...r[0].position]) {
    assert.equal(n, Math.round(n * 10) / 10, `${n}`);
  }
});

test('en figur uten utstrekning på en akse lar seg ikke skalere der', () => {
  // Flat skisse: null høyde. Toppen skal ikke gi NaN eller uendelig.
  const start = [kube({ size: [20, 20, 0] })];
  const b = selectionBox(start)!;
  const r = resizeSelection(start, b, 'top', [0, 0, 30]);
  assert.ok(Number.isFinite(r[0].size[2]) && Number.isFinite(r[0].position[2]));
});

// ── Å holde utvalget over arbeidsplaten ─────────────────────────────────────

test('en flytting som ikke går under platen slipper gjennom urørt', () => {
  const m = [kube({ position: [0, 0, 10], size: [20, 20, 20] })];   // bunn i 0
  assert.deepEqual(groundedDelta(m, [5, -5, 3]), [5, -5, 3]);
  const svevende = [kube({ position: [0, 0, 30], size: [20, 20, 20] })];  // bunn i 20
  assert.deepEqual(groundedDelta(svevende, [0, 0, -0.5]), [0, 0, -0.5]);
});

test('utvalget stopper når det treffer platen', () => {
  const m = [kube({ position: [0, 0, 10], size: [20, 20, 20] })];  // bunn i 0
  assert.deepEqual(groundedDelta(m, [2, 2, -30]), [2, 2, 0], 'sideveis beholdes');
});

test('en figur som svever faller bare ned til platen', () => {
  const m = [kube({ position: [0, 0, 25], size: [20, 20, 20] })];  // bunn i 15
  assert.deepEqual(groundedDelta(m, [0, 0, -40]), [0, 0, -15]);
});

test('en gruppe stopper samlet — det er den laveste figuren som bestemmer', () => {
  // Kube med bunn i 2, og et tynt navn oppå den. Dras gruppa nedover, skal
  // begge flyttes 2 mm — ikke hver til sin egen plate.
  const m = [
    kube({ id: 'kube', position: [0, 0, 7], size: [20, 20, 10] }),   // bunn i 2
    kube({ id: 'navn', position: [0, 0, 12.6], size: [16, 4, 1.2] }), // bunn i 12
  ];
  assert.deepEqual(groundedDelta(m, [0, 0, -50]), [0, 0, -2]);
});

test('tomt utvalg endrer ingenting', () => {
  assert.deepEqual(groundedDelta([], [1, 2, -99]), [1, 2, -99]);
});
