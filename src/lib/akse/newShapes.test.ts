import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildGeometry, defaultsForKind } from './shapes.ts';
import { countOpenEdges } from './manifold.ts';
import type { Shape, ShapeKind } from '../models.ts';

// Halvkule og flat smultring er omdreiningslegemer satt sammen av et profil.
// Det som kan gå galt er at formen ikke lukker seg (ikke printbar), eller at
// den vender vrangen ut (CSG trekker da fra feil side).

function figur(kind: ShapeKind, size: [number, number, number]): Shape {
    return {
        id: 'x', kind, position: [0, 0, 0], rotation: [0, 0, 0],
        size, color: '#4a90e2', mode: 'solid', groupId: null,
    };
}

/** Volum fra fortegnet trekantsum. Positivt = normalene peker utover. */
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

function bbox(geom: THREE.BufferGeometry) {
    geom.computeBoundingBox();
    const b = geom.boundingBox!;
    return {
        w: b.max.x - b.min.x,
        h: b.max.y - b.min.y,
        d: b.max.z - b.min.z,
        minY: b.min.y,
        maxY: b.max.y,
    };
}

for (const kind of ['hemisphere', 'halfTorus'] as const) {
    test(`${kind}: formen er lukket — ingen åpne kanter`, () => {
        const g = buildGeometry(figur(kind, [20, 20, 10]));
        // Sveis sammen like punkter først: Lathe deler ikke vertekser mellom
        // segmentene, så en rå telling ville sett hver kant som åpen.
        assert.equal(countOpenEdges(g), 0);
    });

    test(`${kind}: normalene peker utover`, () => {
        const g = buildGeometry(figur(kind, [20, 20, 10]));
        assert.ok(signedVolume(g) > 0, `volum ${signedVolume(g)} skal være positivt`);
    });

    test(`${kind}: fyller nøyaktig de målene som er oppgitt`, () => {
        const g = buildGeometry(figur(kind, [30, 24, 12]));
        const b = bbox(g);
        assert.ok(Math.abs(b.w - 30) < 0.01, `bredde ${b.w}`);
        assert.ok(Math.abs(b.d - 24) < 0.01, `dybde ${b.d}`);
        assert.ok(Math.abs(b.h - 12) < 0.01, `høyde ${b.h}`);
    });

    test(`${kind}: er sentrert om origo, som de andre figurene`, () => {
        const b = bbox(buildGeometry(figur(kind, [20, 20, 10])));
        assert.ok(Math.abs(b.minY + b.maxY) < 0.01, `y: ${b.minY}..${b.maxY}`);
    });
}

test('halvkule: bunnen er flat', () => {
    // Alle punkter på laveste nivå skal ligge i samme plan, og det skal være
    // mange av dem — en kuppel uten bunn ville bare hatt kantpunktene der.
    const g = buildGeometry(figur('hemisphere', [20, 20, 10]));
    const p = g.attributes.position;
    const b = bbox(g);
    let iBunnen = 0;
    for (let i = 0; i < p.count; i++) {
        if (Math.abs(p.getY(i) - b.minY) < 1e-6) iBunnen++;
    }
    assert.ok(iBunnen > 30, `bare ${iBunnen} punkter i bunnflaten`);
});

test('flat smultring: bunnen er flat, og hullet går helt igjennom', () => {
    const g = buildGeometry(figur('halfTorus', [40, 40, 10]));
    const b = bbox(g);
    const p = g.attributes.position;

    let iBunnen = 0;
    let minRadiusIBunnen = Infinity;
    for (let i = 0; i < p.count; i++) {
        if (Math.abs(p.getY(i) - b.minY) > 1e-6) continue;
        iBunnen++;
        minRadiusIBunnen = Math.min(minRadiusIBunnen, Math.hypot(p.getX(i), p.getZ(i)));
    }
    assert.ok(iBunnen > 30, `bare ${iBunnen} punkter i bunnflaten`);
    // Innerkanten ligger på ringradius − rørradius = (0,375 − 0,125) × 40 = 10.
    assert.ok(Math.abs(minRadiusIBunnen - 10) < 0.01, `innerkant ${minRadiusIBunnen}`);
});

test('toppen av den flate smultringen er rund, ikke flat', () => {
    // Bare ett punktsett helt øverst (midt på røret) — ellers hadde den vært
    // en flat skive med hull.
    const g = buildGeometry(figur('halfTorus', [40, 40, 10]));
    const p = g.attributes.position;
    const b = bbox(g);
    let iToppen = 0;
    for (let i = 0; i < p.count; i++) {
        if (Math.abs(p.getY(i) - b.maxY) < 1e-6) iToppen++;
    }
    assert.ok(iToppen > 0 && iToppen < p.count / 4, `${iToppen} av ${p.count} punkter på topp`);
});

test('standardstørrelsene gir en ekte halvkule og en ring som står på platen', () => {
    const halv = defaultsForKind('hemisphere');
    assert.deepEqual(halv.size, [20, 20, 10], 'diameter 20 og høyde 10 = halvkule');
    assert.equal(halv.position[2], 5, 'bunnen på arbeidsplaten');

    const ring = defaultsForKind('halfTorus');
    assert.deepEqual(ring.size, [40, 40, 10]);
    assert.equal(ring.position[2], 5);
});
