// Copyright (C) 2026 Skaperiet (Joachim Haagen Skeie)
// SPDX-License-Identifier: AGPL-3.0-only
// @skaperiet/akse — kamerabevegelsene bak navigasjons-widgeten (ViewControls).
// Rene funksjoner på et kamera + et orbit-mål, så de kan testes uten DOM.
// De flytter kun kameraet (og målet): OrbitControls utleder sine egne kule-
// koordinater fra camera.position, og plukker opp endringen ved neste update().
import * as THREE from 'three';

/** Det kamerabevegelsene trenger fra OrbitControls. */
export interface OrbitTarget {
  target: THREE.Vector3;
  minPolarAngle: number;
  maxPolarAngle: number;
}

/** Hvor nær polene kameraet får komme — ellers vipper visningen rundt. */
const POLAR_EPSILON = 1e-3;

/**
 * Roter kameraet rundt målet. Fortegnene er de samme som OrbitControls bruker
 * ved dragning i scenen (positiv azimut = som å dra mot høyre, positiv polar =
 * som å dra nedover), slik at widgeten føles som å dra i selve scenen.
 */
export function orbitAroundTarget(
  camera: THREE.Camera,
  controls: OrbitTarget,
  deltaAzimuth: number,
  deltaPolar: number,
): void {
  const offset = camera.position.clone().sub(controls.target);
  const spherical = new THREE.Spherical().setFromVector3(offset);
  spherical.theta -= deltaAzimuth;
  spherical.phi -= deltaPolar;

  const minPhi = Math.max(controls.minPolarAngle, POLAR_EPSILON);
  const maxPhi = Math.min(controls.maxPolarAngle, Math.PI - POLAR_EPSILON);
  spherical.phi = Math.min(maxPhi, Math.max(minPhi, spherical.phi));

  camera.position.copy(controls.target).add(offset.setFromSpherical(spherical));
  camera.lookAt(controls.target);
}

/**
 * Flytt kameraet og målet sidelengs/opp-ned i skjermplanet. dxPx/dyPx er
 * piksler: +dx flytter kameraet mot høyre, +dy oppover. Pikslene regnes om til
 * verdensenheter ut fra avstanden til målet, så panoreringen føles like rask
 * uansett hvor langt ut man har zoomet — samme matte som OrbitControls' pan.
 */
export function panInScreenPlane(
  camera: THREE.PerspectiveCamera,
  controls: OrbitTarget,
  dxPx: number,
  dyPx: number,
  viewportHeightPx: number,
): void {
  const distance = camera.position.distanceTo(controls.target);
  const height = Math.max(viewportHeightPx, 1);
  // Verdensenheter per piksel i dybden der målet ligger.
  const worldPerPx = (2 * distance * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / height;

  camera.updateMatrixWorld();
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  const delta = right.multiplyScalar(dxPx * worldPerPx).add(up.multiplyScalar(dyPx * worldPerPx));

  camera.position.add(delta);
  controls.target.add(delta);
}
