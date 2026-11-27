import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
    normalizeScribbleStroke,
    buildScribbleGeometryFromPaths,
    DEFAULT_SCRIBBLE_STROKE_MM,
    MIN_SCRIBBLE_STROKE_MM,
    MAX_SCRIBBLE_STROKE_MM,
} from './scribbleGeometry.ts';

test('uten verdi gir standardtykkelsen', () => {
    assert.equal(normalizeScribbleStroke(undefined), DEFAULT_SCRIBBLE_STROKE_MM);
    assert.equal(normalizeScribbleStroke(NaN), DEFAULT_SCRIBBLE_STROKE_MM);
});

test('runder til nærmeste 0,2 mm', () => {
    assert.equal(normalizeScribbleStroke(3.0), 3);
    assert.equal(normalizeScribbleStroke(3.1), 3.2);
    assert.equal(normalizeScribbleStroke(3.09), 3);
    assert.equal(normalizeScribbleStroke(1.3), 1.4);
    assert.equal(normalizeScribbleStroke(0.7), 0.8);
    assert.equal(normalizeScribbleStroke(2.5), 2.6);
});

test('resultatet er alltid et helt 0,2-trinn uten float-støy', () => {
    for (let i = 0; i <= 50; i++) {
        const v = normalizeScribbleStroke(MIN_SCRIBBLE_STROKE_MM + i * 0.2);
        assert.equal(v, Math.round(v * 10) / 10, `${v} har float-støy`);
        assert.ok(Number.isInteger(Math.round(v * 5)), `${v} er ikke et 0,2-trinn`);
    }
});

test('klemmes til gyldig område', () => {
    assert.equal(normalizeScribbleStroke(0), MIN_SCRIBBLE_STROKE_MM);
    assert.equal(normalizeScribbleStroke(-5), MIN_SCRIBBLE_STROKE_MM);
    assert.equal(normalizeScribbleStroke(999), MAX_SCRIBBLE_STROKE_MM);
});

/** Bredden på den ekstruderte streken, målt på tvers av en rett vannrett strek. */
function strokeDepth(strokeMm: number): number {
    // Rett strek langs X. Størrelsen får samme buffer-regel som ProjectStore,
    // så fit-skaleringen ikke forvrenger tykkelsen.
    const path = [-20, 0, 0, 0, 20, 0];
    const buffer = strokeMm;
    const geom = buildScribbleGeometryFromPaths(
        [path],
        [40 + buffer, 0 + buffer, 20],
        strokeMm,
    )!;
    geom.computeBoundingBox();
    const b = geom.boundingBox!;
    // three: Z er dybde etter rotateX i byggeren
    return b.max.z - b.min.z;
}

test('tykkelsen slår faktisk ut i geometrien', () => {
    for (const mm of [0.4, 1, 2, 3, 5]) {
        const d = strokeDepth(mm);
        assert.ok(Math.abs(d - mm) < 0.3, `${mm} mm strek ga ${d.toFixed(2)} mm dybde`);
    }
});

test('tykkere strek gir tykkere geometri', () => {
    assert.ok(strokeDepth(5) > strokeDepth(1));
});

test('ugyldig tykkelse inn i byggeren faller tilbake på standard', () => {
    const geom = buildScribbleGeometryFromPaths([[-20, 0, 20, 0]], [45, 5, 20], NaN);
    assert.ok(geom instanceof THREE.BufferGeometry);
});
