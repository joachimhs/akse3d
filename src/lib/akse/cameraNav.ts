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

// ── Standardvisninger og «Tilpass» ──────────────────────────────────────────
// Scenen er Y-opp (three), mens brukerens figurer er Z-opp: three (x, y, z) =
// bruker (x, z, −y). Retningene under er derfor i three-rom, men navngitt slik
// brukeren ser det — «forfra» er den veien kameraet står ved oppstart.

export type StandardView = 'home' | 'top' | 'front' | 'back' | 'right' | 'left';

/**
 * Retningen fra målet ut til kameraet, per visning.
 *
 * «Ovenfra» har en bitteliten helling bakover: står kameraet nøyaktig i polen,
 * er azimut udefinert, og OrbitControls spretter til en vilkårlig vinkel første
 * gang brukeren drar.
 */
export const VIEW_DIRECTIONS: Record<StandardView, readonly [number, number, number]> = {
  home: [0, 170, 280],
  top: [0, 1, 0.02],
  front: [0, 0, 1],
  back: [0, 0, -1],
  right: [1, 0, 0],
  left: [-1, 0, 0],
};

/** Litt luft rundt modellen, så den ikke klistrer seg til kanten av lerretet. */
const FIT_MARGIN = 1.18;

/**
 * Avstanden som skal til for at en kule med radius `radius` får plass i bildet.
 * Både høyde og bredde må holde — på et bredt vindu er høyden det trange, på et
 * smalt er det bredden.
 */
export function fitDistance(radius: number, fovDeg: number, aspect: number): number {
  const r = Math.max(radius, 0.001);
  const vFov = THREE.MathUtils.degToRad(fovDeg);
  const safeAspect = Math.max(aspect, 0.001);
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * safeAspect);
  const distV = r / Math.sin(vFov / 2);
  const distH = r / Math.sin(hFov / 2);
  return Math.max(distV, distH) * FIT_MARGIN;
}

/**
 * Hvor kameraet skal stå for å se `box` fra `view`.
 *
 * `view: 'home'`-retningen er startvinkelen; alle visningene zoomer samtidig ut
 * til hele boksen er synlig, slik at «ovenfra» på en liten figur ikke lander
 * like langt unna som «ovenfra» på en full arbeidsplate.
 */
export function cameraForView(
  view: StandardView,
  box: THREE.Box3,
  fovDeg: number,
  aspect: number,
): { position: THREE.Vector3; target: THREE.Vector3 } {
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const dir = new THREE.Vector3(...VIEW_DIRECTIONS[view]).normalize();
  const distance = fitDistance(sphere.radius, fovDeg, aspect);
  return {
    target: sphere.center.clone(),
    position: sphere.center.clone().add(dir.multiplyScalar(distance)),
  };
}

/**
 * Som cameraForView, men beholder vinkelen kameraet alt står i — «Tilpass»
 * skal zoome ut, ikke snu scenen rundt mens brukeren ser på.
 */
export function cameraForFit(
  currentPosition: THREE.Vector3,
  currentTarget: THREE.Vector3,
  box: THREE.Box3,
  fovDeg: number,
  aspect: number,
): { position: THREE.Vector3; target: THREE.Vector3 } {
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const offset = currentPosition.clone().sub(currentTarget);
  // Står kameraet (nesten) oppi målet, finnes det ingen retning å beholde.
  const dir =
    offset.lengthSq() > 1e-6
      ? offset.normalize()
      : new THREE.Vector3(...VIEW_DIRECTIONS.home).normalize();
  const distance = fitDistance(sphere.radius, fovDeg, aspect);
  return {
    target: sphere.center.clone(),
    position: sphere.center.clone().add(dir.multiplyScalar(distance)),
  };
}
