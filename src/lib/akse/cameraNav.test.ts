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

// ── Standardvisninger og «Tilpass» ──────────────────────────────────────────

import { cameraForView, cameraForFit, fitDistance, VIEW_DIRECTIONS, type StandardView } from './cameraNav.ts';

/** Sann hvis hele boksen er innenfor bildekanten sett fra posisjon/mål. */
function boxIsVisible(
    box: THREE.Box3,
    placement: { position: THREE.Vector3; target: THREE.Vector3 },
    aspect = VIEW_W / VIEW_H,
): boolean {
    const camera = new THREE.PerspectiveCamera(45, aspect, 1, 5000);
    camera.position.copy(placement.position);
    camera.lookAt(placement.target);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();

    const min = box.min, max = box.max;
    for (const x of [min.x, max.x]) {
        for (const y of [min.y, max.y]) {
            for (const z of [min.z, max.z]) {
                const p = new THREE.Vector3(x, y, z).project(camera);
                if (Math.abs(p.x) > 1 || Math.abs(p.y) > 1 || p.z > 1) return false;
            }
        }
    }
    return true;
}

const VIEWS: StandardView[] = ['home', 'top', 'front', 'back', 'right', 'left'];

test('alle standardvisninger får hele modellen innenfor bildet', () => {
    const box = new THREE.Box3(new THREE.Vector3(-40, 0, -25), new THREE.Vector3(40, 60, 25));
    for (const view of VIEWS) {
        const p = cameraForView(view, box, 45, VIEW_W / VIEW_H);
        assert.ok(boxIsVisible(box, p), `${view} skal vise hele boksen`);
    }
});

test('standardvisningene ser mot midten av modellen, ikke mot origo', () => {
    const box = new THREE.Box3(new THREE.Vector3(100, 10, 100), new THREE.Vector3(140, 50, 140));
    const senter = box.getCenter(new THREE.Vector3());
    for (const view of VIEWS) {
        const p = cameraForView(view, box, 45, VIEW_W / VIEW_H);
        assert.ok(p.target.distanceTo(senter) < 1e-6, `${view} skal sikte på midten`);
    }
});

test('retningen stemmer med navnet på visningen', () => {
    const box = new THREE.Box3(new THREE.Vector3(-10, -10, -10), new THREE.Vector3(10, 10, 10));
    const dir = (view: StandardView) =>
        cameraForView(view, box, 45, 1).position.sub(box.getCenter(new THREE.Vector3())).normalize();

    // three-rom: Y er opp, +Z er mot brukeren, +X er til høyre.
    assert.ok(dir('top').y > 0.99, 'ovenfra skal stå over modellen');
    assert.ok(dir('front').z > 0.99, 'forfra skal stå foran modellen');
    assert.ok(dir('back').z < -0.99);
    assert.ok(dir('right').x > 0.99);
    assert.ok(dir('left').x < -0.99);
    // Hjem står skrått over og foran — samme vinkel som ved oppstart.
    const hjem = dir('home');
    assert.ok(hjem.y > 0 && hjem.z > 0, 'hjem skal stå over og foran');
});

test('ovenfra står ikke nøyaktig i polen (azimut ville vært udefinert)', () => {
    const [, , z] = VIEW_DIRECTIONS.top;
    assert.ok(z !== 0, 'liten helling trengs for at rotasjon etterpå ikke spretter');
    assert.ok(Math.abs(z) < 0.1, 'men den skal ikke være synlig');
});

test('smalt vindu krever større avstand enn bredt (bredden blir det trange)', () => {
    const bredt = fitDistance(50, 45, 16 / 9);
    const smalt = fitDistance(50, 45, 9 / 16);
    assert.ok(smalt > bredt, `${smalt} skal være større enn ${bredt}`);
});

test('avstanden vokser proporsjonalt med modellen', () => {
    const liten = fitDistance(10, 45, 4 / 3);
    const stor = fitDistance(100, 45, 4 / 3);
    assert.ok(Math.abs(stor / liten - 10) < 1e-6, `${stor} / ${liten} skal være 10`);
});

test('tilpass beholder vinkelen kameraet står i', () => {
    const box = new THREE.Box3(new THREE.Vector3(-20, 0, -20), new THREE.Vector3(20, 40, 20));
    const position = new THREE.Vector3(300, 300, 0);
    const target = new THREE.Vector3(0, 0, 0);
    const retningFør = position.clone().sub(target).normalize();

    const p = cameraForFit(position, target, box, 45, VIEW_W / VIEW_H);
    const retningEtter = p.position.clone().sub(p.target).normalize();

    assert.ok(retningEtter.distanceTo(retningFør) < 1e-6, 'retningen skal være uendret');
    assert.ok(boxIsVisible(box, p), 'og hele modellen skal få plass');
});

test('tilpass zoomer inn når modellen er liten og kameraet står langt unna', () => {
    const box = new THREE.Box3(new THREE.Vector3(-5, 0, -5), new THREE.Vector3(5, 10, 5));
    const position = new THREE.Vector3(0, 2000, 2000);
    const target = new THREE.Vector3(0, 0, 0);
    const p = cameraForFit(position, target, box, 45, VIEW_W / VIEW_H);
    assert.ok(
        p.position.distanceTo(p.target) < position.distanceTo(target),
        'kameraet skal komme nærmere',
    );
});

test('tilpass tåler at kameraet står oppi målet', () => {
    const box = new THREE.Box3(new THREE.Vector3(-10, 0, -10), new THREE.Vector3(10, 20, 10));
    const samme = new THREE.Vector3(1, 1, 1);
    const p = cameraForFit(samme, samme.clone(), box, 45, VIEW_W / VIEW_H);
    assert.ok(Number.isFinite(p.position.x), 'ingen NaN når retningen er udefinert');
    assert.ok(boxIsVisible(box, p));
});

test('fitDistance tåler en tom modell uten å gi uendelig avstand', () => {
    const d = fitDistance(0, 45, 4 / 3);
    assert.ok(Number.isFinite(d) && d > 0, `${d} skal være et lite, endelig tall`);
});
