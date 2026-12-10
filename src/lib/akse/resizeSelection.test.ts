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

// ── Roterte figurer ─────────────────────────────────────────────────────────

test('figur rotert 90° rundt Y: hjørnedrag skalerer riktige lokale akser uten hopp', () => {
  // Boks 60×10×10 rotert 90° rundt Y → i verden er bredden (X) 10 mm og dybden (Y) 60 mm.
  const start = [kube({ position: [0, 0, 5], size: [60, 10, 10], rotation: [0, 90, 0] })];
  const b = selectionBox(start)!;
  assert.ok(Math.abs((b.max[0] - b.min[0]) - 10) < 1e-6);
  assert.ok(Math.abs((b.max[1] - b.min[1]) - 60) < 1e-6);

  // Dra NE-hjørnet slik at verdens-X dobles (10 → 20 mm) mens verdens-Y holdes på 60 mm.
  // Ankeret SW ligger i (−5, −30, 0), så punktet (15, 30, 0) gir spenn 20×60.
  const r = resizeSelection(start, b, 'ne', [15, 30, 0]);
  // Lokal size[0] (som peker langs verdens-Y) skal forbli 60, mens lokal size[1]
  // (som peker langs verdens-X) skal dobles fra 10 til 20 — IKKE omvendt!
  assert.deepEqual(r[0].size, [60, 20, 10]);

  const nyBoks = selectionBox([{ ...start[0], ...r[0] }])!;
  assert.ok(Math.abs((nyBoks.max[0] - nyBoks.min[0]) - 20) < 0.1, 'verdensbredde blir 20');
  assert.ok(Math.abs((nyBoks.max[1] - nyBoks.min[1]) - 60) < 0.1, 'verdensdybde forblir 60');
  assert.ok(Math.abs(nyBoks.min[0] - b.min[0]) < 0.1, 'anker-X står stille');
  assert.ok(Math.abs(nyBoks.min[1] - b.min[1]) < 0.1, 'anker-Y står stille');
  assert.ok(Math.abs(nyBoks.min[2] - 0) < 0.1, 'bunnen blir liggende på platen');
});

test('figur vippet 90° rundt X: topphåndtaket skalerer lokal dybde, ikke lokal høyde', () => {
  // Boks 20×60×10 vippet 90° rundt X → i verden er høyden (Z) 60 mm og dybden (Y) 10 mm.
  const start = [kube({ position: [0, 0, 30], size: [20, 60, 10], rotation: [90, 0, 0] })];
  const b = selectionBox(start)!;
  assert.ok(Math.abs((b.max[2] - b.min[2]) - 60) < 1e-6);

  // Halvér verdenshøyden fra 60 til 30 mm med topphåndtaket.
  const r = resizeSelection(start, b, 'top', [0, 0, 30]);
  assert.deepEqual(r[0].size, [20, 30, 10]);

  const nyBoks = selectionBox([{ ...start[0], ...r[0] }])!;
  assert.ok(Math.abs((nyBoks.max[2] - nyBoks.min[2]) - 30) < 0.1, 'verdenshøyde blir 30');
  assert.ok(Math.abs((nyBoks.max[1] - nyBoks.min[1]) - 10) < 0.1, 'verdensdybde forblir 10');
  assert.ok(Math.abs(nyBoks.min[2] - 0) < 0.1, 'bunnen blir stående på platen');
});

test('figur vippet 90° rundt Z: topphåndtaket skalerer lokal bredde', () => {
  // Boks 50×10×10 vippet 90° rundt Z → i verden er høyden (Z) 50 mm og bredden (X) 10 mm.
  const start = [kube({ position: [0, 0, 25], size: [50, 10, 10], rotation: [0, 0, 90] })];
  const b = selectionBox(start)!;
  assert.ok(Math.abs((b.max[2] - b.min[2]) - 50) < 1e-6);

  const r = resizeSelection(start, b, 'top', [0, 0, 25]);
  assert.deepEqual(r[0].size, [25, 10, 10]);

  const nyBoks = selectionBox([{ ...start[0], ...r[0] }])!;
  assert.ok(Math.abs((nyBoks.max[2] - nyBoks.min[2]) - 25) < 0.1);
  assert.ok(Math.abs(nyBoks.min[2] - 0) < 0.1);
});

test('figur rotert 45° rundt Y: jevn skalering og fast ankerhjørne', () => {
  const start = [kube({ position: [0, 0, 5], size: [40, 20, 10], rotation: [0, 45, 0] })];
  const b = selectionBox(start)!;
  const w0 = b.max[0] - b.min[0];
  const d0 = b.max[1] - b.min[1];

  // Uniform dobling i X og Y: begge lokale mål dobles nøyaktig.
  const rUniform = resizeSelection(start, b, 'ne', [b.min[0] + w0 * 2, b.min[1] + d0 * 2, 0]);
  assert.deepEqual(rUniform[0].size, [80, 40, 10]);
  const bUniform = selectionBox([{ ...start[0], ...rUniform[0] }])!;
  assert.ok(Math.abs(bUniform.min[0] - b.min[0]) < 0.1, 'anker-X står stille');
  assert.ok(Math.abs(bUniform.min[1] - b.min[1]) < 0.1, 'anker-Y står stille');

  // Strekk bare X til 2× (Y = 1×): ankerhjørnet blir stående og høyden står urørt.
  const rStretch = resizeSelection(start, b, 'ne', [b.min[0] + w0 * 2, b.max[1], 0]);
  assert.equal(rStretch[0].size[2], 10);
  const bStretch = selectionBox([{ ...start[0], ...rStretch[0] }])!;
  assert.ok(Math.abs(bStretch.min[0] - b.min[0]) < 0.1, 'anker-X står stille ved skrått drag');
  assert.ok(Math.abs(bStretch.min[1] - b.min[1]) < 0.1, 'anker-Y står stille ved skrått drag');
  assert.ok(Math.abs(bStretch.min[2] - 0) < 0.1, 'bunnen blir på platen');
});

test('skråstilt figur (45° rundt X) blir stående på platen ved hjørnedrag', () => {
  const half = (20 * Math.SQRT1_2 + 10 * Math.SQRT1_2) / 2;
  const start = [kube({ position: [0, 0, half], size: [20, 20, 10], rotation: [45, 0, 0] })];
  const b = selectionBox(start)!;
  assert.ok(Math.abs(b.min[2]) < 1e-6);

  const r = resizeSelection(start, b, 'ne', [b.max[0] + 20, b.max[1] + 20, 0]);
  const nyBoks = selectionBox([{ ...start[0], ...r[0] }])!;
  assert.ok(Math.abs(nyBoks.min[2] - 0) < 0.1, `bunnen må bli i 0, fikk ${nyBoks.min[2]}`);
});

test('rotert gruppe skaleres riktig langs hvert medlems lokale akser', () => {
  // To 40×10×10-bokser rotert 90° rundt Y, plassert side om side langs X.
  const start = [
    kube({ id: 'a', position: [-10, 0, 5], size: [40, 10, 10], rotation: [0, 90, 0] }),
    kube({ id: 'b', position: [10, 0, 5], size: [40, 10, 10], rotation: [0, 90, 0] }),
  ];
  const b = selectionBox(start)!; // X: -15..15 (30 mm), Y: -20..20 (40 mm)
  // Doble X (30 → 60), behold Y (40)
  const r = resizeSelection(start, b, 'ne', [45, 20, 0]);
  assert.deepEqual(r[0].size, [40, 20, 10]);
  assert.deepEqual(r[1].size, [40, 20, 10]);
  assert.equal(r[1].position[0] - r[0].position[0], 40);
});
