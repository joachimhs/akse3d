import { test } from 'node:test';
import assert from 'node:assert/strict';
import { polygonize } from './polygonize.ts';
import {
    uniformScalePatches,
    minScaleFactor,
    smallestDimension,
    MIN_FIGURE_MM,
} from './scaleFigures.ts';
import type { SketchFigure } from './sketchTypes.ts';

const rect = (o: Partial<SketchFigure> = {}): SketchFigure => ({
    id: 'r', kind: 'rectangle', mode: 'solid', position: { x: 0, y: 0 }, rotation: 0,
    width: 40, height: 20, ...o,
});
const circle = (o: Partial<SketchFigure> = {}): SketchFigure => ({
    id: 'c', kind: 'circle', mode: 'solid', position: { x: 0, y: 0 }, rotation: 0,
    radius: 10, ...o,
});

function bboxOf(figs: SketchFigure[]) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const f of figs) {
        for (const [x, y] of polygonize(f).ring) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
        }
    }
    return { minX, maxX, minY, maxY, w: maxX - minX, h: maxY - minY };
}

function apply(figs: SketchFigure[], patches: Map<string, Partial<SketchFigure>>): SketchFigure[] {
    return figs.map(f => ({ ...f, ...(patches.get(f.id) ?? {}) }));
}

test('dobling gir dobbelt så stor bbox', () => {
    const figs = [rect({ id: 'a' }), circle({ id: 'b', position: { x: 50, y: 30 } })];
    const før = bboxOf(figs);
    const etter = bboxOf(apply(figs, uniformScalePatches(figs, 2, { x: før.minX, y: før.minY })));
    assert.ok(Math.abs(etter.w - før.w * 2) < 0.3, `bredde: ${før.w} → ${etter.w}`);
    assert.ok(Math.abs(etter.h - før.h * 2) < 0.3, `høyde: ${før.h} → ${etter.h}`);
});

test('aspektet bevares', () => {
    const figs = [rect({ id: 'a' }), circle({ id: 'b', position: { x: 50, y: 30 } })];
    const før = bboxOf(figs);
    for (const k of [0.5, 1.5, 3]) {
        const etter = bboxOf(apply(figs, uniformScalePatches(figs, k, { x: 0, y: 0 })));
        assert.ok(
            Math.abs(etter.w / etter.h - før.w / før.h) < 0.02,
            `faktor ${k}: ${før.w / før.h} → ${etter.w / etter.h}`,
        );
    }
});

test('ankeret står stille', () => {
    const figs = [rect({ id: 'a' }), circle({ id: 'b', position: { x: 50, y: 30 } })];
    const før = bboxOf(figs);
    const anker = { x: før.minX, y: før.minY };
    const etter = bboxOf(apply(figs, uniformScalePatches(figs, 2.5, anker)));
    assert.ok(Math.abs(etter.minX - anker.x) < 0.2, `minX: ${anker.x} → ${etter.minX}`);
    assert.ok(Math.abs(etter.minY - anker.y) < 0.2, `minY: ${anker.y} → ${etter.minY}`);
});

test('figurene beholder innbyrdes avstand, skalert', () => {
    const figs = [rect({ id: 'a' }), circle({ id: 'b', position: { x: 60, y: 0 } })];
    const etter = apply(figs, uniformScalePatches(figs, 2, { x: 0, y: 0 }));
    const a = etter.find(f => f.id === 'a')!;
    const b = etter.find(f => f.id === 'b')!;
    assert.equal(b.position.x - a.position.x, 120);
});

test('rotasjon, sides og mode røres ikke', () => {
    const fig = rect({ id: 'a', rotation: 37, mode: 'hole' });
    const poly: SketchFigure = { ...circle({ id: 'b' }), kind: 'polygon', sides: 7, starMode: true };
    const patches = uniformScalePatches([fig, poly], 2, { x: 0, y: 0 });
    assert.equal(patches.get('a')!.rotation, undefined);
    assert.equal(patches.get('a')!.mode, undefined);
    assert.equal(patches.get('b')!.sides, undefined);
    assert.equal(patches.get('b')!.starMode, undefined);
});

test('alle lengdemål skaleres — også cornerRadius og apexX', () => {
    const rr: SketchFigure = rect({ id: 'a', kind: 'roundedRect', cornerRadius: 4 });
    const tri: SketchFigure = { ...rect({ id: 'b' }), kind: 'triangle', apexX: -6 };
    const el: SketchFigure = { ...circle({ id: 'c' }), kind: 'ellipse', radiusX: 15, radiusY: 8, radius: undefined };
    const star: SketchFigure = { ...circle({ id: 'd' }), kind: 'polygon', innerRadius: 5 };
    const p = uniformScalePatches([rr, tri, el, star], 2, { x: 0, y: 0 });
    assert.equal(p.get('a')!.cornerRadius, 8);
    assert.equal(p.get('b')!.apexX, -12);
    assert.equal(p.get('c')!.radiusX, 30);
    assert.equal(p.get('c')!.radiusY, 16);
    assert.equal(p.get('d')!.innerRadius, 10);
});

test('minScaleFactor hindrer at den minste figuren forsvinner', () => {
    const figs = [rect({ id: 'a' }), circle({ id: 'b', radius: 2 })];
    const k = minScaleFactor(figs);
    const etter = apply(figs, uniformScalePatches(figs, k, { x: 0, y: 0 }));
    const minste = Math.min(...etter.map(smallestDimension));
    assert.ok(minste >= MIN_FIGURE_MM - 0.05, `minste mål ble ${minste}`);
});

test('ugyldig faktor gir ingen patcher', () => {
    const figs = [rect({ id: 'a' })];
    assert.equal(uniformScalePatches(figs, 0, { x: 0, y: 0 }).size, 0);
    assert.equal(uniformScalePatches(figs, -1, { x: 0, y: 0 }).size, 0);
    assert.equal(uniformScalePatches(figs, NaN, { x: 0, y: 0 }).size, 0);
});
