// Copyright (C) 2026 Skaperiet (Joachim Haagen Skeie)
// SPDX-License-Identifier: AGPL-3.0-only
// src/lib/akse/groupRotation.ts

import * as THREE from 'three';

export type Vec3 = [number, number, number];

export interface RotatableShape {
  id: string;
  position: Vec3;
  rotation: Vec3;
}

export interface RotatedTransform {
  position: Vec3;
  rotation: Vec3;
}

const clean = (n: number) => {
  const v = Math.round(n * 1e6) / 1e6;
  return Object.is(v, -0) ? 0 : v;
};

const AXIS_VECTORS: readonly [THREE.Vector3, THREE.Vector3, THREE.Vector3] = [
  new THREE.Vector3(1, 0, 0),
  new THREE.Vector3(0, 1, 0),
  new THREE.Vector3(0, 0, 1),
];

/**
 * Rotér et sett figurer (f.eks. en gruppe med solid + hull) som ett stivt legeme
 * `deltaDeg` grader rundt Three.js-verdensaksen `axis` (0=X, 1=Y, 2=Z — samme
 * aksekonvensjon som `applyTransform` i shapes.ts) om `pivot` (i bruker-rom).
 *
 * Både posisjonene og hver figurs egen orientering komponeres med kvaternioner,
 * så innbyrdes avstand og vinkel mellom solid og hull forblir eksakt uendret
 * uansett utgangsrotasjon og vinkel.
 */
export function rotateShapesRigidly(
  shapes: RotatableShape[],
  axis: 0 | 1 | 2,
  deltaDeg: number,
  pivot: Vec3,
): Map<string, RotatedTransform> {
  const out = new Map<string, RotatedTransform>();
  if (shapes.length === 0) return out;

  const qDelta = new THREE.Quaternion().setFromAxisAngle(
    AXIS_VECTORS[axis],
    THREE.MathUtils.degToRad(deltaDeg),
  );
  // bruker (x, y, z) → three (x, z, −y)
  const pivotThree = new THREE.Vector3(pivot[0], pivot[2], -pivot[1]);

  const euler = new THREE.Euler(0, 0, 0, 'XYZ');
  const qOld = new THREE.Quaternion();
  const qNew = new THREE.Quaternion();
  const posThree = new THREE.Vector3();

  for (const s of shapes) {
    // 1) Roter posisjon om pivot i Three.js-rom
    posThree.set(s.position[0], s.position[2], -s.position[1]);
    posThree.sub(pivotThree).applyQuaternion(qDelta).add(pivotThree);
    const position: Vec3 = [clean(posThree.x), clean(-posThree.z), clean(posThree.y)];

    // 2) Komponer orientering med verdensrotasjonen: qNew = qDelta * qOld
    euler.set(
      THREE.MathUtils.degToRad(s.rotation[0]),
      THREE.MathUtils.degToRad(s.rotation[1]),
      THREE.MathUtils.degToRad(s.rotation[2]),
      'XYZ',
    );
    qOld.setFromEuler(euler);
    qNew.copy(qDelta).multiply(qOld);
    euler.setFromQuaternion(qNew, 'XYZ');
    const rotation: Vec3 = [
      clean(THREE.MathUtils.radToDeg(euler.x)),
      clean(THREE.MathUtils.radToDeg(euler.y)),
      clean(THREE.MathUtils.radToDeg(euler.z)),
    ];

    out.set(s.id, { position, rotation });
  }

  return out;
}
