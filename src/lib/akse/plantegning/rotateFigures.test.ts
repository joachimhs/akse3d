import { test } from 'node:test';
import assert from 'node:assert/strict';
import { polygonize } from './polygonize.ts';
import { normalizeDegrees, rotatePatches } from './rotateFigures.ts';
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

/** Midten av utvalgets bbox — det widgeten bruker som dreiepunkt. */
function pivotOf(figs: SketchFigure[]) {
    const b = bboxOf(figs);
    return { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
}

function apply(figs: SketchFigure[], patches: Map<string, Partial<SketchFigure>>): SketchFigure[] {
    return figs.map(f => ({ ...f, ...(patches.get(f.id) ?? {}) }));
}

test('normalizeDegrees legger vinkelen i [0, 360)', () => {
    assert.equal(normalizeDegrees(0), 0);
    assert.equal(normalizeDegrees(45), 45);
    assert.equal(normalizeDegrees(360), 0);
    assert.equal(normalizeDegrees(370), 10);
    assert.equal(normalizeDegrees(-10), 350);
    assert.equal(normalizeDegrees(-370), 350);
    assert.equal(normalizeDegrees(NaN), 0);
});

test('positiv vinkel dreier mot klokken', () => {
    // Et punkt rett til høyre for dreiepunktet skal havne rett over det.
    const figs = [circle({ id: 'a', position: { x: 10, y: 0 } })];
    const etter = apply(figs, rotatePatches(figs, 90, { x: 0, y: 0 }));
    assert.ok(Math.abs(etter[0].position.x) < 1e-9, `x: ${etter[0].position.x}`);
    assert.ok(Math.abs(etter[0].position.y - 10) < 1e-9, `y: ${etter[0].position.y}`);
});

test('figurens egen vinkel følger med dreiningen', () => {
    const figs = [rect({ rotation: 30 })];
    const etter = apply(figs, rotatePatches(figs, 45, { x: 0, y: 0 }));
    assert.equal(etter[0].rotation, 75);
});

test('vinkelen holder seg i [0, 360) også etter flere dreininger', () => {
    let figs = [rect({ rotation: 350 })];
    figs = apply(figs, rotatePatches(figs, 20, { x: 0, y: 0 }));
    assert.equal(figs[0].rotation, 10);
    figs = apply(figs, rotatePatches(figs, -30, { x: 0, y: 0 }));
    assert.equal(figs[0].rotation, 340);
});

test('utvalget dreier som ett bilde: innbyrdes avstander er uendret', () => {
    const figs = [
        circle({ id: 'a', position: { x: 0, y: 0 } }),
        circle({ id: 'b', position: { x: 60, y: 0 } }),
        rect({ id: 'c', position: { x: 30, y: 40 } }),
    ];
    const pivot = pivotOf(figs);
    const etter = apply(figs, rotatePatches(figs, 37, pivot));

    const avstand = (f: SketchFigure[], i: number, j: number) =>
        Math.hypot(f[i].position.x - f[j].position.x, f[i].position.y - f[j].position.y);
    for (const [i, j] of [[0, 1], [0, 2], [1, 2]]) {
        assert.ok(
            Math.abs(avstand(etter, i, j) - avstand(figs, i, j)) < 0.15,
            `avstand ${i}-${j}: ${avstand(figs, i, j)} → ${avstand(etter, i, j)}`,
        );
    }
});

test('en kvart omdreining bytter bredde og høyde på utvalget', () => {
    const figs = [
        rect({ id: 'a', position: { x: 0, y: 0 } }),
        rect({ id: 'b', position: { x: 60, y: 0 } }),
    ];
    const før = bboxOf(figs);
    const etter = bboxOf(apply(figs, rotatePatches(figs, 90, pivotOf(figs))));
    assert.ok(Math.abs(etter.w - før.h) < 0.2, `bredde ${før.h} → ${etter.w}`);
    assert.ok(Math.abs(etter.h - før.w) < 0.2, `høyde ${før.w} → ${etter.h}`);
});

test('utvalget dreies om dreiepunktet: avstanden dit er uendret', () => {
    // Dette er selve definisjonen av en dreining. Merk at rammen rundt
    // utvalget *kan* flytte seg likevel: den er aksejustert, så en skrå
    // plassering gir en annen boks etterpå.
    const figs = [
        rect({ id: 'a', position: { x: 10, y: 10 } }),
        circle({ id: 'b', position: { x: 70, y: 50 } }),
    ];
    const pivot = pivotOf(figs);
    const etter = apply(figs, rotatePatches(figs, 63, pivot));
    const avstand = (f: SketchFigure) => Math.hypot(f.position.x - pivot.x, f.position.y - pivot.y);
    for (let i = 0; i < figs.length; i++) {
        assert.ok(
            Math.abs(avstand(etter[i]) - avstand(figs[i])) < 0.1,
            `figur ${i}: ${avstand(figs[i])} → ${avstand(etter[i])}`,
        );
    }
});

test('en full omdreining gir figurene tilbake der de var', () => {
    const figs = [rect({ id: 'a', position: { x: 12.3, y: -4.5 }, rotation: 17 })];
    const etter = apply(figs, rotatePatches(figs, 360, { x: 5, y: 5 }));
    assert.ok(Math.abs(etter[0].position.x - 12.3) < 0.11, `x: ${etter[0].position.x}`);
    assert.ok(Math.abs(etter[0].position.y + 4.5) < 0.11, `y: ${etter[0].position.y}`);
    assert.equal(etter[0].rotation, 17);
});

test('null graders dreining lar alt stå', () => {
    const figs = [rect({ position: { x: 7, y: 3 }, rotation: 20 })];
    const etter = apply(figs, rotatePatches(figs, 0, { x: 0, y: 0 }));
    assert.deepEqual(etter[0].position, { x: 7, y: 3 });
    assert.equal(etter[0].rotation, 20);
});

test('ugyldig vinkel gir ingen patcher i stedet for NaN-posisjoner', () => {
    assert.equal(rotatePatches([rect()], NaN, { x: 0, y: 0 }).size, 0);
});

test('posisjonene rundes til 0,1 mm, som resten av plantegningen', () => {
    const figs = [circle({ id: 'a', position: { x: 10, y: 0 } })];
    const etter = apply(figs, rotatePatches(figs, 37, { x: 0, y: 0 }));
    assert.equal(etter[0].position.x, Math.round(etter[0].position.x * 10) / 10);
    assert.equal(etter[0].position.y, Math.round(etter[0].position.y * 10) / 10);
});
