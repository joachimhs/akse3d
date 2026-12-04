import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alignPatches, type AlignMode } from './alignFigures.ts';
import { polygonize } from './polygonize.ts';
import type { SketchFigure } from './sketchTypes.ts';

function apply(figs: SketchFigure[], mode: AlignMode): SketchFigure[] {
  const patches = alignPatches(figs, mode, f => polygonize(f).ring);
  return figs.map(f => {
    const p = patches.get(f.id);
    return p ? { ...f, ...p, position: p.position ?? f.position } : f;
  });
}

function bounds(f: SketchFigure) {
  const ring = polygonize(f).ring;
  const xs = ring.map(p => p[0]);
  const ys = ring.map(p => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  return { minX, maxX, minY, maxY, midX: (minX + maxX) / 2, midY: (minY + maxY) / 2 };
}

const approx = (a: number, b: number, msg?: string) =>
  assert.ok(Math.abs(a - b) < 0.02, `${msg ?? ''}: forventet ${b}, fikk ${a}`);

const circle = (id: string, x: number, y: number, radius: number): SketchFigure => ({
  id, kind: 'circle', mode: 'solid', position: { x, y }, rotation: 0, radius,
});

const rect = (id: string, x: number, y: number, width: number, height: number, rotation = 0): SketchFigure => ({
  id, kind: 'rectangle', mode: 'solid', position: { x, y }, rotation, width, height,
});

test('bunn-justering justerer i forhold til første valgte objekt (sirkel først → rektangel flyttes)', () => {
  // Sirkel med radius 20 i y=0 → bunn ved y=-20 (anker).
  // Rektangel med høyde 10 i y=10 → bunn ved y=5.
  const etter = apply([circle('c', 0, 0, 20), rect('r', 40, 10, 20, 10)], 'bottom');
  approx(bounds(etter[0]).minY, -20, 'sirkelen (første valgte) står stille');
  approx(bounds(etter[1]).minY, -20, 'rektangelets bunn flyttes til -20');
  approx(etter[1].position.y, -15, 'rektangelets senter-Y');
});

test('rekkefølgen avgjør ankeret (rektangel først → sirkel flyttes til rektangelets bunn)', () => {
  // Rektangel i y=10, høyde 10 → bunn ved y=5 (anker).
  // Sirkel med radius 20 i y=0 → bunn ved y=-20.
  const etter = apply([rect('r', 40, 10, 20, 10), circle('c', 0, 0, 20)], 'bottom');
  approx(bounds(etter[0]).minY, 5, 'rektangelet (første valgte) står stille');
  approx(bounds(etter[1]).minY, 5, 'sirkelens bunn flyttes opp til 5');
  approx(etter[1].position.y, 25, 'sirkelens senter-Y');
});

test('topp-justering justerer mot toppen av første valgte objekt', () => {
  const etter = apply([rect('r', 40, 0, 20, 10), circle('c', 0, 0, 20)], 'top');
  approx(bounds(etter[0]).maxY, 5, 'rektangelets topp står stille');
  approx(bounds(etter[1]).maxY, 5, 'sirkelens topp flyttes ned til 5');
});

test('venstre- og høyre-justering bruker ytterkanter mot første valgte, også for roterte figurer', () => {
  // Sirkel i (0, 0) r=15 → x ∈ [-15, 15] (anker).
  // Rektangel 20×10 rotert 90° i (30, 0) → bredde 10, x ∈ [25, 35].
  const figs = [circle('c', 0, 0, 15), rect('r', 30, 0, 20, 10, 90)];

  const venstre = apply(figs, 'left');
  approx(bounds(venstre[0]).minX, -15, 'sirkel står stille');
  approx(bounds(venstre[1]).minX, -15, 'rotert rektangel venstre mot sirkel');

  const høyre = apply(figs, 'right');
  approx(bounds(høyre[0]).maxX, 15, 'sirkel står stille');
  approx(bounds(høyre[1]).maxX, 15, 'rotert rektangel høyre mot sirkel');
});

test('sentrer horisontalt og vertikalt sentrerer mot midten av første valgte objekt', () => {
  const figs = [circle('c', 10, -5, 20), rect('r', 40, 25, 10, 10)];

  const ch = apply(figs, 'centerH');
  approx(bounds(ch[0]).midX, 10, 'sirkel står stille i X');
  approx(bounds(ch[1]).midX, 10, 'rektangel sentrert på sirkelens X');
  approx(ch[1].position.y, 25, 'Y urørt ved horisontal sentrering');

  const cv = apply(figs, 'centerV');
  approx(bounds(cv[0]).midY, -5, 'sirkel står stille i Y');
  approx(bounds(cv[1]).midY, -5, 'rektangel sentrert på sirkelens Y');
  approx(cv[1].position.x, 40, 'X urørt ved vertikal sentrering');
});
