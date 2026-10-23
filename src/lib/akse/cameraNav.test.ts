import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { orbitAroundTarget, panInScreenPlane, type OrbitTarget } from './cameraNav.ts';

const VIEW_W = 800;
const VIEW_H = 600;

/** Kamera + mål omtrent som Akse starter opp med (HOME_CAMERA_POS/TARGET). */
function setup(): { camera: THREE.PerspectiveCamera; controls: OrbitTarget } {
    const camera = new THREE.PerspectiveCamera(45, VIEW_W / VIEW_H, 1, 5000);
    camera.position.set(0, 200, 280);
    const controls: OrbitTarget = {
        target: new THREE.Vector3(0, 30, 0),
        minPolarAngle: 0,
        maxPolarAngle: Math.PI,
    };
    orbitAroundTarget(camera, controls, 0, 0);  // samme lookAt som ved oppstart
    return { camera, controls };
}

function spherical(camera: THREE.Camera, controls: OrbitTarget): THREE.Spherical {
    return new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
}

/** Hvor punktet p havner på skjermen, i piksler fra øvre venstre hjørne. */
function toScreen(p: THREE.Vector3, camera: THREE.PerspectiveCamera): { x: number; y: number } {
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    const ndc = p.clone().project(camera);
    return { x: ((ndc.x + 1) / 2) * VIEW_W, y: ((1 - ndc.y) / 2) * VIEW_H };
}

test('orbit dreier azimut med motsatt fortegn (som OrbitControls-dragning)', () => {
    const { camera, controls } = setup();
    const before = spherical(camera, controls);
    orbitAroundTarget(camera, controls, Math.PI / 6, 0);
    const after = spherical(camera, controls);
    assert.ok(Math.abs(after.theta - (before.theta - Math.PI / 6)) < 1e-9);
    assert.ok(Math.abs(after.phi - before.phi) < 1e-9);
});

test('orbit beholder avstanden til målet, og målet står stille', () => {
    const { camera, controls } = setup();
    const distance = camera.position.distanceTo(controls.target);
    orbitAroundTarget(camera, controls, 1.2, -0.4);
    assert.ok(Math.abs(camera.position.distanceTo(controls.target) - distance) < 1e-6);
    assert.deepEqual(controls.target.toArray(), [0, 30, 0]);
});

test('orbit ser fortsatt på målet etterpå', () => {
    const { camera, controls } = setup();
    orbitAroundTarget(camera, controls, 0.8, 0.5);
    camera.updateMatrixWorld();
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const toTarget = controls.target.clone().sub(camera.position).normalize();
    assert.ok(forward.angleTo(toTarget) < 1e-6);
});

test('positiv polar løfter kameraet, negativ senker det', () => {
    const { camera, controls } = setup();
    const y = camera.position.y;
    orbitAroundTarget(camera, controls, 0, 0.3);   // som å dra nedover i scenen
    assert.ok(camera.position.y > y, 'kameraet skal stige');
    orbitAroundTarget(camera, controls, 0, -0.6);  // som å dra oppover
    assert.ok(camera.position.y < y, 'kameraet skal synke');
});

test('orbit stopper før polene, uansett hvor langt man drar', () => {
    const { camera, controls } = setup();
    orbitAroundTarget(camera, controls, 0, 100);    // rett over målet
    const top = spherical(camera, controls);
    assert.ok(top.phi > 0 && top.phi <= 1e-3 + 1e-9, `phi=${top.phi}`);
    orbitAroundTarget(camera, controls, 0, -100);   // rett under målet
    const bottom = spherical(camera, controls);
    assert.ok(bottom.phi >= Math.PI - 1e-3 - 1e-9 && bottom.phi < Math.PI, `phi=${bottom.phi}`);
});

test('orbit respekterer OrbitControls egne polar-grenser', () => {
    const { camera, controls } = setup();
    controls.minPolarAngle = 0.6;
    controls.maxPolarAngle = 1.2;
    orbitAroundTarget(camera, controls, 0, 5);
    assert.ok(Math.abs(spherical(camera, controls).phi - 0.6) < 1e-9);
    orbitAroundTarget(camera, controls, 0, -5);
    assert.ok(Math.abs(spherical(camera, controls).phi - 1.2) < 1e-9);
});

test('pan flytter kamera og mål like langt, på tvers av blikkretningen', () => {
    const { camera, controls } = setup();
    const camBefore = camera.position.clone();
    const targetBefore = controls.target.clone();
    const viewDir = targetBefore.clone().sub(camBefore);

    panInScreenPlane(camera, controls, 40, -25, VIEW_H);

    const camDelta = camera.position.clone().sub(camBefore);
    const targetDelta = controls.target.clone().sub(targetBefore);
    assert.ok(camDelta.distanceTo(targetDelta) < 1e-9, 'kamera og mål skal flytte seg likt');
    assert.ok(camDelta.length() > 0);
    assert.ok(Math.abs(camDelta.dot(viewDir)) < 1e-6, 'panoreringen skal ikke zoome');
    assert.ok(Math.abs(camera.position.distanceTo(controls.target) - camBefore.distanceTo(targetBefore)) < 1e-6);
});

test('ett pan-steg flytter visningen akkurat så mange piksler som bedt om', () => {
    const { camera, controls } = setup();
    // Et punkt i målets dybde: det skal gli 48 px mot venstre når kameraet
    // flyttes 48 px mot høyre, og 48 px ned når kameraet flyttes 48 px opp.
    const probe = controls.target.clone();
    const before = toScreen(probe, camera);

    panInScreenPlane(camera, controls, 48, 0, VIEW_H);
    const afterX = toScreen(probe, camera);
    assert.ok(Math.abs(afterX.x - (before.x - 48)) < 0.5, `x: ${before.x} → ${afterX.x}`);
    assert.ok(Math.abs(afterX.y - before.y) < 0.5);

    panInScreenPlane(camera, controls, 0, 48, VIEW_H);
    const afterY = toScreen(probe, camera);
    assert.ok(Math.abs(afterY.y - (before.y + 48)) < 0.5, `y: ${before.y} → ${afterY.y}`);
    assert.ok(Math.abs(afterY.x - afterX.x) < 0.5);
});

test('pan-steget skalerer med avstanden til målet (samme fart uansett zoom)', () => {
    const { camera, controls } = setup();
    const near = camera.position.clone();
    panInScreenPlane(camera, controls, 100, 0, VIEW_H);
    const nearStep = camera.position.distanceTo(near);

    const far = setup();
    far.camera.position.multiplyScalar(2);  // dobbelt så langt unna målet
    const farBefore = far.camera.position.clone();
    panInScreenPlane(far.camera, far.controls, 100, 0, VIEW_H);
    const farStep = far.camera.position.distanceTo(farBefore);

    assert.ok(farStep > nearStep * 1.5, `${farStep} skal være tydelig større enn ${nearStep}`);
});
