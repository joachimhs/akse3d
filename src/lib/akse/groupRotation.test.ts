import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { rotateShapesRigidly } from './groupRotation.ts';
import { applyTransform } from './shapes.ts';
import type { Shape } from '../models.ts';

const approx = (a: number, b: number, msg?: string) =>
  assert.ok(Math.abs(a - b) < 1e-2, `${msg ?? ''}: forventet ${b}, fikk ${a}`);

function worldBox(s: Shape): THREE.Box3 {
  const g = applyTransform(new THREE.BoxGeometry(s.size[0], s.size[2], s.size[1]), s);
  g.computeBoundingBox();
  const b = g.boundingBox!.clone();
  g.dispose();
  return b;
}

test('stiv grupperotasjon rundt alle tre akser bevarer innbyrdes posisjon mellom solid og hull', () => {
  const solid: Shape = {
    id: 's', kind: 'box', position: [0, 0, 10], rotation: [0, 0, 0],
    size: [40, 20, 20], color: '#fff', mode: 'solid', groupId: 'g1',
  };
  const hole: Shape = {
    id: 'h', kind: 'box', position: [10, 5, 15], rotation: [0, 0, 0],
    size: [10, 10, 10], color: '#f00', mode: 'hole', groupId: 'g1',
  };
  const pivot: [number, number, number] = [0, 0, 10];

  const distBefore = Math.hypot(
    hole.position[0] - solid.position[0],
    hole.position[1] - solid.position[1],
    hole.position[2] - solid.position[2],
  );

  for (const axis of [0, 1, 2] as const) {
    for (const deg of [45, 90, 135, 180, -90]) {
      const res = rotateShapesRigidly([solid, hole], axis, deg, pivot);
      const s2: Shape = { ...solid, ...res.get('s')! };
      const h2: Shape = { ...hole, ...res.get('h')! };

      // Innbyrdes avstand er eksakt bevart
      const distAfter = Math.hypot(
        h2.position[0] - s2.position[0],
        h2.position[1] - s2.position[1],
        h2.position[2] - s2.position[2],
      );
      approx(distAfter, distBefore, `avstand ved akse=${axis} deg=${deg}`);

      // Hullets senter i solidens lokale koordinatsystem er eksakt (10, 5, 5) før og etter!
      const qS = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(
          THREE.MathUtils.degToRad(s2.rotation[0]),
          THREE.MathUtils.degToRad(s2.rotation[1]),
          THREE.MathUtils.degToRad(s2.rotation[2]),
          'XYZ',
        ),
      );
      const relThree = new THREE.Vector3(
        h2.position[0] - s2.position[0],
        h2.position[2] - s2.position[2],
        -(h2.position[1] - s2.position[1]),
      ).applyQuaternion(qS.clone().invert());
      approx(relThree.x, 10, `lokal X ved akse=${axis} deg=${deg}`);
      approx(relThree.y, 5, `lokal Y (bruker Z) ved akse=${axis} deg=${deg}`);
      approx(relThree.z, -5, `lokal Z (-bruker Y) ved akse=${axis} deg=${deg}`);
    }
  }
});

test('kombinert rotasjon (først X=90°, så Y=90°) beholder hullet fastlåst i soliden', () => {
  const solid: Shape = {
    id: 's', kind: 'box', position: [0, 0, 10], rotation: [0, 0, 0],
    size: [40, 20, 20], color: '#fff', mode: 'solid', groupId: 'g1',
  };
  const hole: Shape = {
    id: 'h', kind: 'box', position: [0, 0, 18], rotation: [0, 0, 0],
    size: [10, 10, 6], color: '#f00', mode: 'hole', groupId: 'g1',
  };
  const pivot: [number, number, number] = [0, 0, 10];

  // Først 90° rundt X: hullet (som var på toppen z=+8 over senter) skal havne langs -Y (three +Z)
  const r1 = rotateShapesRigidly([solid, hole], 0, 90, pivot);
  const s1: Shape = { ...solid, ...r1.get('s')! };
  const h1: Shape = { ...hole, ...r1.get('h')! };

  // Deretter 90° rundt Y (three Y = opp): hullet skal dreie med soliden i horisontalplanet
  const r2 = rotateShapesRigidly([s1, h1], 1, 90, pivot);
  const s2: Shape = { ...s1, ...r2.get('s')! };
  const h2: Shape = { ...h1, ...r2.get('h')! };

  // Hullet skal fortsatt være helt inne i solidens bounding-boks langs de to tverraksene
  const bs = worldBox(s2);
  const bh = worldBox(h2);
  assert.ok(bh.intersectsBox(bs), 'hullet må fortsatt skjære soliden etter kombinert rotasjon');
  approx(Math.hypot(h2.position[0] - s2.position[0], h2.position[1] - s2.position[1], h2.position[2] - s2.position[2]), 8, 'avstand = 8');
});
