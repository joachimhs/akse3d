import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  rotatedHalfExtents,
  shapeHalfExtents,
  selectionBox,
  groundedDelta,
} from './resizeSelection.ts';
import { applyTransform } from './shapes.ts';
import { polygonize } from './plantegning/polygonize.ts';
import { csg2d } from './plantegning/sketchCsg.ts';
import type { Shape } from '../models.ts';
import type { SketchData } from './plantegning/sketchTypes.ts';

const approx = (actual: number, expected: number, msg?: string) => {
  assert.ok(
    Math.abs(actual - expected) < 1e-4,
    `${msg ?? ''}: forventet ${expected}, fikk ${actual}`,
  );
};

// Speiler extrudeSketch + computeSketchBbox for å verifisere direkte mot Three.js-geometri.
function extrudeForTest(data: SketchData): { geom: THREE.BufferGeometry; width: number; height: number } {
  const result = csg2d(data.figures.map(polygonize));
  assert.ok(result.length > 0, 'CSG-resultat skal ikke være tomt');

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const poly of result) {
    for (const [x, y] of poly[0]) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  const shapes = result.map((poly) => {
    const [outer, ...holes] = poly;
    const shape = new THREE.Shape(outer.map(([x, y]) => new THREE.Vector2(x, y)));
    for (const hole of holes) {
      shape.holes.push(new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, y))));
    }
    return shape;
  });

  const geom = new THREE.ExtrudeGeometry(shapes, {
    depth: data.extrudeHeight,
    bevelEnabled: false,
    curveSegments: 1,
  });
  geom.rotateX(-Math.PI / 2);
  geom.computeBoundingBox();
  const bbox = geom.boundingBox!;
  geom.translate(
    -(bbox.min.x + bbox.max.x) / 2,
    -(bbox.min.y + bbox.max.y) / 2,
    -(bbox.min.z + bbox.max.z) / 2,
  );
  return { geom, width: maxX - minX, height: maxY - minY };
}

test('urotert figur har halv-utstrekning lik size / 2', () => {
  assert.deepEqual(rotatedHalfExtents([60, 40, 10], [0, 0, 0]), [30, 20, 5]);
  assert.deepEqual(rotatedHalfExtents([60, 40, 10]), [30, 20, 5]);
});

test('90 graders rotasjon over X-aksen bytter dybde og høyde', () => {
  const [hx, hy, hz] = rotatedHalfExtents([60, 40, 10], [90, 0, 0]);
  approx(hx, 30, 'X uendret');
  approx(hy, 5, 'Y blir gammel høyde/2');
  approx(hz, 20, 'Z blir gammel dybde/2');
});

test('roterte halv-utstrekninger stemmer med applyTransform på BoxGeometry for alle vinkler', () => {
  const size: [number, number, number] = [50, 30, 12];
  const vinkler: [number, number, number][] = [
    [0, 0, 0],
    [90, 0, 0],
    [-90, 0, 0],
    [45, 0, 0],
    [135, 0, 0],
    [0, 90, 0],
    [0, 0, 90],
    [30, 45, 60],
  ];

  for (const rotation of vinkler) {
    const half = rotatedHalfExtents(size, rotation);
    const shape: Shape = {
      id: 'b',
      kind: 'box',
      position: [0, 0, half[2]],
      rotation,
      size,
      color: '#fff',
      mode: 'solid',
      groupId: null,
    };
    const geom = applyTransform(new THREE.BoxGeometry(size[0], size[2], size[1]), shape);
    geom.computeBoundingBox();
    const b = geom.boundingBox!;
    approx(b.min.y, 0, `bunn på platen for rot=${rotation.join(',')}`);
    approx(b.max.y, half[2] * 2, `topp for rot=${rotation.join(',')}`);
    approx(b.max.x - b.min.x, half[0] * 2, `bredde for rot=${rotation.join(',')}`);
    approx(b.max.z - b.min.z, half[1] * 2, `dybde for rot=${rotation.join(',')}`);
    geom.dispose();
  }
});

test('plantegning rotert over X-aksen: Z=0 legger bunnen nøyaktig på platen', () => {
  const skisser: { navn: string; data: SketchData }[] = [
    {
      navn: 'bred og flat (60×40, h=10)',
      data: {
        extrudeHeight: 10,
        figures: [
          { id: 'r', kind: 'rectangle', mode: 'solid', position: { x: 15, y: -10 }, rotation: 0, width: 60, height: 40 },
        ],
      },
    },
    {
      navn: 'smal og høy (60×6, h=40)',
      data: {
        extrudeHeight: 40,
        figures: [
          { id: 'r', kind: 'rectangle', mode: 'solid', position: { x: 0, y: 0 }, rotation: 0, width: 60, height: 6 },
        ],
      },
    },
    {
      navn: 'trekant (50×36, h=8)',
      data: {
        extrudeHeight: 8,
        figures: [
          { id: 't', kind: 'triangle', mode: 'solid', position: { x: 5, y: 12 }, rotation: 0, width: 50, height: 36 },
        ],
      },
    },
    {
      navn: 'firkant med hull som stikker utenfor og kapper av halve',
      data: {
        extrudeHeight: 10,
        figures: [
          { id: 's', kind: 'rectangle', mode: 'solid', position: { x: 0, y: 0 }, rotation: 0, width: 40, height: 40 },
          { id: 'h', kind: 'rectangle', mode: 'hole', position: { x: 0, y: 20 }, rotation: 0, width: 40, height: 40 },
        ],
      },
    },
  ];

  for (const { navn, data } of skisser) {
    const { geom: raw, width, height } = extrudeForTest(data);
    const size: [number, number, number] = [width, height, data.extrudeHeight];

    for (const rx of [0, 30, 45, 90, 135, 180, 270]) {
      const rotation: [number, number, number] = [rx, 0, 0];
      const halfZ = rotatedHalfExtents(size, rotation)[2];
      const shape: Shape = {
        id: 'sk',
        kind: 'sketch',
        position: [0, 0, halfZ], // Z=0 i bruker-koordinater
        rotation,
        size,
        color: '#fff',
        mode: 'solid',
        groupId: null,
        sketchData: data,
      };
      const transformed = applyTransform(raw, shape);
      transformed.computeBoundingBox();
      approx(
        transformed.boundingBox!.min.y,
        0,
        `${navn} ved rx=${rx}° skal ha bunn nøyaktig på platen (y=0)`,
      );
      transformed.dispose();
    }
    raw.dispose();
  }
});

test('selectionBox og groundedDelta tar hensyn til roterte figurer', () => {
  const member = {
    id: 'sk',
    position: [0, 0, 20] as [number, number, number],
    size: [60, 40, 10] as [number, number, number],
    rotation: [90, 0, 0] as [number, number, number],
  };
  const box = selectionBox([member])!;
  approx(box.min[2], 0, 'rotert bunn er på 0');
  approx(box.max[2], 40, 'rotert topp er på 40');
  assert.deepEqual(groundedDelta([member], [5, 0, -10]), [5, 0, 0]);
  const half = shapeHalfExtents(member);
  approx(half[0], 30, 'halfX');
  approx(half[1], 5, 'halfY');
  approx(half[2], 20, 'halfZ');
});
