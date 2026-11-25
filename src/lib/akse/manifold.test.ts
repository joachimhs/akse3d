import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Brush, Evaluator, ADDITION, SUBTRACTION } from 'three-bvh-csg';
import { makeManifold, countOpenEdges } from './manifold.ts';

/** Volum fra fortegnet trekantsum — skal være uendret av en T-kryss-splitt. */
function signedVolume(geom: THREE.BufferGeometry): number {
    const g = geom.index ? geom.toNonIndexed() : geom;
    const p = g.attributes.position;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    let v = 0;
    for (let i = 0; i < p.count; i += 3) {
        a.fromBufferAttribute(p, i);
        b.fromBufferAttribute(p, i + 1);
        c.fromBufferAttribute(p, i + 2);
        v += a.dot(b.clone().cross(c)) / 6;
    }
    if (g !== geom) g.dispose();
    return v;
}

function boolean(a: THREE.BufferGeometry, b: THREE.BufferGeometry, op: number): THREE.BufferGeometry {
    const brushA = new (Brush as any)(a); brushA.updateMatrixWorld();
    const brushB = new (Brush as any)(b); brushB.updateMatrixWorld();
    return (new Evaluator().evaluate(brushA, brushB, op) as any).geometry as THREE.BufferGeometry;
}

/** To overlappende bokser — samme situasjon som en gruppe i Akse. */
function unionAvToBokser(): THREE.BufferGeometry {
    const a = new THREE.BoxGeometry(20, 20, 20);
    const b = new THREE.BoxGeometry(20, 20, 20).translate(15, 0, 0);
    return boolean(a, b, ADDITION);
}

test('en uberørt primitiv er allerede manifold', () => {
    const boks = new THREE.BoxGeometry(20, 20, 20);
    assert.equal(countOpenEdges(boks), 0);
    const res = makeManifold(boks);
    assert.equal(res.repaired, false);
    assert.equal(res.geometry, boks, 'uendret geometri skal returneres som den er');
});

test('CSG-union etterlater åpne kanter', () => {
    assert.ok(countOpenEdges(unionAvToBokser()) > 0,
        'forutsetningen for fiksen: three-bvh-csg gir ikke manifold output');
});

test('makeManifold lukker alle kantene i en union', () => {
    const res = makeManifold(unionAvToBokser());
    assert.ok(res.openEdgesBefore > 0);
    assert.equal(res.openEdgesAfter, 0);
    assert.equal(countOpenEdges(res.geometry), 0);
});

test('makeManifold lukker alle kantene i en subtraksjon (hull)', () => {
    const plate = new THREE.BoxGeometry(60, 10, 60);
    const pinne = new THREE.CylinderGeometry(8, 8, 40, 32);
    const res = makeManifold(boolean(plate, pinne, SUBTRACTION));
    assert.ok(res.openEdgesBefore > 0);
    assert.equal(res.openEdgesAfter, 0);
});

test('volumet er uendret — splitting flytter ingen flater', () => {
    const union = unionAvToBokser();
    const før = signedVolume(union);
    const etter = signedVolume(makeManifold(union).geometry);
    assert.ok(Math.abs(etter - før) < 1e-3, `volum endret seg: ${før} → ${etter}`);
});

test('input-geometrien muteres ikke', () => {
    const union = unionAvToBokser();
    const antallFør = union.attributes.position.count;
    makeManifold(union);
    assert.equal(union.attributes.position.count, antallFør);
});

test('resultatet har normaler, så STLExporter kan skrive fasettnormaler', () => {
    const res = makeManifold(unionAvToBokser());
    assert.ok(res.geometry.attributes.normal, 'normal-attributt mangler');
});
