<!-- Copyright (C) 2026 Skaperiet (Joachim Haagen Skeie) — SPDX-License-Identifier: AGPL-3.0-only -->
<!-- src/lib/components/akse/SceneCanvas.svelte -->
<script lang="ts">
  import { getContext, onMount, onDestroy, untrack } from 'svelte';
  import * as THREE from 'three';
  import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
  import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
  import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
  import { Line2 } from 'three/examples/jsm/lines/Line2.js';
  import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
  import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
  import { ProjectStore, STORE_CONTEXT_KEY } from '$lib/akse/ProjectStore.svelte';
  import { CsgEngine, CSG_ENGINE_CONTEXT_KEY, buildShapeGeometry, type CompiledMesh } from '$lib/akse/csgEngine';
  import { isFontLoaded, onFontLoaded } from '$lib/akse/textGeometry';
  import { buildGeometry, defaultsForKind, applyTransform } from '$lib/akse/shapes';
  import { shapeHalfExtents } from '$lib/akse/resizeSelection';
  import { rotateShapesRigidly } from '$lib/akse/groupRotation';
  import {
    placeDimStack,
    type DimStackSide,
    type ScreenPoint,
  } from '$lib/akse/dimStackLayout';
  import {
    orbitAroundTarget,
    panInScreenPlane,
    cameraForView,
    cameraForFit,
    type StandardView,
  } from '$lib/akse/cameraNav';
  import {
    snapTargets,
    snapOffset,
    unionBounds,
    translateBounds,
    type Bounds,
    type SnapTarget,
    type SnapHit,
  } from '$lib/akse/snapFaces';
  import {
    selectionBox,
    handlePositions,
    anchorFor,
    draggedCorner,
    groundedDelta,
    groundedDeltaForBox,
    resizeFactors,
    resizeSelection,
    type HandleId,
    type ResizeMember,
    type SelectionBox,
  } from '$lib/akse/resizeSelection';
  import { createRenderer, webglFailureReason } from '$lib/akse/webgl';
  import type { Shape, ShapeKind } from '$lib/models';
  import { getAkseConfig } from '$lib/config';
  import { interpolate } from '$lib/texts';
  import ViewControls from './ViewControls.svelte';

  const config = getAkseConfig();
  const store = getContext<ProjectStore>(STORE_CONTEXT_KEY);
  // Delt CsgEngine — opprettet og eid av Akse.svelte. Gjenbrukes av STL-eksporten,
  // så geometrien ikke må re-kompileres fra bunnen av ved nedlasting.
  const csgEngine = getContext<CsgEngine>(CSG_ENGINE_CONTEXT_KEY);

  // Bakgrunnsfarger for de to scene-temaene (styres av toggle i TopBar).
  const SCENE_BG = { dark: 0x2a2a2a, light: 0xf2f4f7 } as const;

  // Kameraets startvinkel (Hjem). Brukes både ved oppsett og av resetCameraView().
  // Løftet Y gir et tydeligere ovenfra-perspektiv på arbeidsplaten ved oppstart.
  const HOME_CAMERA_POS: [number, number, number] = [0, 200, 280];
  const HOME_CAMERA_TARGET: [number, number, number] = [0, 30, 0];

  let containerEl: HTMLDivElement;
  let renderer: THREE.WebGLRenderer;
  // Satt når maskinen ikke kan gi oss WebGL i det hele tatt: da bygges ingen
  // scene, og brukeren får en forklaring i stedet for en tom flate.
  let webglUnavailable = $state(false);
  let scene: THREE.Scene;
  let camera: THREE.PerspectiveCamera;
  let controls: OrbitControls;
  let frameId: number | null = null;
  let resizeObserver: ResizeObserver;
  let shapeRoot: THREE.Group;
  let rebuildTimer: ReturnType<typeof setTimeout> | null = null;
  let transformControls: TransformControls;
  let gizmoTarget: THREE.Object3D | null = null;
  let gizmoMode = $state<'translate' | 'rotate' | 'scale'>('translate');
  let labelRenderer: CSS2DRenderer;
  let dimensionRoot: THREE.Group;
  let isDragging = false;
  let dragShapeId: string | null = null;
  let dragOffset = new THREE.Vector3();
  let dragPlane = new THREE.Plane();

  // Group-drag state: når man drar en gruppe, husk start-posisjoner for alle medlemmer
  let groupDragStartPositions = new Map<string, [number, number, number]>();

  // ── Snapping mot flatene på andre figurer ─────────────────────────────────
  // Kandidatene samles én gang når draget starter: de endrer seg ikke mens man
  // drar, og å regne dem ut på nytt for hver musebevegelse ville vært den
  // dyreste delen av hele draget på en gammel maskin.
  let snapToFaces = $state(true);
  let altHeld = false;              // Alt slår snappingen av mens man drar
  let dragSnapTargets: SnapTarget[] = [];
  let dragStartBounds: Bounds | null = null;
  let snapRoot: THREE.Group;        // guide-linjene som viser hva som traff
  let overlapRoot: THREE.Group;     // markering der et løst hull overlapper en figur
  let gizmoStartPos: [number, number, number] | null = null;
  /** Posisjonene til alle valgte figurer da gizmo-draget startet. */
  let gizmoStartShapes = new Map<string, [number, number, number]>();
  /** Samme utvalg som boks — brukes til å stoppe draget ved arbeidsplaten
   *  (inkluderer sann CSG-boks for grupper der et hull har kuttet bunnen). */
  let gizmoStartBox: { min: [number, number, number]; max: [number, number, number] } | null = null;

  // Rotate-drag state (når gizmoMode === 'rotate' og bruker drar på buepil eller mesh)
  let isRotating = false;
  let rotateShapeId: string | null = null;
  let rotateStartX = 0;
  let rotateStartDeg = 0;
  let rotateAxis = $state<0 | 1 | 2>(1);  // 1=Snu flatt på platen (Three.js Y), 0=Vipp ↕ (X), 2=Vipp ↔ (Z)
  // Rotasjons-snap bor i store.rotateSnapDeg (deles med Egenskaper-panelet)
  let moveSnapMm = $state<number>(1);  // 0.1 / 0.5 / 1 / 10 — steg ved piltast-flytting + gizmo-snap

  // Barnevennlig akse-definisjon for rotering: «Snu» (grønn, flatt på platen) først!
  const ROTATE_AXES: { axis: 0 | 1 | 2; labelKey: 'sceneRotateSpin' | 'sceneRotateTiltFront' | 'sceneRotateTiltSide'; cls: string; color: string; hex: number }[] = [
    { axis: 1, labelKey: 'sceneRotateSpin',      cls: 'axis-y', color: '#16a34a', hex: 0x16a34a },
    { axis: 0, labelKey: 'sceneRotateTiltFront', cls: 'axis-x', color: '#dc2626', hex: 0xdc2626 },
    { axis: 2, labelKey: 'sceneRotateTiltSide',  cls: 'axis-z', color: '#2563eb', hex: 0x2563eb },
  ];
  const rotateAxisDef = (axis: 0 | 1 | 2) => ROTATE_AXES.find((a) => a.axis === axis) ?? ROTATE_AXES[0];

  // 3D-buepiler rundt valgt figur/gruppe (Tinkercad-stil) + live grad-merke under drag.
  let rotArcRoot: THREE.Group;
  let hoveredArcAxis = $state<0 | 1 | 2 | null>(null);
  let arcDragBadge = $state<{ x: number; y: number; deg: number; axis: 0 | 1 | 2 } | null>(null);
  let arcDragState: {
    axis: 0 | 1 | 2;
    pivot: [number, number, number];
    pivotThree: THREE.Vector3;
    screenTangent: { x: number; y: number };
    startClientX: number;
    startClientY: number;
    startShapes: Array<{ id: string; position: [number, number, number]; rotation: [number, number, number] }>;
    startSliderAngle: number;
    lastSnapped: number;
  } | null = null;

  // Gruppe-rotasjon: husk start-posisjoner OG start-rotasjoner for alle medlemmer + senter
  let groupRotateStartShapes = new Map<string, { position: [number, number, number]; rotation: [number, number, number] }>();
  let groupRotateCenter: [number, number, number] = [0, 0, 0];
  let groupRotateStartSliderAngle = 0;

  // Slider-vinkel for grupperte / flere valgte figurer: spore direkte i [0, 360)
  // i stedet for å lese Euler-vinkelen tilbake fra kvaternion-dekomponering (som
  // hopper ved ±90° på Y-aksen pga. kanonisk Euler-intervall).
  let groupSliderAngle = $state(0);
  let lastGroupSliderKey = '';
  let sliderStartShapes: Array<{ id: string; position: [number, number, number]; rotation: [number, number, number] }> | null = null;
  let sliderStartPivot: [number, number, number] = [0, 0, 0];
  let sliderStartAngle = 0;
  let sliderTxOpen = $state(false);

  $effect(() => {
    const key = [...store.selectedIds].sort().join(',') + '|' + rotateAxis;
    if (key !== lastGroupSliderKey) {
      lastGroupSliderKey = key;
      const sel = untrack(() => store.selectedShapes());
      if (sel.length === 1) {
        const raw = sel[0].rotation[rotateAxis] ?? 0;
        groupSliderAngle = ((raw % 360) + 360) % 360;
      } else {
        groupSliderAngle = 0;
      }
    }
  });

  // Ghost-preview state for click-to-place
  let previewMesh: THREE.Mesh | null = null;

  // Skygge-figurer for juster/fordel-hover (store.alignPreview)
  let alignGhostGroup: THREE.Group | null = null;

  function disposeAlignGhosts() {
    if (!alignGhostGroup) return;
    scene?.remove(alignGhostGroup);
    for (const child of alignGhostGroup.children) {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    }
    alignGhostGroup = null;
  }

  // Tegn skygge-figurer på posisjonene figurene ville fått, mens brukeren
  // hovrer en Juster/Fordel-knapp i panelet.
  $effect(() => {
    const preview = store.alignPreview;
    disposeAlignGhosts();
    if (!preview || !scene) return;

    const group = new THREE.Group();
    for (const [id, pos] of preview) {
      const shape = store.project.shapes.find((s) => s.id === id);
      if (!shape) continue;
      let geom: THREE.BufferGeometry | null = null;
      try {
        geom = buildShapeGeometry(shape);
      } catch {
        geom = null;
      }
      if (!geom) continue;
      const transformed = applyTransform(geom, { ...shape, position: pos });
      geom.dispose();
      const mat = new THREE.MeshStandardMaterial({
        color: shape.color || '#4a90e2',
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
      });
      group.add(new THREE.Mesh(transformed, mat));
    }
    scene.add(group);
    alignGhostGroup = group;
  });

  // Rubber-band (drag-rectangle) selection state
  let isBoxSelecting = $state(false);
  let boxStartX = $state(0);
  let boxStartY = $state(0);
  let boxEndX = $state(0);
  let boxEndY = $state(0);
  let boxSelectShiftKey = false;
  const showBoxSelect = $derived(isBoxSelecting);

  onMount(() => {
    if (!setupScene()) {
      // Ingen WebGL-kontekst. setupScene() rakk ikke å sette scene/shapeRoot, så
      // alle $effect-ene under faller gjennom sine egne null-sjekker.
      webglUnavailable = true;
      return;
    }
    startRenderLoop();
    setupResize();

    // Detect input type on first interaction
    containerEl.addEventListener('pointerdown', detectPointerType, { once: true });
    // Capture-fasen kjører før TransformControls' egen lytter på samme element:
    // ligger pekeren på et dra-håndtak, skal håndtaket ha trykket, ikke gizmoen.
    renderer.domElement.addEventListener('pointerdown', claimPointerForHandle, true);
    renderer.domElement.addEventListener('pointerdown', handleSelectClick);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);
    renderer.domElement.addEventListener('pointercancel', handlePointerUp);
    renderer.domElement.addEventListener('dblclick', handleDoubleClick);
    window.addEventListener('keydown', handleKeyDown);
    // Alt-tasten slår snappingen av underveis. Begge retninger må spores, og
    // blur i tillegg: slipper man Alt i et annet vindu, kommer det ingen keyup.
    window.addEventListener('keydown', trackAlt);
    window.addEventListener('keyup', trackAlt);
    window.addEventListener('blur', releaseAlt);
    // Scroll lytter i capture-fasen: scroll-eventer fra en host-forelder
    // bobler ikke, men de passerer window på vei ned.
    window.addEventListener('scroll', scheduleBottomInsetMeasure, { capture: true, passive: true });
    window.addEventListener('resize', scheduleBottomInsetMeasure);
    scheduleBottomInsetMeasure();
  });

  onDestroy(() => {
    window.removeEventListener('keydown', handleKeyDown);
    window.removeEventListener('keydown', trackAlt);
    window.removeEventListener('keyup', trackAlt);
    window.removeEventListener('blur', releaseAlt);
    window.removeEventListener('scroll', scheduleBottomInsetMeasure, { capture: true });
    window.removeEventListener('resize', scheduleBottomInsetMeasure);
    if (bottomInsetRaf !== null) cancelAnimationFrame(bottomInsetRaf);
    renderer?.domElement.removeEventListener('pointerdown', claimPointerForHandle, true);
    renderer?.domElement.removeEventListener('pointerdown', handleSelectClick);
    renderer?.domElement.removeEventListener('pointermove', handlePointerMove);
    renderer?.domElement.removeEventListener('pointerup', handlePointerUp);
    renderer?.domElement.removeEventListener('pointercancel', handlePointerUp);
    renderer?.domElement.removeEventListener('dblclick', handleDoubleClick);
    if (previewMesh) {
      previewMesh.geometry.dispose();
      (previewMesh.material as THREE.Material).dispose();
    }
    disposeAlignGhosts();
    if (rebuildTimer) clearTimeout(rebuildTimer);
    if (frameId !== null) cancelAnimationFrame(frameId);
    if (viewAnimId !== null) cancelAnimationFrame(viewAnimId);
    if (deferredRebuildRaf !== null) cancelAnimationFrame(deferredRebuildRaf);
    resizeObserver?.disconnect();
    if (labelRenderer?.domElement?.parentNode) {
      labelRenderer.domElement.parentNode.removeChild(labelRenderer.domElement);
    }
    transformControls?.dispose();
    controls?.dispose();
    renderer?.dispose();
  });

  /** Bygger scenen. Returnerer false hvis nettleseren ikke gir oss WebGL. */
  function setupScene(): boolean {
    // Bruk minimum 1 for å unngå NaN aspect hvis container ikke er målt ennå.
    // ResizeObserver vil korrigere på første fire.
    const w = Math.max(containerEl.clientWidth, 1);
    const h = Math.max(containerEl.clientHeight, 1);

    // Renderer først: uten kontekst skal ingenting annet bygges, slik at
    // scene/shapeRoot forblir udefinerte og resten av komponenten holder seg i ro.
    const created = createRenderer({ antialias: true });
    if (!created) return false;
    renderer = created;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(SCENE_BG[store.sceneTheme]);

    camera = new THREE.PerspectiveCamera(45, w / h, 1, 5000);
    // Front-on view: kameraet litt forhøyet, ser arbeidsflaten "rett frem".
    // X går horisontalt på skjermen, Z (høyde) går oppover, Y (dybde) går inn i skjermen.
    camera.position.set(...HOME_CAMERA_POS);
    camera.lookAt(...HOME_CAMERA_TARGET);

    renderer.setSize(w, h);
    renderer.shadowMap.enabled = false;
    containerEl.appendChild(renderer.domElement);

    labelRenderer = new CSS2DRenderer();
    labelRenderer.setSize(w, h);
    labelRenderer.domElement.style.position = 'absolute';
    labelRenderer.domElement.style.top = '0';
    labelRenderer.domElement.style.left = '0';
    labelRenderer.domElement.style.pointerEvents = 'none';  // children re-enable
    containerEl.appendChild(labelRenderer.domElement);

    dimensionRoot = new THREE.Group();
    scene.add(dimensionRoot);

    snapRoot = new THREE.Group();
    scene.add(snapRoot);

    measureRoot = new THREE.Group();
    scene.add(measureRoot);

    overlapRoot = new THREE.Group();
    scene.add(overlapRoot);

    handleRoot = new THREE.Group();
    scene.add(handleRoot);

    rotArcRoot = new THREE.Group();
    scene.add(rotArcRoot);

    // Lys
    const ambient = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambient);
    const dir = new THREE.DirectionalLight(0xffffff, 0.8);
    dir.position.set(100, 200, 100);
    scene.add(dir);

    addWorkplane(scene, store.project.workplaneSize);

    shapeRoot = new THREE.Group();
    scene.add(shapeRoot);

    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.1;
    controls.target.set(...HOME_CAMERA_TARGET);
    controls.mouseButtons = {
      LEFT: undefined as any,           // venstre brukes til å velge shapes (Task 18)
      MIDDLE: THREE.MOUSE.PAN,
      RIGHT: THREE.MOUSE.ROTATE,
    };
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };

    transformControls = new TransformControls(camera, renderer.domElement);
    transformControls.setMode(gizmoMode);
    transformControls.setTranslationSnap(moveSnapMm);  // 0.1/0.5/1/10mm (move-snap)
    transformControls.setRotationSnap(THREE.MathUtils.degToRad(15));
    transformControls.addEventListener('dragging-changed', (ev: any) => {
      controls.enabled = !ev.value;  // disable orbit while gizmo dragged
      // Grupper gizmo-drag-bevegelser til én undo-step
      if (ev.value) {
        const valgt = store.selectedShapes();
        // Én figur: pilene står i figuren. Flere: de står i midten av utvalget,
        // og hver figur flyttes like mye derfra.
        gizmoStartPos =
          valgt.length === 1
            ? ([...valgt[0].position] as [number, number, number])
            : selectionCenterRounded(valgt);
        gizmoStartShapes.clear();
        for (const s of valgt) {
          gizmoStartShapes.set(s.id, [...s.position] as [number, number, number]);
        }
        gizmoStartBox = store.selectionBounds(valgt);
        beginSnap(valgt.map((s) => s.id));
        // Bare flytting kan forskyves live: en rotasjon endrer selve
        // geometrien (den bakes inn), og må bygges om.
        if (gizmoMode === 'translate') beginLiveMove(valgt.map((s) => s.id));
        store.beginTransaction();
      } else {
        gizmoStartPos = null;
        gizmoStartShapes.clear();
        gizmoStartBox = null;
        endSnap();
        endLiveMove();
        store.endTransaction();
      }
    });
    transformControls.addEventListener('objectChange', onGizmoChange);
    scene.add(transformControls as any);  // TransformControls extends Object3D in newer three

    return true;
  }

  function addWorkplane(scene: THREE.Scene, size: [number, number, number]) {
    const [w, d, _h] = size;

    // Bunnplate (lys grå, semi-transparent)
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshBasicMaterial({ color: 0xeeeeee, transparent: true, opacity: 0.3, side: THREE.DoubleSide }),
    );
    plate.rotation.x = -Math.PI / 2;  // ligger i XZ-planet (= XY i bruker-rom)
    scene.add(plate);

    // Hovedrutenett (10mm)
    const grid10 = new THREE.GridHelper(Math.max(w, d), Math.max(w, d) / 10, 0x888888, 0x888888);
    (grid10.material as THREE.Material).opacity = 0.4;
    (grid10.material as THREE.Material).transparent = true;
    scene.add(grid10);

    // Sub-rutenett (1mm) — svakt
    const grid1 = new THREE.GridHelper(Math.max(w, d), Math.max(w, d), 0xaaaaaa, 0xaaaaaa);
    (grid1.material as THREE.Material).opacity = 0.08;
    (grid1.material as THREE.Material).transparent = true;
    scene.add(grid1);

    // Akse-piler i front-venstre hjørne av arbeidsflaten (med etiketter X/Y/Z).
    // Hjørne-posisjon: bruker(x=-w/2, y=-d/2, z=0) → three(-w/2, 0, +d/2)
    const cornerThree = new THREE.Vector3(-w / 2, 0, d / 2);
    const axisLen = 35;
    addAxisArrow(scene, cornerThree, new THREE.Vector3(1, 0, 0), 0xff0000, axisLen, 'X');   // X
    addAxisArrow(scene, cornerThree, new THREE.Vector3(0, 0, -1), 0x00aa00, axisLen, 'Y');  // Y bruker
    addAxisArrow(scene, cornerThree, new THREE.Vector3(0, 1, 0), 0x0080ff, axisLen, 'Z');   // Z bruker
  }

  function addAxisArrow(
    scene: THREE.Scene,
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    color: number,
    len: number,
    label: string,
  ) {
    const normalized = dir.clone().normalize();
    const arrow = new THREE.ArrowHelper(normalized, origin, len, color, 6, 4);
    scene.add(arrow);

    // CSS2D-etikett ved spissen av pilen
    const tip = origin.clone().add(normalized.clone().multiplyScalar(len + 4));
    const div = document.createElement('div');
    div.textContent = label;
    // Liten hvit pille i stedet for mørk glød — skarp på både lys og mørk scene.
    div.style.cssText = `
      pointer-events: none;
      color: #${color.toString(16).padStart(6, '0')};
      background: rgba(255, 255, 255, 0.85);
      border-radius: 999px;
      padding: 0 6px;
      font-size: 12px;
      font-weight: 700;
      line-height: 18px;
      box-shadow: 0 1px 3px rgba(15, 23, 42, 0.2);
      user-select: none;
    `;
    const obj = new CSS2DObject(div);
    obj.position.copy(tip);
    scene.add(obj);
  }

  function startRenderLoop() {
    const loop = () => {
      frameId = requestAnimationFrame(loop);
      controls.update();
      renderer.render(scene, camera);
      // Lista skal holde seg synlig innenfor lerretet ved siden av utvalget også
      // når man roterer kameraet eller jobber på lav oppløsning.
      positionDimStack();
      scaleResizeHandles();
      labelRenderer.render(scene, camera);
    };
    loop();
  }

  let viewAnimId: number | null = null;
  let viewAnimPrevDamping = true;

  /** Stopp en pågående Hjem-animasjon og gi damping tilbake sin gamle verdi. */
  function stopViewAnimation() {
    if (viewAnimId === null) return;
    cancelAnimationFrame(viewAnimId);
    viewAnimId = null;
    controls.enableDamping = viewAnimPrevDamping;
  }

  /** Animer kameraet jevnt til en ny posisjon og et nytt mål. */
  function animateCameraTo(endPos: THREE.Vector3, endTarget: THREE.Vector3) {
    if (!camera || !controls) return;
    stopViewAnimation();

    const startPos = camera.position.clone();
    const startTarget = controls.target.clone();
    const duration = 450;
    const t0 = performance.now();

    // Slå av damping under animasjonen så OrbitControls ikke "drar imot".
    viewAnimPrevDamping = controls.enableDamping;
    controls.enableDamping = false;

    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / duration);
      // easeInOutQuad
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      camera.position.lerpVectors(startPos, endPos, e);
      controls.target.lerpVectors(startTarget, endTarget, e);
      controls.update();
      if (t < 1) {
        viewAnimId = requestAnimationFrame(step);
      } else {
        viewAnimId = null;
        controls.enableDamping = viewAnimPrevDamping;
      }
    };
    viewAnimId = requestAnimationFrame(step);
  }

  /** Animer kameraet tilbake til startvinkelen (Hjem-knapp). */
  function resetCameraView() {
    animateCameraTo(new THREE.Vector3(...HOME_CAMERA_POS), new THREE.Vector3(...HOME_CAMERA_TARGET));
  }

  // ── Standardvisninger og «Tilpass» ─────────────────────────────────────────
  // Uten disse finnes det ingen vei tilbake når modellen har havnet utenfor
  // bildet: man må prøve seg frem med orbit og zoom til den dukker opp igjen.

  /**
   * Det kameraet skal ramme inn: modellen hvis det er noe der, ellers hele
   * arbeidsplaten — et tomt prosjekt har ingen bbox å zoome til.
   */
  function sceneBounds(): THREE.Box3 {
    const box = new THREE.Box3();
    if (shapeRoot) box.setFromObject(shapeRoot);
    if (box.isEmpty()) {
      const [w, d, h] = store.project.workplaneSize;
      // Arbeidsplaten ligger i three sitt XZ-plan; brukerens høyde er Y.
      box.set(
        new THREE.Vector3(-w / 2, 0, -d / 2),
        new THREE.Vector3(w / 2, Math.max(h / 4, 10), d / 2),
      );
    }
    return box;
  }

  function cameraAspect(): number {
    const el = renderer?.domElement;
    const w = Math.max(el?.clientWidth ?? 1, 1);
    const h = Math.max(el?.clientHeight ?? 1, 1);
    return w / h;
  }

  function applyStandardView(view: StandardView) {
    if (!camera || !controls) return;
    if (view === 'home') {
      resetCameraView();
      return;
    }
    const { position, target } = cameraForView(view, sceneBounds(), camera.fov, cameraAspect());
    animateCameraTo(position, target);
  }

  /** Zoom ut (eller inn) til hele modellen er synlig, uten å snu scenen. */
  function fitAllInView() {
    if (!camera || !controls) return;
    const { position, target } = cameraForFit(
      camera.position,
      controls.target,
      sceneBounds(),
      camera.fov,
      cameraAspect(),
    );
    animateCameraTo(position, target);
  }

  // Menyen under Hjem-knappen. Tastene står i hurtigtast-panelet også.
  const STANDARD_VIEWS: { view: StandardView; key: string; labelKey: 'sceneViewFront' | 'sceneViewTop' | 'sceneViewRight' | 'sceneViewLeft'; icon: string }[] = [
    { view: 'front', key: '1', labelKey: 'sceneViewFront', icon: 'fa-square' },
    { view: 'top',   key: '2', labelKey: 'sceneViewTop',   icon: 'fa-table-cells-large' },
    { view: 'right', key: '3', labelKey: 'sceneViewRight', icon: 'fa-caret-right' },
    { view: 'left',  key: '4', labelKey: 'sceneViewLeft',  icon: 'fa-caret-left' },
  ];
  let viewsMenuOpen = $state(false);

  // Klikk utenfor lukker menyen — den ligger over scenen, og skal ikke bli
  // stående og dekke modellen når brukeren går videre.
  $effect(() => {
    if (!viewsMenuOpen) return;
    const close = (e: PointerEvent) => {
      const el = e.target as HTMLElement | null;
      if (!el?.closest?.('.views-menu-anchor')) viewsMenuOpen = false;
    };
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  });

  function chooseView(view: StandardView) {
    viewsMenuOpen = false;
    applyStandardView(view);
  }

  // ── Navigasjons-widgeten (ViewControls) ────────────────────────────────────
  // Kula og styrekorset gjør det samme som høyreklikk-rotasjon og midtklikk-
  // panorering i scenen, men med en flate å dra i. Begge flytter kameraet rundt
  // controls.target og lar OrbitControls lese den nye posisjonen på neste
  // update() — samme mønster som Hjem-animasjonen over.

  /** Kula i widgeten: roter hele scenen rundt kameraets mål. */
  function orbitCamera(deltaAzimuth: number, deltaPolar: number) {
    if (!camera || !controls) return;
    stopViewAnimation();
    orbitAroundTarget(camera, controls, deltaAzimuth, deltaPolar);
    controls.update();
  }

  /** Styrekorset i widgeten: flytt kameraet i skjermplanet (piksler). */
  function panCamera(dx: number, dy: number) {
    if (!camera || !controls) return;
    stopViewAnimation();
    panInScreenPlane(camera, controls, dx, dy, renderer.domElement.clientHeight);
    controls.update();
  }

  // Widgeten er ankret til bunnen av scenen. Er scenen høyere enn det som
  // faktisk er synlig — host som embedder Akse under sin egen toppmeny uten å
  // sette --akse-height, eller en forelder som klipper — havner den under
  // skjermkanten. Vi måler hvor mange piksler av bunnen som er borte og løfter
  // widgeten tilsvarende. Er hele scenen synlig, er insettet 0 og ingenting
  // endrer seg.
  let sceneBottomInset = $state(0);
  let bottomInsetRaf: number | null = null;

  /**
   * Nederste synlige y for elementet: viewporten, eller en nærmere forelder som
   * klipper. Vi stopper før <body>/<html> — sidenivået er allerede dekket av
   * viewport-høyden, og body-boksen kan være kortere enn skjermen uten at noe
   * faktisk er skjult.
   */
  function visibleBottom(el: HTMLElement): number {
    let bottom = window.innerHeight || document.documentElement.clientHeight;
    for (
      let node = el.parentElement;
      node && node !== document.body && node !== document.documentElement;
      node = node.parentElement
    ) {
      if (getComputedStyle(node).overflowY !== 'visible') {
        bottom = Math.min(bottom, node.getBoundingClientRect().bottom);
      }
    }
    return bottom;
  }

  function measureBottomInset() {
    bottomInsetRaf = null;
    if (!containerEl) return;
    const rect = containerEl.getBoundingClientRect();
    const hidden = rect.bottom - visibleBottom(containerEl);
    // La widgeten holde seg innenfor scenen, klar av kontrollene øverst.
    const maxInset = Math.max(0, rect.height - 240);
    sceneBottomInset = Math.round(Math.max(0, Math.min(hidden, maxInset)));
  }

  function scheduleBottomInsetMeasure() {
    if (bottomInsetRaf === null) bottomInsetRaf = requestAnimationFrame(measureBottomInset);
  }

  function setupResize() {
    resizeObserver = new ResizeObserver(() => {
      const w = containerEl.clientWidth;
      const h = containerEl.clientHeight;
      if (w === 0 || h === 0) return;
      scheduleBottomInsetMeasure();
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      labelRenderer.setSize(w, h);
      // Oppdater alle Line2-materialer (LineMaterial.resolution er pixel-basert)
      dimensionRoot.traverse((obj) => {
        const mat = (obj as any).material;
        if (mat && mat.isLineMaterial) {
          mat.resolution.set(w, h);
        }
      });
    });
    resizeObserver.observe(containerEl);
  }

  function detectPointerType(e: PointerEvent) {
    if (e.pointerType === 'touch') store.setInputMode('touch');
    else store.setInputMode('pointer');
  }

  function handleDoubleClick(e: MouseEvent) {
    if (e.target !== renderer.domElement) return;
    if (store.readOnly) return;
    const rect = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(shapeRoot.children, true);
    if (hits.length === 0) return;
    const hit = hits[0].object;
    const shapeIds: string[] = shapeIdsFor(hit);
    // Første figur i gruppen som har en egen editor vinner. Rekkefølgen i
    // shapeIds avgjør, ikke figurtypen — ellers ville en plantegning alltid
    // stukket av med dobbeltklikket i en gruppe som også har en tegning.
    for (const id of shapeIds) {
      const shape = store.project.shapes.find(s => s.id === id);
      if (shape?.kind === 'sketch') {
        store.requestEditSketch(id);
        return;
      }
      if (shape?.kind === 'scribble') {
        store.requestEditScribble(id);
        return;
      }
    }
  }

  // ── Dra-håndtak for størrelse ─────────────────────────────────────────────
  // Fire firkanter i hjørnene av toppflaten endrer bredde og dybde, og én på
  // midten endrer høyden. Hjørnene drar i arbeidsplanet og toppen loddrett, så
  // hver dragning har en entydig retning — i 3D er det ikke gitt hva en
  // skjermbevegelse skal bety.
  //
  // Motsatt hjørne står fast, slik håndtakene i Plantegning gjør det: figuren
  // vokser der man drar, i stedet for å flytte seg samtidig.

  const HANDLE_PX = 9;          // ønsket størrelse på skjermen
  const HANDLE_COLOR = 0xf97316;  // samme oransje som i Plantegning

  let handleRoot: THREE.Group;
  let resizeState: {
    handle: HandleId;
    /** Figurene slik de sto da draget begynte. */
    start: ResizeMember[];
    box: SelectionBox;
    plane: THREE.Plane;
  } | null = null;
  /** Peker over et håndtak? Da skal det, ikke gizmoen, ha neste klikk. */
  let handleHover = false;

  /**
   * Figurene håndtakene gjelder for.
   *
   * Hele utvalget, ikke bare én figur: en figur med tekst preget inn i seg er
   * to figurer, og nettopp den ville ellers vært uten håndtak. I Roter-modus
   * er de borte — der eier ringene og dra-rotasjonen flaten.
   */
  function resizeMembers(): ResizeMember[] {
    if (store.readOnly || store.inputMode !== 'pointer') return [];
    if (gizmoMode === 'rotate') return [];
    return selectionMembers();
  }

  /** Det valgte, i formen boks-regnestykkene vil ha det. */
  function selectionMembers(): ResizeMember[] {
    return store.selectedShapes().map((s) => ({
      id: s.id,
      position: [...s.position] as [number, number, number],
      size: [...s.size] as [number, number, number],
      rotation: [...s.rotation] as [number, number, number],
    }));
  }

  function clearRotationArcs() {
    if (!rotArcRoot) return;
    while (rotArcRoot.children.length > 0) {
      const child = rotArcRoot.children[0];
      rotArcRoot.remove(child);
      child.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
        else (m.material as THREE.Material)?.dispose?.();
      });
    }
  }

  /**
   * Bygg tre tydelige, fargekodede 3D-buepiler rundt valgt figur eller gruppe
   * (Tinkercad-stil) i Roter-modus:
   *  - Grønn (akse 1): vannrett bue → snu flatt rundt på platen
   *  - Rød   (akse 0): loddrett bue → vipp forover/bakover
   *  - Blå   (akse 2): loddrett bue → vipp sideveis
   */
  function updateRotationArcs() {
    clearRotationArcs();
    if (!rotArcRoot || store.readOnly || gizmoMode !== 'rotate') return;
    const sel = store.selectedShapes();
    if (sel.length === 0) return;
    const b = store.selectionBounds(sel);
    if (!b) return;

    const cx = (b.min[0] + b.max[0]) / 2;
    const cy = (b.min[1] + b.max[1]) / 2;
    const cz = (b.min[2] + b.max[2]) / 2;
    const maxHalf = Math.max(
      (b.max[0] - b.min[0]) / 2,
      (b.max[1] - b.min[1]) / 2,
      (b.max[2] - b.min[2]) / 2,
      10,
    );
    const radius = maxHalf * 1.35 + 8;
    const tube = Math.max(0.7, radius * 0.032);
    const hitTube = Math.max(3.2, radius * 0.13);
    const arcLen = Math.PI * 0.42;
    const coneR = tube * 2.5;
    const coneH = tube * 5.2;

    rotArcRoot.position.set(cx, cz, -cy);

    for (const def of ROTATE_AXES) {
      const isHighlight = hoveredArcAxis === def.axis || rotateAxis === def.axis;
      const g = new THREE.Group();
      g.userData = { rotArcAxis: def.axis };

      const mat = new THREE.MeshBasicMaterial({
        color: def.hex,
        depthTest: false,
        transparent: true,
        opacity: isHighlight ? 0.96 : 0.62,
      });
      // Diskret hel sirkel for aktiv/hovret akse så man ser rotasjonsplanet tydelig
      if (isHighlight) {
        const ringMat = new THREE.MeshBasicMaterial({
          color: def.hex,
          depthTest: false,
          transparent: true,
          opacity: 0.18,
        });
        const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, tube * 0.45, 8, 48), ringMat);
        ring.renderOrder = 19;
        g.add(ring);
      }

      // Selve buen (sentrert rundt vinkel θ = 0 i lokalt XY-plan)
      const startAngle = -arcLen / 2;
      const arcMesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 10, 28, arcLen), mat);
      arcMesh.rotation.z = startAngle;
      arcMesh.renderOrder = 20;
      arcMesh.userData = { rotArcAxis: def.axis };
      g.add(arcMesh);

      // To pilspisser i hver ende av buen
      for (const endSign of [-1, 1] as const) {
        const a = endSign * (arcLen / 2);
        const cone = new THREE.Mesh(new THREE.ConeGeometry(coneR, coneH, 12), mat);
        cone.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
        // Tangenten langs sirkelen er (-sin a, cos a); pek utover i begge ender
        cone.rotation.z = a + (endSign === 1 ? 0 : Math.PI);
        cone.renderOrder = 20;
        cone.userData = { rotArcAxis: def.axis };
        g.add(cone);
      }

      // Usynlig, tykkere treff-sone så barna slipper å sikte på pikselnivå
      const hitMat = new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        depthTest: false,
      });
      const hitMesh = new THREE.Mesh(new THREE.TorusGeometry(radius, hitTube, 8, 20, arcLen + 0.25), hitMat);
      hitMesh.rotation.z = startAngle - 0.125;
      hitMesh.userData = { rotArcAxis: def.axis };
      g.add(hitMesh);

      // Orienter lokalt XY-plan (normal +Z) til riktig rotasjonsplan i Three.js-rom (Y opp).
      // Med Euler 'XYZ' skjer Rz FØRST (i selve planet, uten å tippe det), deretter Rx/Ry.
      if (def.axis === 1) {
        // Snu flatt på platen: eksakt i XZ-planet (normal ±Y), bue foran-høyre mot kamera
        g.rotation.set(Math.PI / 2, 0, Math.PI * 0.25);
      } else if (def.axis === 0) {
        // Vipp forover/bakover: eksakt i YZ-planet (normal +X), bue oppe-foran
        g.rotation.set(0, Math.PI / 2, Math.PI * 0.35);
      } else {
        // Vipp sideveis: eksakt i XY-planet (normal +Z), bue oppe-høyre
        g.rotation.set(0, 0, Math.PI * 0.35);
      }

      rotArcRoot.add(g);
    }
  }

  function hitRotationArcHit(e: PointerEvent): { axis: 0 | 1 | 2; point: THREE.Vector3 } | null {
    if (!rotArcRoot || rotArcRoot.children.length === 0 || !renderer || !camera) return null;
    const rect = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    const rc = new THREE.Raycaster();
    rc.setFromCamera(ndc, camera);
    const hits = rc.intersectObjects(rotArcRoot.children, true);
    for (const h of hits) {
      const axis = h.object.userData?.rotArcAxis;
      if (axis === 0 || axis === 1 || axis === 2) return { axis, point: h.point.clone() };
    }
    return null;
  }

  function hitRotationArc(e: PointerEvent): 0 | 1 | 2 | null {
    return hitRotationArcHit(e)?.axis ?? null;
  }

  /** Projiser 3D-tangenten til positiv rotasjon ved `hitPoint` til en 2D-skjermvektor. */
  function computeScreenTangent(
    hitPoint: THREE.Vector3,
    pivotThree: THREE.Vector3,
    normal: THREE.Vector3,
  ): { x: number; y: number } {
    if (!renderer || !camera) return { x: 1, y: 0 };
    const radial = hitPoint.clone().sub(pivotThree);
    const tangent3D = normal.clone().cross(radial);
    if (tangent3D.lengthSq() < 1e-6) return { x: 1, y: 0 };
    tangent3D.normalize();

    const p1 = hitPoint.clone().project(camera);
    const p2 = hitPoint.clone().add(tangent3D).project(camera);
    const rect = renderer.domElement.getBoundingClientRect();
    const dx = ((p2.x - p1.x) * rect.width) / 2;
    const dy = (-(p2.y - p1.y) * rect.height) / 2;
    const len = Math.hypot(dx, dy);
    if (len < 1e-4) return { x: 1, y: 0 };
    return { x: dx / len, y: dy / len };
  }

  function tryStartArcRotate(e: PointerEvent): boolean {
    if (store.readOnly || gizmoMode !== 'rotate') return false;
    const hit = hitRotationArcHit(e);
    if (!hit) return false;
    const sel = store.selectedShapes();
    if (sel.length === 0) return false;

    const axis = hit.axis;
    rotateAxis = axis;
    const pivot = selectionCenter(sel);
    const pivotThree = new THREE.Vector3(pivot[0], pivot[2], -pivot[1]);
    const normal =
      axis === 0 ? new THREE.Vector3(1, 0, 0) :
      axis === 1 ? new THREE.Vector3(0, 1, 0) :
                   new THREE.Vector3(0, 0, 1);
    const screenTangent = computeScreenTangent(hit.point, pivotThree, normal);

    arcDragState = {
      axis,
      pivot,
      pivotThree,
      screenTangent,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startShapes: sel.map((s) => ({
        id: s.id,
        position: [...s.position] as [number, number, number],
        rotation: [...s.rotation] as [number, number, number],
      })),
      startSliderAngle: groupSliderAngle,
      lastSnapped: 0,
    };
    const rect = renderer.domElement.getBoundingClientRect();
    arcDragBadge = { x: e.clientX - rect.left, y: e.clientY - rect.top, deg: 0, axis };
    controls.enabled = false;
    beginLiveRotate(sel.map((s) => s.id), axis, pivotThree);
    return true;
  }

  function updateArcRotate(e: PointerEvent): boolean {
    if (!arcDragState) return false;
    const st = arcDragState;
    // Dra langs retningen pilen faktisk peker på skjermen — lineært, forutsigbart
    // og helt uten hopp eller fortegnsbytte fra alle kameravinkler.
    const projPx =
      (e.clientX - st.startClientX) * st.screenTangent.x +
      (e.clientY - st.startClientY) * st.screenTangent.y;
    const rawDeg = projPx * 0.65;
    const snap = e.altKey ? 1 : store.rotateSnapDeg;
    const snapped = Math.round(rawDeg / snap) * snap;

    if (snapped !== st.lastSnapped) {
      st.lastSnapped = snapped;
      applyLiveRotate(snapped);
      groupSliderAngle = (((st.startSliderAngle + snapped) % 360) + 360) % 360;
    }

    const rect = renderer.domElement.getBoundingClientRect();
    arcDragBadge = { x: e.clientX - rect.left, y: e.clientY - rect.top, deg: snapped, axis: st.axis };
    return true;
  }

  function endArcRotate(): boolean {
    if (!arcDragState) return false;
    const st = arcDragState;
    arcDragState = null;
    arcDragBadge = null;
    controls.enabled = true;

    // Skriv resultatet én gang til storen når brukeren slipper — null CSG-lagg under draget!
    if (st.lastSnapped !== 0) {
      if (st.startShapes.length === 1) {
        const s0 = st.startShapes[0];
        const updates = rotateShapesRigidly([s0], st.axis, st.lastSnapped, st.pivot);
        const u = updates.get(s0.id);
        if (u) store.updateShape(s0.id, { rotation: u.rotation });
      } else {
        const updates = rotateShapesRigidly(st.startShapes, st.axis, st.lastSnapped, st.pivot);
        store.applyRigidTransforms(updates);
      }
    }
    endLiveRotate();
    return true;
  }

  /** Rotér ett fast antall grader (f.eks. ±90°) rundt aktiv akse. */
  function quickRotate(deltaDeg: number) {
    if (store.readOnly) return;
    const sel = store.selectedShapes();
    if (sel.length === 0) return;
    if (sel.length === 1) {
      const sh = sel[0];
      const updates = rotateShapesRigidly([sh], rotateAxis, deltaDeg, sh.position);
      const u = updates.get(sh.id);
      if (u) store.updateShape(sh.id, { rotation: u.rotation });
      return;
    }
    const pivot = selectionCenter(sel);
    const updates = rotateShapesRigidly(sel, rotateAxis, deltaDeg, pivot);
    store.applyRigidTransforms(updates);
    groupSliderAngle = (((groupSliderAngle + deltaDeg) % 360) + 360) % 360;
  }

  /** Nullstill rotasjon (tilbake til 0° på alle akser for én figur). */
  function resetRotation() {
    if (store.readOnly) return;
    const sel = store.selectedShapes();
    if (sel.length === 1) {
      store.updateShape(sel[0].id, { rotation: [0, 0, 0] });
      groupSliderAngle = 0;
    } else if (sel.length > 1 && groupSliderAngle !== 0) {
      quickRotate(-groupSliderAngle);
      groupSliderAngle = 0;
    }
  }

  function clearResizeHandles() {
    if (!handleRoot) return;
    while (handleRoot.children.length > 0) {
      const c = handleRoot.children[0] as THREE.Mesh;
      handleRoot.remove(c);
      c.geometry?.dispose();
      (c.material as THREE.Material)?.dispose?.();
    }
  }

  function updateResizeHandles() {
    clearResizeHandles();
    if (!handleRoot) return;
    const box = selectionBox(resizeMembers());
    if (!box) return;

    for (const { id, p } of handlePositions(box)) {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(1, 1, 1),
        new THREE.MeshBasicMaterial({ color: HANDLE_COLOR, depthTest: false }),
      );
      // bruker (x, y, z) → three (x, z, −y)
      mesh.position.set(p[0], p[2], -p[1]);
      mesh.renderOrder = 1000;
      mesh.userData.handle = id;
      handleRoot.add(mesh);
    }
    scaleResizeHandles();
  }

  /** Hold håndtakene like store på skjermen uansett hvor langt ut man har zoomet. */
  function scaleResizeHandles() {
    if (!handleRoot || handleRoot.children.length === 0 || !camera || !renderer) return;
    const høyde = Math.max(renderer.domElement.clientHeight, 1);
    const tanHalv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    for (const h of handleRoot.children) {
      const avstand = camera.position.distanceTo(h.position);
      h.scale.setScalar((2 * avstand * tanHalv * HANDLE_PX) / høyde);
    }
  }

  /**
   * Håndtaket under pekeren, eller null.
   *
   * Treffet regnes i piksler, ikke som et stråletreff mot selve firkanten.
   * Håndtakene er små, og de deler plass med gizmoens egne flater — et krav
   * om å treffe ni piksler nøyaktig gjorde at gizmoen stakk av med klikket
   * oftere enn håndtaket gjorde.
   */
  const HANDLE_GRAB_PX = 14;
  function handleUnder(e: PointerEvent): HandleId | null {
    if (!handleRoot || handleRoot.children.length === 0 || !renderer || !camera) return null;
    const rect = renderer.domElement.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    let beste: HandleId | null = null;
    let besteAvstand = HANDLE_GRAB_PX;
    for (const h of handleRoot.children) {
      const p = h.position.clone().project(camera);
      const hx = (p.x * 0.5 + 0.5) * rect.width;
      const hy = (1 - (p.y * 0.5 + 0.5)) * rect.height;
      const d = Math.hypot(hx - x, hy - y);
      if (d < besteAvstand) {
        besteAvstand = d;
        beste = h.userData.handle as HandleId;
      }
    }
    return beste;
  }

  /** Reserver trykket for håndtaket før gizmoen rekker å ta det. */
  function claimPointerForHandle(e: PointerEvent) {
    if (!transformControls || resizeState) return;
    if (e.button !== undefined && e.button !== 0) return;
    transformControls.enabled = handleUnder(e) === null;
  }

  /**
   * Hold håndtakene foran flytte-gizmoen.
   *
   * TransformControls har egne, usynlige treffflater som dekker området rundt
   * figuren, og den leser pointerdown før oss. Ligger pekeren på et håndtak,
   * slår vi den derfor av, slik at klikket blir en størrelsesendring og ikke
   * en flytting. Dette var grunnen til at håndtakene en stund bare fantes i
   * en egen modus.
   */
  function updateHandleHover(e: PointerEvent) {
    if (resizeState || isDragging || isRotating) return;
    const over = handleUnder(e) !== null;
    if (over === handleHover) return;
    handleHover = over;
    if (transformControls) transformControls.enabled = !over;
    if (renderer) renderer.domElement.style.cursor = over ? 'nwse-resize' : '';
  }

  /** Slipp gizmoen fri igjen — f.eks. når utvalget eller modusen endres. */
  function releaseHandleHover() {
    if (!handleHover) return;
    handleHover = false;
    if (transformControls) transformControls.enabled = true;
    if (renderer) renderer.domElement.style.cursor = '';
  }

  /** Treffer klikket et håndtak? Starter i så fall en størrelsesendring. */
  function tryStartResize(e: PointerEvent): boolean {
    const start = resizeMembers();
    const box = selectionBox(start);
    if (!box) return false;
    const handle = handleUnder(e);
    if (!handle) return false;

    // Hjørnene dras i et vannrett plan langs bunnflaten, høyden i et loddrett
    // plan som vender mot kameraet.
    const grepet = draggedCorner(handle, box);
    let plane: THREE.Plane;
    if (handle === 'top') {
      const mot = new THREE.Vector3();
      camera.getWorldDirection(mot);
      mot.y = 0;
      if (mot.lengthSq() < 1e-6) mot.set(0, 0, 1);
      mot.normalize();
      plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
        mot,
        new THREE.Vector3(grepet[0], grepet[2], -grepet[1]),
      );
    } else {
      plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -grepet[2]);
    }

    resizeState = { handle, start, box, plane };
    beginLiveResize(start);
    controls.enabled = false;
    // Slipper man taket utenfor lerretet, må pointerup likevel komme hit:
    // ellers blir draget stående åpent, og scenen bygges aldri om.
    try {
      renderer.domElement.setPointerCapture(e.pointerId);
    } catch {
      // Pointer capture er en bekvemmelighet, ikke et krav.
    }
    store.beginTransaction();
    return true;
  }

  // ── Størrelse uten å bygge om ─────────────────────────────────────────────
  // Å endre størrelse endrer formen, så i motsetning til en flytting treffer
  // den ikke CSG-cachen: hver musebevegelse ville kostet en full boolsk
  // operasjon. På en figur med tekst preget inn i seg er det rundt sekundet,
  // og da henger figuren etter pekeren.
  //
  // Mens man drar, strekkes de ferdige meshene i stedet. Det gir nøyaktig
  // samme form, fordi en størrelsesendring her er en ren skalering om et fast
  // hjørne. Når man slipper, bygges geometrien om én gang — og først da blir
  // f.eks. en bokstav-gravering skåret på nytt i den nye bredden.

  let liveResize: {
    meshes: Array<{
      obj: THREE.Object3D;
      origin: [number, number, number];
      /**
       * Enkeltfigur: skaler langs figurens lokale roterte akser (T · R · S · R⁻¹)
       * i stedet for verdensaksene. Ellers ville en rotert figur sett skjæret ut
       * under draget og hoppet til en annen form når geometrien bygges om ved slipp.
       */
      solo?: {
        id: string;
        startSize: [number, number, number];
        rotMatrix: THREE.Matrix4;
        rotMatrixInv: THREE.Matrix4;
      };
    }>;
  } | null = null;

  function beginLiveResize(start: ResizeMember[]) {
    if (!shapeRoot) return;
    const startById = new Map(start.map((m) => [m.id, m]));
    const meshes = shapeRoot.children
      .filter((c) => {
        const shapeIds: string[] = c.userData.shapeIds ?? [];
        return shapeIds.some((id) => startById.has(id));
      })
      // three (x, y, z) → bruker (x, −z, y): meshen står i gruppas origo.
      .map((obj) => {
        const shapeIds: string[] = obj.userData.shapeIds ?? [];
        const soloMember = shapeIds.length === 1 ? startById.get(shapeIds[0]) : undefined;
        let solo: {
          id: string;
          startSize: [number, number, number];
          rotMatrix: THREE.Matrix4;
          rotMatrixInv: THREE.Matrix4;
        } | undefined;
        if (soloMember) {
          const rot = soloMember.rotation ?? [0, 0, 0];
          const rotMatrix = new THREE.Matrix4().makeRotationFromEuler(
            new THREE.Euler(
              THREE.MathUtils.degToRad(rot[0]),
              THREE.MathUtils.degToRad(rot[1]),
              THREE.MathUtils.degToRad(rot[2]),
              'XYZ',
            ),
          );
          solo = {
            id: soloMember.id,
            startSize: [...soloMember.size] as [number, number, number],
            rotMatrix,
            rotMatrixInv: rotMatrix.clone().transpose(),
          };
        }
        return {
          obj,
          origin: [obj.position.x, -obj.position.z, obj.position.y] as [number, number, number],
          solo,
        };
      });
    liveResize = { meshes };
  }

  /** `faktor` er strekket per akse i brukerens rom, om `anchor`. */
  function applyLiveResize(
    anchor: [number, number, number],
    faktor: [number, number, number],
    nye: Array<{ id: string; position: [number, number, number]; size: [number, number, number] }>,
  ) {
    if (!liveResize) return;
    const byId = new Map(nye.map((n) => [n.id, n]));
    for (const { obj, origin, solo } of liveResize.meshes) {
      const updated = solo ? byId.get(solo.id) : undefined;
      if (solo && updated) {
        const sx = solo.startSize[0] > 1e-6 ? updated.size[0] / solo.startSize[0] : 1;
        const sy = solo.startSize[2] > 1e-6 ? updated.size[2] / solo.startSize[2] : 1;
        const sz = solo.startSize[1] > 1e-6 ? updated.size[1] / solo.startSize[1] : 1;
        const scaleMat = new THREE.Matrix4().makeScale(sx, sy, sz);
        const transMat = new THREE.Matrix4().makeTranslation(
          updated.position[0],
          updated.position[2],
          -updated.position[1],
        );
        obj.matrixAutoUpdate = false;
        obj.matrix
          .copy(transMat)
          .multiply(solo.rotMatrix)
          .multiply(scaleMat)
          .multiply(solo.rotMatrixInv);
        obj.matrixWorldNeedsUpdate = true;
      } else {
        const nyOrigo = [0, 1, 2].map((a) => anchor[a] + (origin[a] - anchor[a]) * faktor[a]);
        obj.position.set(nyOrigo[0], nyOrigo[2], -nyOrigo[1]);
        obj.scale.set(faktor[0], faktor[2], faktor[1]);
      }
    }
  }

  function endLiveResize() {
    if (!liveResize) return;
    for (const { obj, origin } of liveResize.meshes) {
      obj.matrixAutoUpdate = true;
      obj.scale.set(1, 1, 1);
      obj.position.set(origin[0], origin[2], -origin[1]);
      obj.updateMatrix();
    }
    liveResize = null;
    rebuildMeshes(store.project.shapes);
  }

  function moveResize(e: PointerEvent) {
    if (!resizeState) return;
    const rect = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(ndc, camera);
    const punkt = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(resizeState.plane, punkt)) return;

    // three (x, y, z) → bruker (x, −z, y)
    const { handle, start, box } = resizeState;
    const punktBruker: [number, number, number] = [punkt.x, -punkt.z, punkt.y];
    const faktor = resizeFactors(box, handle, punktBruker);
    const nye = resizeSelection(start, box, handle, punktBruker);
    applyLiveResize(anchorFor(handle, box), faktor, nye);
    for (const n of nye) {
      store.updateShape(n.id, { size: n.size, position: n.position });
    }
  }

  function endResize() {
    if (!resizeState) return;
    resizeState = null;
    endLiveResize();
    controls.enabled = true;
    if (transformControls) transformControls.enabled = true;
    store.endTransaction();
  }

  // ── Måleverktøy ───────────────────────────────────────────────────────────
  // To klikk gir en målelinje med avstanden. Det som avgjør om et slikt
  // verktøy er til nytte, er om punktene fester seg til noe meningsfullt —
  // måler man på frihånd, måler man omtrent, og da kan man like gjerne la være.

  let measureMode = $state(false);
  // $state fordi «Tøm»-knappen dukker opp så snart man har satt første punkt.
  let measurePending = $state<THREE.Vector3 | null>(null);
  let measurements = $state<Array<{ a: THREE.Vector3; b: THREE.Vector3 }>>([]);
  let measureRoot: THREE.Group;

  /** Hvor nær et hjørne man må klikke for at punktet skal feste seg der. */
  const MEASURE_SNAP_PX = 14;

  /**
   * Fest klikket til nærmeste hjørne eller kantmidtpunkt i trekanten man
   * traff. Avstanden regnes i piksler, så festet føles likt uansett zoom.
   */
  function snapMeasurePoint(hit: THREE.Intersection): THREE.Vector3 {
    const geom = (hit.object as THREE.Mesh).geometry;
    const face = hit.face;
    const pos = geom?.getAttribute('position');
    if (!face || !pos) return hit.point.clone();

    const hjørner = [face.a, face.b, face.c].map((i) => {
      const v = new THREE.Vector3().fromBufferAttribute(pos as THREE.BufferAttribute, i);
      return hit.object.localToWorld(v);
    });
    const kandidater = [
      ...hjørner,
      hjørner[0].clone().add(hjørner[1]).multiplyScalar(0.5),
      hjørner[1].clone().add(hjørner[2]).multiplyScalar(0.5),
      hjørner[2].clone().add(hjørner[0]).multiplyScalar(0.5),
    ];

    const rect = renderer.domElement.getBoundingClientRect();
    const tilSkjerm = (v: THREE.Vector3) => {
      const p = v.clone().project(camera);
      return new THREE.Vector2((p.x * 0.5 + 0.5) * rect.width, (1 - (p.y * 0.5 + 0.5)) * rect.height);
    };
    const klikk = tilSkjerm(hit.point);

    let beste: THREE.Vector3 | null = null;
    let besteAvstand = MEASURE_SNAP_PX;
    for (const k of kandidater) {
      const d = tilSkjerm(k).distanceTo(klikk);
      if (d < besteAvstand) {
        besteAvstand = d;
        beste = k;
      }
    }
    return (beste ?? hit.point).clone();
  }

  function handleMeasureClick(e: PointerEvent) {
    const rect = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(ndc, camera);

    const hits = raycaster.intersectObjects(shapeRoot.children, true);
    let punkt: THREE.Vector3;
    if (hits.length > 0) {
      punkt = snapMeasurePoint(hits[0]);
    } else {
      // Ingen figur under pekeren: mål mot arbeidsplaten i stedet.
      const plan = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const p = new THREE.Vector3();
      if (!raycaster.ray.intersectPlane(plan, p)) return;
      punkt = p;
    }

    if (!measurePending) {
      measurePending = punkt;
    } else {
      measurements = [...measurements, { a: measurePending, b: punkt }];
      measurePending = null;
    }
    renderMeasurements();
  }

  function clearMeasurements() {
    measurePending = null;
    measurements = [];
    renderMeasurements();
  }

  /**
   * Slå av målingen og rydd bort det som ble målt.
   *
   * Målene er arbeidsmerker, ikke en del av modellen: de hører til mens man
   * måler, og skal ikke bli liggende og dekke figurene etterpå. De er dessuten
   * festet til faste punkter i rommet — flytter man en figur, peker målet på
   * et sted figuren ikke er lenger.
   */
  function exitMeasureMode() {
    measureMode = false;
    measurePending = null;
    measurements = [];
    renderMeasurements();
  }

  function toggleMeasureMode() {
    if (measureMode) {
      exitMeasureMode();
      return;
    }
    measureMode = true;
    measurePending = null;
    // Målingen eier klikkene mens den står på; et utvalg i bakgrunnen ville
    // bare vært i veien (og gizmoen dekker det man prøver å måle).
    store.deselectAll();
    store.setPendingShape(null);
    renderMeasurements();
  }

  // Velger brukeren en figur fra biblioteket mens målingen står på, er det
  // figuren som skal plasseres. Uten dette ville målingen spist klikket, og
  // figuren aldri kommet ned på platen.
  $effect(() => {
    if (store.pendingShapeKind && measureMode) exitMeasureMode();
  });

  const MEASURE_COLOR = 0x7c3aed;

  function renderMeasurements() {
    if (!measureRoot) return;
    while (measureRoot.children.length > 0) {
      const c = measureRoot.children[0];
      measureRoot.remove(c);
      if ((c as THREE.Line).geometry) (c as THREE.Line).geometry.dispose();
      const m = (c as THREE.Line).material as THREE.Material | undefined;
      m?.dispose?.();
      if (c instanceof CSS2DObject) c.element.remove();
    }

    const punkter: THREE.Vector3[] = [];
    for (const m of measurements) punkter.push(m.a, m.b);
    if (measurePending) punkter.push(measurePending);

    // Endepunktene som små kuler, så man ser nøyaktig hvor det ble målt.
    for (const p of punkter) {
      const prikk = new THREE.Mesh(
        new THREE.SphereGeometry(0.8, 8, 6),
        new THREE.MeshBasicMaterial({ color: MEASURE_COLOR, depthTest: false }),
      );
      prikk.position.copy(p);
      prikk.renderOrder = 998;
      measureRoot.add(prikk);
    }

    for (const m of measurements) {
      const geom = new THREE.BufferGeometry().setFromPoints([m.a, m.b]);
      const linje = new THREE.Line(
        geom,
        new THREE.LineBasicMaterial({ color: MEASURE_COLOR, depthTest: false }),
      );
      linje.renderOrder = 998;
      measureRoot.add(linje);

      // three (x, y, z) → bruker (x, −z, y): etiketten viser brukerens akser.
      const dx = Math.abs(m.b.x - m.a.x);
      const dy = Math.abs(m.b.z - m.a.z);
      const dz = Math.abs(m.b.y - m.a.y);
      const total = m.a.distanceTo(m.b);

      const div = document.createElement('div');
      div.className = 'akse-measure-label';
      div.style.cssText = MEASURE_LABEL_CSS;
      const sum = document.createElement('strong');
      sum.textContent = `${fmtMm(total)} mm`;
      const deler = document.createElement('span');
      deler.style.cssText = 'opacity: 0.75; font-weight: 500; margin-left: 6px;';
      deler.textContent = `X ${fmtMm(dx)} · Y ${fmtMm(dy)} · Z ${fmtMm(dz)}`;
      div.append(sum, deler);

      const obj = new CSS2DObject(div);
      obj.position.copy(m.a.clone().add(m.b).multiplyScalar(0.5));
      measureRoot.add(obj);
    }
  }

  /** Mål i mm med én desimal, uten etterfølgende null. */
  const fmtMm = (n: number) => (Math.round(n * 10) / 10).toString();

  const MEASURE_LABEL_CSS = `
    pointer-events: none;
    background: rgba(124, 58, 237, 0.95);
    color: white;
    border-radius: 999px;
    padding: 2px 10px;
    font-size: 12px;
    font-weight: 700;
    box-shadow: 0 1px 4px rgba(15, 23, 42, 0.25);
    user-select: none;
    white-space: nowrap;
  `;

  /**
   * Hvilke figurer et treff hører til.
   *
   * En kompilert figur er ikke alltid én mesh: et ugruppert hull tegnes i
   * flere lag, og CSG-fallbacken gir flere mesher. Treffet kan derfor være et
   * barn, mens id-ene ligger på gruppa over. Uten dette kunne man ikke klikke
   * på hull i det hele tatt.
   */
  function shapeIdsFor(obj: THREE.Object3D | null): string[] {
    for (let o = obj; o; o = o.parent) {
      const ids = o.userData?.shapeIds;
      if (Array.isArray(ids) && ids.length > 0) return ids;
    }
    return [];
  }

  function handleSelectClick(e: PointerEvent) {
    // Kun venstre-knapp eller touch
    if (e.button !== undefined && e.button !== 0) return;
    if (e.target !== renderer.domElement) return;

    // Måleverktøyet eier klikkene mens det står på.
    if (measureMode) {
      handleMeasureClick(e);
      return;
    }

    // 3D-buepiler i Roter-modus og dra-håndtak i Størrelse/Flytt-modus får klikket først.
    if (tryStartArcRotate(e)) return;
    if (tryStartResize(e)) return;

    // Griper brukeren i et gizmo-håndtak, er det TransformControls som skal ha
    // draget. Gizmoen ligger i `scene`, ikke i `shapeRoot`, så raycasten under
    // treffer den aldri — uten denne sjekken leste vi «ingen treff» og startet
    // rubber-band-markeringen oppå flyttingen, så man fikk begge deler.
    // `axis` settes av TransformControls' egen pointerdown, som kjører før
    // denne (den kobles på i setupScene, før lytteren her).
    const gizmo = transformControls as unknown as { dragging?: boolean; axis?: string | null };
    if (gizmo?.dragging || gizmo?.axis) return;

    const rect = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(ndc, camera);

    // PLACE-MODE: hvis det er en pending shape-type, plasser den ved klikk-punktet
    if (store.pendingShapeKind && !store.readOnly) {
      // Raycast mot arbeidsflaten (Y=0 i three.js)
      const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const hitPoint = new THREE.Vector3();
      if (raycaster.ray.intersectPlane(groundPlane, hitPoint)) {
        // Konverter three (x, 0, z) → user (x, -z, 0)
        const userX = Math.round(hitPoint.x);
        const userY = Math.round(-hitPoint.z);
        store.addShape(store.pendingShapeKind, [userX, userY, 0]);
      }
      return;  // ikke kjør vanlig select/drag-logikk
    }

    const hits = raycaster.intersectObjects(shapeRoot.children, true);
    if (hits.length === 0) {
      // Start rubber-band-selection (i stedet for å deselect umiddelbart;
      // deselect skjer ved pointerup om brukeren ikke har dratt)
      isBoxSelecting = true;
      boxSelectShiftKey = e.shiftKey;
      const rect = renderer.domElement.getBoundingClientRect();
      boxStartX = e.clientX - rect.left;
      boxStartY = e.clientY - rect.top;
      boxEndX = boxStartX;
      boxEndY = boxStartY;
      controls.enabled = false;
      return;
    }
    const hit = hits[0].object;
    const shapeIds: string[] = shapeIdsFor(hit);
    if (shapeIds.length === 0) return;

    if (e.shiftKey) {
      // Multi-select: toggle alle ids i gruppen
      for (const id of shapeIds) store.toggleSelect(id);
      return;
    }

    // Hvis ikke allerede valgt → bare velg
    const isAlreadySelected = shapeIds.every((id) => store.selectedIds.has(id));
    if (!isAlreadySelected) {
      store.selectedIds = new Set(shapeIds);
      return;
    }

    // Allerede valgt → start drag (single ELLER hele gruppen)
    if (store.readOnly) return;

    // For gruppe-drag: bruker alle valgte ids (ikke bare hit-meshens shapeIds)
    const dragIds = store.selectedIds.size > 0 ? [...store.selectedIds] : shapeIds;
    const dragShapes = store.project.shapes.filter((s) => dragIds.includes(s.id));
    if (dragShapes.length === 0) return;

    // Bruk den FØRSTE shape som "anker" for drag-plane og offset.
    // Alle andre flyttes relativt til denne.
    const shape = dragShapes[0];

    // I Roter-mode: start rotate-drag rundt valgt akse.
    if (gizmoMode === 'rotate') {
      // For gruppe-rotasjon: bruk alle valgte ids (ikke bare hit-meshens shapeIds)
      const rotIds = store.selectedIds.size > 0 ? [...store.selectedIds] : shapeIds;
      const rotShapes = store.project.shapes.filter((s) => rotIds.includes(s.id));
      if (rotShapes.length === 0) return;

      // Lagre start-state for alle medlemmer
      groupRotateStartShapes.clear();
      for (const rs of rotShapes) {
        groupRotateStartShapes.set(rs.id, {
          position: [...rs.position] as [number, number, number],
          rotation: [...rs.rotation] as [number, number, number],
        });
      }

      // Beregn gruppe-senter (bruker sann CSG-boks for grupper med hull)
      if (rotShapes.length === 1) {
        groupRotateCenter = [...rotShapes[0].position] as [number, number, number];
      } else {
        const b = store.selectionBounds(rotShapes);
        if (b) {
          groupRotateCenter = [
            (b.min[0] + b.max[0]) / 2,
            (b.min[1] + b.max[1]) / 2,
            (b.min[2] + b.max[2]) / 2,
          ];
        } else {
          groupRotateCenter = [...rotShapes[0].position] as [number, number, number];
        }
      }

      isRotating = true;
      rotateShapeId = shape.id;  // bare brukt som "noe er valgt"-flagg
      rotateStartX = e.clientX;
      rotateStartDeg = 0;  // gruppe-modus: vi sporer delta, ikke absolutt
      groupRotateStartSliderAngle = groupSliderAngle;
      controls.enabled = false;
      store.beginTransaction();
      return;
    }

    // Translate-mode: konstruer drag-plane (horisontalt) gjennom shape sin høyde.
    const dragHeight = shape.position[2];
    dragPlane.setFromNormalAndCoplanarPoint(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, dragHeight, 0),
    );

    // Beregn offset fra shape-midtpunkt til hit-punkt, slik at draget "henger" der bruker klikket.
    // Y-komponenten må være 0 — drag er låst til horisontalt plan, så vertikal offset
    // (om brukeren klikket høyt eller lavt på figuren) skal IKKE påvirke høyden.
    const hitPoint = hits[0].point;
    const shapeCenterThree = new THREE.Vector3(shape.position[0], shape.position[2], -shape.position[1]);
    dragOffset.copy(hitPoint).sub(shapeCenterThree);
    dragOffset.y = 0;

    // Lagre start-posisjoner for alle drag-medlemmer (for relativ flytting)
    groupDragStartPositions.clear();
    for (const ds of dragShapes) {
      groupDragStartPositions.set(ds.id, [...ds.position] as [number, number, number]);
    }

    isDragging = true;
    dragShapeId = shape.id;
    controls.enabled = false;
    beginSnap([...groupDragStartPositions.keys()]);
    beginLiveMove([...groupDragStartPositions.keys()]);
    store.beginTransaction();
  }

  // ── Snapping: bokser, toleranse og guider ─────────────────────────────────

  function trackAlt(e: KeyboardEvent) {
    altHeld = e.altKey;
  }
  function releaseAlt() {
    altHeld = false;
  }


  /**
   * Figurens boks i brukerens rom, lest av den ferdig kompilerte geometrien.
   * Den er bakt i verdenskoordinater (se applyTransform), så boksen er sann
   * også for roterte figurer. three (x, y, z) → bruker (x, −z, y).
   */
  function boundsOf(obj: THREE.Object3D): Bounds | null {
    const b = new THREE.Box3().setFromObject(obj);
    if (b.isEmpty()) return null;
    return {
      min: [b.min.x, -b.max.z, b.min.y],
      max: [b.max.x, -b.min.z, b.max.y],
    };
  }

  /**
   * Hvor nær man må være før det snapper, i mm.
   *
   * Terskelen settes i piksler og regnes om: en fast mm-grense føles klebrig
   * når man har zoomet ut og død når man har zoomet inn. Samme omregning som
   * panoreringen bruker.
   */
  const SNAP_TOLERANCE_PX = 9;
  function snapToleranceMm(): number {
    if (!camera || !controls || !renderer) return 1;
    const avstand = camera.position.distanceTo(controls.target);
    const h = Math.max(renderer.domElement.clientHeight, 1);
    const mmPerPx = (2 * avstand * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / h;
    return SNAP_TOLERANCE_PX * mmPerPx;
  }

  /** Samle kandidatene fra alt som ikke dras, pluss arbeidsplaten. */
  function beginSnap(draggedIds: string[]) {
    dragSnapTargets = [];
    dragStartBounds = null;
    clearSnapGuides();
    if (!snapToFaces || !shapeRoot) return;

    const dratt = new Set(draggedIds);
    const andre: Bounds[] = [];
    const egne: Bounds[] = [];
    for (const barn of shapeRoot.children) {
      const ids: string[] = barn.userData.shapeIds ?? [];
      const b = boundsOf(barn);
      if (!b) continue;
      if (ids.some((id) => dratt.has(id))) egne.push(b);
      else andre.push(b);
    }
    dragStartBounds = unionBounds(egne);
    dragSnapTargets = snapTargets(andre);
  }

  function endSnap() {
    dragSnapTargets = [];
    dragStartBounds = null;
    clearSnapGuides();
  }

  /**
   * Juster en flytting slik at figuren klikker på plass. `delta` er
   * bevegelsen brukeren har dratt; returverdien er den justerte bevegelsen.
   */
  function applySnap(
    delta: [number, number, number],
    axes: (0 | 1 | 2)[],
  ): [number, number, number] {
    if (!snapToFaces || altHeld || !dragStartBounds || dragSnapTargets.length === 0) {
      clearSnapGuides();
      return delta;
    }
    const flyttet = translateBounds(dragStartBounds, delta);
    const { offset, hits } = snapOffset(flyttet, dragSnapTargets, snapToleranceMm(), axes);
    drawSnapGuides(hits, translateBounds(flyttet, offset));
    return [delta[0] + offset[0], delta[1] + offset[1], delta[2] + offset[2]];
  }

  // Guide-fargene følger aksepilene i scenen: X rød, Y grønn, Z blå.
  const SNAP_GUIDE_COLORS = [0xef4444, 0x10b981, 0x3b82f6];

  function clearSnapGuides() {
    if (!snapRoot) return;
    while (snapRoot.children.length > 0) {
      const c = snapRoot.children[0] as THREE.Line;
      snapRoot.remove(c);
      c.geometry?.dispose();
      (c.material as THREE.Material)?.dispose();
    }
  }

  /**
   * Tegn en linje langs flaten det snappet mot, så det er tydelig hva figuren
   * festet seg i. Uten den virker snappingen som om figuren henger seg opp.
   */
  function drawSnapGuides(hits: SnapHit[], dragged: Bounds) {
    clearSnapGuides();
    if (!snapRoot || hits.length === 0) return;

    for (const hit of hits) {
      const ramme = hit.from ? unionBounds([hit.from, dragged])! : dragged;
      // Linjen legges i den snappede flaten og strekkes over begge figurene.
      const u: [number, number, number] = [...ramme.min];
      const v: [number, number, number] = [...ramme.max];
      u[hit.axis] = hit.value;
      v[hit.axis] = hit.value;
      if (hit.axis === 2) {
        // Høyde-treff: vis kontaktflaten som en strek på tvers av overlappet.
        u[1] = (ramme.min[1] + ramme.max[1]) / 2;
        v[1] = u[1];
      } else {
        // Plan-treff: vis en strek i kontaktplanet, nede ved bunnen.
        const nedre = Math.min(ramme.min[2], dragged.min[2]);
        u[2] = nedre;
        v[2] = nedre;
        const annen = hit.axis === 0 ? 1 : 0;
        u[annen] = ramme.min[annen];
        v[annen] = ramme.max[annen];
      }
      const geom = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(u[0], u[2], -u[1]),
        new THREE.Vector3(v[0], v[2], -v[1]),
      ]);
      const linje = new THREE.Line(
        geom,
        new THREE.LineBasicMaterial({
          color: SNAP_GUIDE_COLORS[hit.axis],
          transparent: true,
          opacity: 0.9,
          depthTest: false,
        }),
      );
      linje.renderOrder = 999;
      snapRoot.add(linje);
    }
  }

  function handlePointerMove(e: PointerEvent) {
    if (resizeState) {
      moveResize(e);
      return;
    }

    updateHandleHover(e);

    if (updateArcRotate(e)) return;

    // Hover-feedback på 3D-buepilene i Roter-modus
    if (gizmoMode === 'rotate' && !isRotating && !isBoxSelecting && !isDragging) {
      const hitAxis = hitRotationArc(e);
      if (hitAxis !== hoveredArcAxis) hoveredArcAxis = hitAxis;
      if (renderer) renderer.domElement.style.cursor = hitAxis !== null ? 'grab' : '';
    } else if (hoveredArcAxis !== null) {
      hoveredArcAxis = null;
    }

    // Ghost-preview: følg muse-pekeren langs arbeidsflaten når en figur er pending
    if (previewMesh && store.pendingShapeKind) {
      const rect = renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1,
      );
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(ndc, camera);
      const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const hitPoint = new THREE.Vector3();
      if (raycaster.ray.intersectPlane(groundPlane, hitPoint)) {
        const { size } = defaultsForKind(store.pendingShapeKind);
        // Plassere preview slik at bunnen ligger på arbeidsflaten (Y = size[2]/2 i Three.js)
        previewMesh.position.set(Math.round(hitPoint.x), size[2] / 2, Math.round(hitPoint.z));
        previewMesh.visible = true;
      }
    }

    if (isBoxSelecting) {
      const rect = renderer.domElement.getBoundingClientRect();
      boxEndX = e.clientX - rect.left;
      boxEndY = e.clientY - rect.top;
      return;
    }

    // Rotate-drag: horisontal mus-bevegelse roterer alle valgte rundt gruppe-senter
    if (isRotating) {
      const dx = e.clientX - rotateStartX;
      const pxPerDeg = store.rotateSnapDeg <= 1 ? 2 : 0.5;
      const rawDeg = dx / pxPerDeg;
      const snappedDelta = Math.round(rawDeg / store.rotateSnapDeg) * store.rotateSnapDeg;

      // Anvend stiv kvaternion-rotasjon på alle medlemmer rundt gruppe-senteret
      if (groupRotateStartShapes.size === 1) {
        const [[id, start]] = groupRotateStartShapes.entries();
        const newRot = [...start.rotation] as [number, number, number];
        let r = start.rotation[rotateAxis] + snappedDelta;
        r = r % 360;
        if (r > 180) r -= 360;
        if (r < -180) r += 360;
        newRot[rotateAxis] = r;
        const current = store.project.shapes.find((s) => s.id === id);
        if (current && current.rotation[rotateAxis] !== r) {
          store.updateShape(id, { rotation: newRot });
        }
      } else {
        const startList = [...groupRotateStartShapes.entries()].map(([id, s]) => ({
          id,
          position: s.position,
          rotation: s.rotation,
        }));
        const updates = rotateShapesRigidly(startList, rotateAxis, snappedDelta, groupRotateCenter);
        store.applyRigidTransforms(updates);
        groupSliderAngle = (((groupRotateStartSliderAngle + snappedDelta) % 360) + 360) % 360;
      }
      return;
    }

    // Translate-drag (mesh-drag i Flytt-mode)
    if (!isDragging || !dragShapeId) return;

    const rect = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(ndc, camera);

    const hitPoint = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(dragPlane, hitPoint)) return;

    // Trekk fra offset for å få nytt midt-punkt i Three.js-rom
    const newCenterThree = hitPoint.clone().sub(dragOffset);

    // Map tilbake til user-rom: three (x, y, z) → user (x, -z, y)
    const newUserX = Math.round(newCenterThree.x);
    const newUserY = Math.round(-newCenterThree.z);
    const newUserZ = Math.round(newCenterThree.y);  // beholdes lik (drag-plane låser høyden)

    // Beregn delta fra anker-shapens start-posisjon
    const ankerStart = groupDragStartPositions.get(dragShapeId);
    if (!ankerStart) return;
    // Draget er låst til planet, så bare x og y kan snappe — høyden skal ikke
    // endre seg av at man skyver en figur bortover.
    const [dxUser, dyUser] = applySnap(
      [newUserX - ankerStart[0], newUserY - ankerStart[1], 0],
      [0, 1],
    );

    applyLiveMove([dxUser, dyUser, 0]);

    // Anvend delta på alle drag-medlemmene
    for (const [id, startPos] of groupDragStartPositions.entries()) {
      const newPos: [number, number, number] = [
        startPos[0] + dxUser,
        startPos[1] + dyUser,
        startPos[2],
      ];
      store.updateShape(id, { position: newPos });
    }
  }

  function handlePointerUp(_e: PointerEvent) {
    if (resizeState) {
      endResize();
      return;
    }
    // Gizmoen ble eventuelt satt til side for et håndtak; den skal være med igjen.
    if (transformControls) transformControls.enabled = true;

    if (endArcRotate()) return;
    if (isBoxSelecting) {
      isBoxSelecting = false;
      controls.enabled = true;

      // Hvis musen ikke har beveget seg merkbart (= klikk, ikke drag): tom-klikk → deselect.
      const dx = boxEndX - boxStartX;
      const dy = boxEndY - boxStartY;
      const dragDist = Math.sqrt(dx * dx + dy * dy);
      if (dragDist < 4) {
        if (!boxSelectShiftKey) store.deselectAll();
        return;
      }

      // Beregn hvilke figurer som har sentrum innenfor box.
      const xMin = Math.min(boxStartX, boxEndX);
      const xMax = Math.max(boxStartX, boxEndX);
      const yMin = Math.min(boxStartY, boxEndY);
      const yMax = Math.max(boxStartY, boxEndY);

      const rect = renderer.domElement.getBoundingClientRect();
      const matched = new Set<string>();
      for (const shape of store.project.shapes) {
        // Project shape-senter (i Three.js-rom) til skjerm-koordinater
        const centerThree = new THREE.Vector3(shape.position[0], shape.position[2], -shape.position[1]);
        const projected = centerThree.clone().project(camera);
        const sx = (projected.x * 0.5 + 0.5) * rect.width;
        const sy = (1 - (projected.y * 0.5 + 0.5)) * rect.height;
        if (sx >= xMin && sx <= xMax && sy >= yMin && sy <= yMax) {
          matched.add(shape.id);
        }
      }

      if (matched.size === 0 && !boxSelectShiftKey) {
        store.deselectAll();
        return;
      }

      // For grupper: utvid utvalg til å inkludere alle medlemmer av berørte grupper
      const expanded = new Set(matched);
      for (const s of store.project.shapes) {
        if (s.groupId && [...matched].some((id) => store.project.shapes.find(x => x.id === id)?.groupId === s.groupId)) {
          expanded.add(s.id);
        }
      }

      if (boxSelectShiftKey) {
        // Toggle-modus: legg til de nye uten å fjerne eksisterende
        const next = new Set(store.selectedIds);
        for (const id of expanded) next.add(id);
        store.selectedIds = next;
      } else {
        store.selectedIds = expanded;
      }
      return;
    }

    if (isRotating) {
      isRotating = false;
      rotateShapeId = null;
      groupRotateStartShapes.clear();
      controls.enabled = true;
      store.endTransaction();
    }
    if (isDragging) {
      isDragging = false;
      dragShapeId = null;
      groupDragStartPositions.clear();
      controls.enabled = true;
      endSnap();
      endLiveMove();
      store.endTransaction();
    }
  }

  // Oppdater scene-bakgrunn når brukeren bytter tema i TopBar.
  $effect(() => {
    const theme = store.sceneTheme;
    if (!scene) return;
    scene.background = new THREE.Color(SCENE_BG[theme]);
  });

  let fontReady = $state(isFontLoaded());

  $effect(() => {
    const unsub = onFontLoaded(() => {
      fontReady = true;
    });
    return unsub;
  });

  $effect(() => {
    // Track shapes og fontReady (Svelte 5 reactivity) — slik at tekstfigurer som
    // ble lastet fra sky eller localStorage før fonten var ferdig lastet alltid
    // kompileres på nytt straks fonten er klar.
    const shapes = store.project.shapes;
    void fontReady;
    if (rebuildTimer) clearTimeout(rebuildTimer);
    // Under en flytting, størrelsesendring eller live rotasjon bygges ingenting om —
    // se liveMove, liveResize og liveRotate.
    if (liveMove || liveResize || liveRotate) return;
    rebuildTimer = setTimeout(() => rebuildMeshes(shapes), 50);
  });

  // ── Flytting uten å bygge om ──────────────────────────────────────────────
  // Å flytte en figur endrer ikke formen, bare hvor den står. Men hver eneste
  // musebevegelse skrev ny posisjon til storen, og hash-en som cacher CSG-
  // resultatet inneholder posisjonen — så alt ble regnet ut på nytt, mange
  // ganger i sekundet. For en gruppe med tekst betyr det en full boolsk
  // operasjon på tekstgeometri per bilde, og da stopper det opp.
  //
  // Mens man drar, forskyves de ferdige meshene i stedet. Når man slipper,
  // bygges scenen om én gang, og forskyvningene nullstilles.
  let liveMove: { meshes: Array<{ obj: THREE.Object3D; base: THREE.Vector3 }> } | null = null;

  function beginLiveMove(ids: string[]) {
    if (!shapeRoot) return;
    const berørt = new Set(ids);
    const meshes = shapeRoot.children
      .filter((c) => {
        const shapeIds: string[] = c.userData.shapeIds ?? [];
        return shapeIds.some((id) => berørt.has(id));
      })
      // Meshene står alt i gruppas origo, så forskyvningen må legges oppå det.
      .map((obj) => ({ obj, base: obj.position.clone() }));
    liveMove = { meshes };
  }

  /** `delta` er flyttingen i brukerens rom (mm). */
  function applyLiveMove(delta: [number, number, number]) {
    if (!liveMove) return;
    // bruker (x, y, z) → three (x, z, −y)
    for (const { obj, base } of liveMove.meshes) {
      obj.position.set(base.x + delta[0], base.y + delta[2], base.z - delta[1]);
    }
  }

  function endLiveMove() {
    if (!liveMove) return;
    for (const { obj, base } of liveMove.meshes) obj.position.copy(base);
    liveMove = null;
    rebuildMeshes(store.project.shapes);
  }

  // ── Live rotasjon uten å bygge om CSG ─────────────────────────────────────
  // Mens brukeren drar i en 3D-buepil eller vinkel-slideren, roteres de ferdig
  // kompilerte meshene direkte i Three.js (60 fps uten CSG-lagg). Når man
  // slipper, lagres resultatet én gang til storen og scenen bygges om.
  let liveRotate: {
    pivotThree: THREE.Vector3;
    axis: 0 | 1 | 2;
    meshes: Array<{ obj: THREE.Object3D; basePos: THREE.Vector3; baseQuat: THREE.Quaternion }>;
  } | null = null;

  function beginLiveRotate(ids: string[], axis: 0 | 1 | 2, pivotThree: THREE.Vector3) {
    if (!shapeRoot) return;
    const berørt = new Set(ids);
    const meshes = shapeRoot.children
      .filter((c) => {
        const shapeIds: string[] = c.userData.shapeIds ?? [];
        return shapeIds.some((id) => berørt.has(id));
      })
      .map((obj) => ({
        obj,
        basePos: obj.position.clone(),
        baseQuat: obj.quaternion.clone(),
      }));
    liveRotate = { pivotThree: pivotThree.clone(), axis, meshes };
    if (rotArcRoot) {
      for (const child of rotArcRoot.children) {
        child.visible = child.userData?.rotArcAxis === axis;
      }
      rotArcRoot.quaternion.identity();
    }
  }

  function applyLiveRotate(deltaDeg: number) {
    if (!liveRotate) return;
    const { pivotThree, axis, meshes } = liveRotate;
    const axisVec =
      axis === 0 ? new THREE.Vector3(1, 0, 0) :
      axis === 1 ? new THREE.Vector3(0, 1, 0) :
                   new THREE.Vector3(0, 0, 1);
    const q = new THREE.Quaternion().setFromAxisAngle(axisVec, THREE.MathUtils.degToRad(deltaDeg));
    for (const { obj, basePos, baseQuat } of meshes) {
      obj.position.copy(basePos).sub(pivotThree).applyQuaternion(q).add(pivotThree);
      obj.quaternion.copy(q).multiply(baseQuat);
    }
    if (rotArcRoot) {
      rotArcRoot.quaternion.copy(q);
    }
  }

  function endLiveRotate() {
    if (!liveRotate) return;
    for (const { obj, basePos, baseQuat } of liveRotate.meshes) {
      obj.position.copy(basePos);
      obj.quaternion.copy(baseQuat);
    }
    if (rotArcRoot) {
      rotArcRoot.quaternion.identity();
      for (const child of rotArcRoot.children) child.visible = true;
    }
    liveRotate = null;
    rebuildMeshes(store.project.shapes);
  }

  // Utvalget endret seg: meshene er de samme, men gizmoen skal flytte seg.
  //
  // Figurene leses med untrack. Leses de sporet, blir denne effekten også en
  // lytter på hver eneste endring i modellen — og da kjørte den en rebuild
  // synkront per endring, utenom den debouncede over. En endring som skriver
  // flere figurer (å skalere en gruppe skriver én per medlem) ble da like
  // mange fulle CSG-kjøringer, og det er dyrt når en av figurene er tekst.
  $effect(() => {
    const _ = store.selectedIds;
    if (!shapeRoot) return;
    untrack(() => {
      releaseHandleHover();
      rebuildMeshes(store.project.shapes);
      updateGizmo();
    });
  });

  // Gizmoen skal også følge figuren når den flyttes fra panelet, av en
  // angring eller av Juster — alt som endrer modellen uten å røre utvalget.
  // Mens man drar i gizmoen selv eier TransformControls plasseringen.
  $effect(() => {
    void store.project.shapes;
    if (!shapeRoot) return;
    untrack(() => {
      if ((transformControls as unknown as { dragging?: boolean })?.dragging) return;
      updateGizmo();
    });
  });

  // Håndtakene sitter på figurens kanter, så de må følge både utvalg,
  // størrelse og hvilken gizmo-modus man er i.
  $effect(() => {
    void store.selectedIds;
    void store.project.shapes;
    void gizmoMode;
    void store.inputMode;
    if (!handleRoot) return;
    updateResizeHandles();
  });

  // 3D-buepilene i Roter-modus følger utvalg, posisjon, aktiv akse og hover.
  $effect(() => {
    void store.selectedIds;
    void store.project.shapes;
    void store.compiledGroupBounds;
    void gizmoMode;
    void rotateAxis;
    void hoveredArcAxis;
    if (!rotArcRoot || liveRotate) return;
    updateRotationArcs();
  });

  $effect(() => {
    // Track selection, project shapes og modus-/snap-state (så kontrollene ved
    // siden av figuren alltid er oppdaterte).
    const _ids = store.selectedIds;
    const _shapes = store.project.shapes;
    void gizmoMode;
    void moveSnapMm;
    void store.rotateSnapDeg;
    void store.readOnly;
    void store.inputMode;
    if (!dimensionRoot || !labelRenderer) return;
    if (liveRotate) return;
    updateDimensionLabels();
  });

  // Ghost-preview: lag/oppdater preview-mesh når pendingShapeKind endres
  $effect(() => {
    const kind = store.pendingShapeKind;
    if (!scene) return;
    // Fjern eksisterende preview
    if (previewMesh) {
      scene.remove(previewMesh);
      previewMesh.geometry.dispose();
      (previewMesh.material as THREE.Material).dispose();
      previewMesh = null;
    }
    if (!kind) return;
    // Bygg preview-geometri (skip scribble — den åpner modal i stedet)
    if (kind === 'scribble') return;
    const previewGeom = makePreviewGeometry(kind);
    if (!previewGeom) return;
    const mat = new THREE.MeshStandardMaterial({
      color: 0x4a90e2,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
    });
    previewMesh = new THREE.Mesh(previewGeom, mat);
    previewMesh.visible = false;  // gjøres synlig på første pointermove
    scene.add(previewMesh);
  });

  function makePreviewGeometry(kind: ShapeKind): THREE.BufferGeometry | null {
    const { size } = defaultsForKind(kind);
    if (kind === 'text' || kind === 'scribble') {
      // Tekst trenger font-loading; bruk en enkel boks som placeholder.
      // Scribble håndteres ikke (modal-flow).
      return new THREE.BoxGeometry(size[0], size[2], size[1]);
    }
    const dummyShape: Shape = {
      id: 'preview',
      kind,
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      size,
      color: '#4a90e2',
      mode: 'solid',
      groupId: null,
    };
    try {
      return buildGeometry(dummyShape);
    } catch {
      return null;
    }
  }

  function updateDimensionLabels() {
    // Ikke bygg om mens brukeren redigerer et dimensjon-felt: en reaktiv re-render
    // (f.eks. når selectedIds re-tilordnes) ville ellers ødelagt input-et og fokus
    // midt i redigeringen — slik at f.eks. spinner-pilene "resettes" tilbake.
    const active = document.activeElement;
    if (active instanceof HTMLInputElement && active.closest('.akse-dim-label')) {
      return;
    }

    while (dimensionRoot.children.length > 0) {
      const c = dimensionRoot.children[0];
      dimensionRoot.remove(c);
    }
    dimStackHost?.replaceChildren();
    dimStack = null;

    if (store.inputMode !== 'pointer') return;
    const selected = store.selectedShapes();
    if (selected.length === 0) return;

    if (selected.length === 1) {
      renderSingleShapeDimensions(selected[0]);
    } else {
      renderGroupDimensions(selected);
    }
  }

  function renderSingleShapeDimensions(s: typeof store.project.shapes[0]) {
    const isSketch = s.kind === 'sketch';
    const px = s.position[0], py = s.position[1], pz = s.position[2];
    const half = shapeHalfExtents(s);
    const w = half[0] * 2, d = half[1] * 2, h = half[2] * 2;

    const offset = 10;

    const stack = createDimStack();
    const modeBtns = createModeButtons();
    if (modeBtns) stack.append(modeBtns);
    // For sketch-shapes endres B og D inne i Plantegning-editoren, ikke her —
    // skjul dem så de ikke ser ut til å være redigerbare.
    if (!isSketch) {
      stack.append(createSizeLabel(s.id, 'size', 0, config.texts.dimWidth, s.size[0]));
      stack.append(createSizeLabel(s.id, 'size', 1, config.texts.dimDepth, s.size[1]));
    }
    stack.append(createSizeLabel(s.id, 'size', 2, config.texts.dimHeight, s.size[2]));

    const cornerZ = Math.round(pz - half[2]);
    stack.append(createZLiftLabel(s.id, cornerZ));

    if (isSketch) stack.append(createEditSketchButton(s.id));

    mountDimStack(stack, { cx: px, cy: py, cz: pz, w, d, h, offset });

    // Løfte-linja: fra arbeidsflaten opp til figurens bunn. Den viser en
    // avstand man ellers ikke ser — at figuren svever — og er den eneste
    // guiden som sier noe etter at målene flyttet til lista ved siden av.
    if (pz - half[2] > 0.05) {
      // Ved front-venstre hjørne, ikke midt under figuren: der står gizmoens
      // loddrette pil, og linja ville forsvunnet bak den.
      const hjørneX = px - half[0];
      const hjørneZ = -py + half[1];
      addGuideLine(
        new THREE.Vector3(hjørneX, 0, hjørneZ),
        new THREE.Vector3(hjørneX, pz - half[2], hjørneZ),
      );
    }
  }

  function renderGroupDimensions(shapes: typeof store.project.shapes) {
    // Beregn samlet bounding-box i bruker-rom (bruker sann CSG-boks for grupper med hull)
    const b = store.selectionBounds(shapes);
    if (!b) return;
    const [minX, minY, minZ] = b.min;
    const [maxX, maxY, maxZ] = b.max;
    const w = maxX - minX;
    const d = maxY - minY;
    const h = maxZ - minZ;
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const cz = (minZ + maxZ) / 2;

    const offset = 10;
    const ids = shapes.map((s) => s.id);

    const stack = createDimStack();
    const modeBtns = createModeButtons();
    if (modeBtns) stack.append(modeBtns);
    stack.append(createGroupSizeLabel(ids, 0, config.texts.dimWidth, w));
    stack.append(createGroupSizeLabel(ids, 1, config.texts.dimDepth, d));
    stack.append(createGroupSizeLabel(ids, 2, config.texts.dimHeight, h));
    stack.append(createGroupZLiftLabel(ids, Math.round(minZ)));
    const knapper = createGroupActionButtons(shapes);
    if (knapper) stack.append(knapper);
    mountDimStack(stack, { cx, cy, cz, w, d, h, offset });

    // Som for enkeltfigur: bare løfte-linja.
    if (cz - h / 2 > 0.05) {
      const hjørneX = cx - w / 2;
      const hjørneZ = -cy + d / 2;
      addGuideLine(
        new THREE.Vector3(hjørneX, 0, hjørneZ),
        new THREE.Vector3(hjørneX, cz - h / 2, hjørneZ),
      );
    }
  }

  // Felles utseende for de klikkbare dimensjons-etikettene i scenen (CSS2D).
  // Elementene ligger i DOM-en under .akse-root, så CSS-variablene arves.
  const DIM_LABEL_CSS = `
    pointer-events: auto;
    cursor: pointer;
    background: rgba(255, 255, 255, 0.92);
    color: var(--primary-color, #2563eb);
    border: 1px solid var(--akse-ring, rgba(37, 99, 235, 0.4));
    border-radius: 999px;
    padding: 2px 9px;
    font-size: 12px;
    font-weight: 600;
    box-shadow: 0 1px 4px rgba(15, 23, 42, 0.12);
    user-select: none;
    white-space: nowrap;
  `;
  const DIM_INPUT_CSS = `
    width: 48px;
    padding: 2px 6px;
    border: 1px solid var(--primary-color, #2563eb);
    border-radius: 999px;
    font-size: 12px;
    font-family: inherit;
    outline: none;
  `;

  // Indeks til neste etikett i mål-lista som skal åpnes etter Tab / Shift+Tab.
  let pendingDimEditIndex: number | null = null;

  /**
   * Bytt en etikett til et redigeringsfelt — men behold «B:» og «mm» rundt det.
   * Uten dem står man igjen med en naken tallboks, og ser ikke lenger hvilket
   * av målene man holder på å endre.
   */
  function startEditingLabel(
    div: HTMLElement,
    abbr: string,
    value: number,
    min: string,
  ): HTMLInputElement {
    const input = document.createElement('input');
    input.type = 'number';
    input.min = min;
    input.step = '1';
    input.value = String(Math.round(value));
    input.style.cssText = DIM_INPUT_CSS;

    const foran = document.createElement('span');
    foran.textContent = `${abbr}: `;
    const bak = document.createElement('span');
    bak.textContent = ' mm';

    div.replaceChildren(foran, input, bak);
    input.focus();
    input.select();

    // Tab / Shift+Tab lagrer verdien og hopper rett til neste/forrige mål i lista.
    input.addEventListener('keydown', (ke) => {
      if (ke.key !== 'Tab') return;
      const stack = div.parentElement;
      if (!stack) return;
      const labels = [...stack.querySelectorAll<HTMLElement>('.akse-dim-label')];
      const idx = labels.indexOf(div);
      if (idx === -1) return;
      const nextIdx = ke.shiftKey ? idx - 1 : idx + 1;
      if (nextIdx < 0 || nextIdx >= labels.length) return;
      ke.preventDefault();
      ke.stopPropagation();
      pendingDimEditIndex = nextIdx;
      input.blur();
      // Hvis verdien var uendret trigges ingen reaktiv re-render; bygg om lista
      // i neste microtask så neste felt likevel åpnes.
      queueMicrotask(() => {
        if (pendingDimEditIndex !== null) updateDimensionLabels();
      });
    });

    return input;
  }

  /**
   * Klikkbar B/D/H-etikett for en gruppe. Endring skalerer alle figurer proporsjonalt
   * rundt gruppens senter på den valgte aksen.
   */
  function createGroupSizeLabel(
    ids: string[],
    axis: 0 | 1 | 2,
    abbr: string,
    currentValue: number,
  ): HTMLDivElement {
    const div = document.createElement('div');
    div.className = 'akse-dim-label';
    div.style.cssText = DIM_LABEL_CSS;
    div.textContent = `${abbr}: ${Math.round(currentValue)} mm`;

    div.addEventListener('click', (e) => {
      e.stopPropagation();
      // Allerede i redigeringsmodus? Da bobler klikket fra input-et (f.eks. spinner-
      // pilene) opp hit — ikke gjenskap feltet, ellers nullstilles verdien.
      if (div.querySelector('input')) return;
      const input = startEditingLabel(div, abbr, currentValue, '1');

      const commit = () => {
        const newVal = Math.max(1, Number(input.value) || 1);
        if (newVal === Math.round(currentValue)) return;

        // Skalér gruppen rundt senter på valgt akse
        const factor = newVal / currentValue;
        const groupShapes = store.project.shapes.filter((s) => ids.includes(s.id));
        // Beregn senter (samme som i renderGroupDimensions)
        let lo = Infinity, hi = -Infinity;
        for (const s of groupShapes) {
          lo = Math.min(lo, s.position[axis] - s.size[axis] / 2);
          hi = Math.max(hi, s.position[axis] + s.size[axis] / 2);
        }
        const center = (lo + hi) / 2;

        for (const s of groupShapes) {
          const newPos = [...s.position] as [number, number, number];
          const newSize = [...s.size] as [number, number, number];
          newPos[axis] = center + (s.position[axis] - center) * factor;
          newSize[axis] = Math.max(1, s.size[axis] * factor);
          store.updateShape(s.id, { position: newPos, size: newSize });
        }
      };
      input.addEventListener('blur', commit, { once: true });
      input.addEventListener('keydown', (ke) => {
        if (ke.key === 'Enter') input.blur();
        else if (ke.key === 'Escape') {
          input.value = String(Math.round(currentValue));
          input.blur();
        }
        ke.stopPropagation();
      });
    });

    return div;
  }

  function createGroupZLiftLabel(ids: string[], cornerZ: number): HTMLDivElement {
    const div = document.createElement('div');
    div.className = 'akse-dim-label';
    div.style.cssText = DIM_LABEL_CSS;
    div.textContent = `Z: ${Math.round(cornerZ)} mm`;

    div.addEventListener('click', (e) => {
      e.stopPropagation();
      // Allerede i redigeringsmodus? Da bobler klikket fra input-et (f.eks. spinner-
      // pilene) opp hit — ikke gjenskap feltet, ellers nullstilles verdien.
      if (div.querySelector('input')) return;
      const input = startEditingLabel(div, 'Z', cornerZ, '0');

      const commit = () => {
        const newCornerZ = Math.max(0, Number(input.value) || 0);
        const delta = newCornerZ - cornerZ;
        if (delta === 0) return;
        // Flytt hele gruppen vertikalt som ett stivt utvalg
        const groupShapes = store.project.shapes.filter((s) => ids.includes(s.id));
        const updates = new Map<string, { position: [number, number, number] }>();
        for (const s of groupShapes) {
          updates.set(s.id, { position: [s.position[0], s.position[1], s.position[2] + delta] });
        }
        store.applyRigidTransforms(updates);
      };
      input.addEventListener('blur', commit, { once: true });
      input.addEventListener('keydown', (ke) => {
        if (ke.key === 'Enter') input.blur();
        else if (ke.key === 'Escape') {
          input.value = String(Math.round(cornerZ));
          input.blur();
        }
        ke.stopPropagation();
      });
    });

    return div;
  }

  /**
   * Modus-velger (Flytt / Størrelse / Roter) med snap-rad i samme mørke boks
   * rett ved siden av valgte figur(er).
   */
  function createModeButtons(): HTMLDivElement | null {
    if (store.readOnly) return null;
    const hasSnapRow = gizmoMode === 'translate' || gizmoMode === 'rotate';

    const box = document.createElement('div');
    box.style.cssText = `
      pointer-events: auto;
      display: flex;
      flex-direction: column;
      gap: 4px;
      background: rgba(15, 23, 42, 0.86);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      border-radius: ${hasSnapRow ? '12px' : '999px'};
      padding: ${hasSnapRow ? '5px 6px' : '3px'};
      box-shadow: 0 4px 12px rgba(15, 23, 42, 0.25);
      user-select: none;
    `;
    box.addEventListener('pointerdown', (e) => e.stopPropagation());
    box.addEventListener('click', (e) => e.stopPropagation());

    // Rad 1: Flytt · Størrelse · Roter
    const modeRow = document.createElement('div');
    modeRow.style.cssText = 'display: flex; flex-wrap: wrap; align-items: center; gap: 3px;';

    const items: Array<{ mode: 'translate' | 'scale' | 'rotate'; icon: string; label: string; tip: string }> = [
      { mode: 'translate', icon: 'fa-up-down-left-right', label: config.texts.sceneMove, tip: config.texts.sceneMoveTip },
      { mode: 'scale', icon: 'fa-up-right-and-down-left-from-center', label: config.texts.sceneResize, tip: config.texts.sceneResizeTip },
      { mode: 'rotate', icon: 'fa-rotate-right', label: config.texts.sceneRotateMode, tip: config.texts.sceneRotateModeTip },
    ];

    for (const item of items) {
      const active = gizmoMode === item.mode;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.title = item.tip;
      btn.setAttribute('aria-pressed', String(active));
      btn.style.cssText = `
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 4px 9px;
        background: ${active ? 'var(--primary-color, #2563eb)' : 'transparent'};
        color: ${active ? '#ffffff' : '#e2e8f0'};
        border: none;
        border-radius: 999px;
        font-size: 11.5px;
        font-weight: 600;
        font-family: inherit;
        white-space: nowrap;
        cursor: pointer;
      `;
      btn.innerHTML = `<i class="fa-solid ${item.icon}" aria-hidden="true"></i><span>${item.label}</span>`;
      btn.addEventListener('pointerdown', (e) => e.stopPropagation());
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        setGizmoMode(item.mode);
      });
      modeRow.appendChild(btn);
    }
    box.appendChild(modeRow);

    // Rad 2: Snap-valg (kun i Flytt- og Roter-modus)
    if (hasSnapRow) {
      const snapRow = document.createElement('div');
      snapRow.style.cssText = `
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 3px;
        padding-top: 4px;
        border-top: 1px solid rgba(255, 255, 255, 0.12);
      `;

      const lbl = document.createElement('span');
      lbl.textContent = gizmoMode === 'rotate' ? config.texts.transformSnap : 'Snap:';
      lbl.style.cssText = 'font-size: 10.5px; color: #94a3b8; margin: 0 2px 0 3px; white-space: nowrap;';
      snapRow.appendChild(lbl);

      const makeSnapPill = (text: string, active: boolean, onClick: () => void) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = text;
        b.setAttribute('aria-pressed', String(active));
        b.style.cssText = `
          padding: 2.5px 7px;
          border: none;
          border-radius: 999px;
          background: ${active ? 'var(--primary-color, #2563eb)' : 'rgba(255, 255, 255, 0.1)'};
          color: ${active ? '#ffffff' : '#e2e8f0'};
          font-size: 10.5px;
          font-weight: 600;
          font-family: inherit;
          white-space: nowrap;
          cursor: pointer;
        `;
        b.addEventListener('pointerdown', (e) => e.stopPropagation());
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          onClick();
        });
        return b;
      };

      if (gizmoMode === 'translate') {
        for (const mm of [0.1, 0.5, 1, 10]) {
          snapRow.appendChild(makeSnapPill(`${mm} mm`, moveSnapMm === mm, () => setMoveSnap(mm)));
        }
      } else if (gizmoMode === 'rotate') {
        for (const deg of [1, 22.5, 45, 90]) {
          snapRow.appendChild(makeSnapPill(`${deg}°`, store.rotateSnapDeg === deg, () => setRotateSnap(deg)));
        }
      }

      box.appendChild(snapRow);
    }

    return box;
  }

  function createGroupActionButtons(shapes: typeof store.project.shapes): HTMLDivElement | null {
    if (shapes.length < 2) return null;  // ingen knapper for én

    // Detekter om ALLE valgte deler samme groupId (= "kan avgruppere")
    const firstGroupId = shapes[0].groupId;
    const allSameGroup = firstGroupId !== null && shapes.every((s) => s.groupId === firstGroupId);

    const wrap = document.createElement('div');
    wrap.style.cssText = `
      pointer-events: auto;
      display: flex;
      gap: 4px;
      background: rgba(15, 23, 42, 0.85);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      border-radius: 999px;
      padding: 4px;
      box-shadow: 0 4px 12px rgba(15, 23, 42, 0.25);
      user-select: none;
    `;

    const ACTION_BTN_CSS = (bg: string) => `
      padding: 4px 12px;
      background: ${bg}; color: white;
      border: none; border-radius: 999px;
      font-size: 12px; font-weight: 600; font-family: inherit;
      cursor: pointer;
    `;

    if (!allSameGroup) {
      const btn = document.createElement('button');
      btn.textContent = 'Grupper';
      btn.style.cssText = ACTION_BTN_CSS('var(--primary-color, #2563eb)');
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        store.groupSelected();
      });
      wrap.appendChild(btn);
    } else {
      const btn = document.createElement('button');
      btn.textContent = 'Avgrupper';
      btn.style.cssText = ACTION_BTN_CSS('#f59e0b');
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        store.ungroupSelected();
      });
      wrap.appendChild(btn);
    }

    // Slett-knapp for begge tilstander
    const delBtn = document.createElement('button');
    delBtn.textContent = 'Slett';
    delBtn.style.cssText = ACTION_BTN_CSS('#ef4444');
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      store.deleteShapes([...store.selectedIds]);
    });
    wrap.appendChild(delBtn);

    return wrap;
  }

  function makeGuideMaterial(): LineMaterial {
    // Line2/LineMaterial gir ekte tykke linjer via shader (linewidth funker IKKE
    // med vanlig LineBasicMaterial pga WebGL-begrensning til 1px).
    const mat = new LineMaterial({
      color: 0x00aaff,
      linewidth: 3,  // i pixels
      transparent: true,
      opacity: 1.0,
      depthTest: false,
      worldUnits: false,
      // Stiplet: linja er et mål, ikke en kant på modellen.
      dashed: true,
      dashSize: 2,
      gapSize: 1.5,
    });
    mat.resolution.set(
      renderer.domElement.clientWidth,
      renderer.domElement.clientHeight,
    );
    return mat;
  }

  function makeGuideLine(start: THREE.Vector3, end: THREE.Vector3, mat: LineMaterial): Line2 {
    const geom = new LineGeometry();
    geom.setPositions([start.x, start.y, start.z, end.x, end.y, end.z]);
    const line = new Line2(geom, mat);
    line.computeLineDistances();
    line.renderOrder = 999;
    return line;
  }

  // ── Måle-etikettene som én liste ved siden av utvalget ────────────────────
  // Før hang B, D, H og Z langs hver sin kant. Det viste tydelig hvilken kant
  // hvert mål gjaldt, men de lå spredt rundt — og oppå — figuren man prøvde å
  // se på. Nå står de samlet i én liste ved siden av utvalget.

  const DIM_STACK_CSS = `
    position: absolute;
    top: 0;
    left: 0;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 4px;
    max-width: calc(100% - 56px);
    pointer-events: none;  /* radene slår den på igjen selv */
  `;

  function createDimStack(): HTMLDivElement {
    const stack = document.createElement('div');
    stack.className = 'akse-dim-stack';
    stack.style.cssText = DIM_STACK_CSS;
    return stack;
  }

  /** Utvalget lista skal legge seg ved siden av, i brukerens rom. */
  type DimAnchorBox = { cx: number; cy: number; cz: number; w: number; d: number; h: number; offset: number };

  let dimStackHost: HTMLDivElement;
  let dimStack: {
    el: HTMLDivElement;
    box: DimAnchorBox;
    side: DimStackSide;
    lastX: number;
    lastY: number;
    lastSide: DimStackSide | null;
  } | null = null;

  function mountDimStack(stack: HTMLDivElement, box: DimAnchorBox) {
    if (stack.childElementCount === 0 || !dimStackHost) return;
    dimStackHost.replaceChildren(stack);
    dimStack = { el: stack, box, side: 'left', lastX: NaN, lastY: NaN, lastSide: null };
    positionDimStack();

    if (pendingDimEditIndex !== null) {
      const idx = pendingDimEditIndex;
      pendingDimEditIndex = null;
      const target = stack.querySelectorAll<HTMLElement>('.akse-dim-label')[idx];
      if (target) target.click();
    }
  }

  /**
   * Projiser de fire sidene av utvalget til skjermpiksler og finn ytterpunktene
   * til venstre og høyre — slik at panelet kan ligge på venstre side når det er
   * plass, og flippe til høyre eller klemmes inn i synlig område på lav oppløsning.
   */
  function projectDimAnchors(
    box: DimAnchorBox,
    vw: number,
    vh: number,
  ): { left: ScreenPoint | null; right: ScreenPoint | null } {
    const { cx, cy, cz, w, d, offset } = box;
    // three (x, y, z) = bruker (x, z, −y)
    const kandidater = [
      new THREE.Vector3(cx - w / 2 - offset, cz, -cy),
      new THREE.Vector3(cx + w / 2 + offset, cz, -cy),
      new THREE.Vector3(cx, cz, -(cy - d / 2 - offset)),
      new THREE.Vector3(cx, cz, -(cy + d / 2 + offset)),
    ];
    let left: ScreenPoint | null = null;
    let right: ScreenPoint | null = null;
    for (const k of kandidater) {
      const p = k.project(camera);
      if (p.z > 1) continue; // bak kameraet
      const sx = (p.x * 0.5 + 0.5) * vw;
      const sy = (-p.y * 0.5 + 0.5) * vh;
      if (!left || sx < left.x) left = { x: sx, y: sy };
      if (!right || sx > right.x) right = { x: sx, y: sy };
    }
    return { left, right };
  }

  function positionDimStack() {
    if (!dimStack || !containerEl || !camera) return;
    const vw = containerEl.clientWidth;
    const vh = containerEl.clientHeight;
    if (vw <= 0 || vh <= 0) return;

    const { left, right } = projectDimAnchors(dimStack.box, vw, vh);
    const placed = placeDimStack(
      left,
      right,
      { width: dimStack.el.offsetWidth, height: dimStack.el.offsetHeight },
      {
        width: vw,
        height: vh,
        leftInset: 28,
        rightInset: 28,
        topInset: 58,
        bottomInset: 12 + sceneBottomInset,
      },
      dimStack.side,
    );

    dimStack.side = placed.side;
    if (placed.side !== dimStack.lastSide) {
      dimStack.el.style.alignItems = placed.side === 'left' ? 'flex-end' : 'flex-start';
      dimStack.lastSide = placed.side;
    }
    if (placed.x !== dimStack.lastX || placed.y !== dimStack.lastY) {
      dimStack.el.style.transform = `translate(${placed.x}px, ${placed.y}px)`;
      dimStack.lastX = placed.x;
      dimStack.lastY = placed.y;
    }
  }

  function addGuideLine(start: THREE.Vector3, end: THREE.Vector3) {
    const mat = makeGuideMaterial();
    dimensionRoot.add(makeGuideLine(start, end, mat));

    // Tick-merker (små perpendikulære streker) ved hver ende
    const dir = end.clone().sub(start).normalize();
    const candidates = [
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, 0, 1),
    ];
    const tickDir = candidates
      .map((c) => ({ axis: c, score: Math.abs(c.dot(dir)) }))
      .sort((a, b) => a.score - b.score)[0].axis.clone().multiplyScalar(3);

    for (const pt of [start, end]) {
      dimensionRoot.add(makeGuideLine(pt.clone().sub(tickDir), pt.clone().add(tickDir), mat));
    }
  }

  function createSizeLabel(
    shapeId: string,
    field: 'size',
    axis: 0 | 1 | 2,
    abbr: string,
    value: number,
  ): HTMLDivElement {
    const div = document.createElement('div');
    div.className = 'akse-dim-label';
    div.style.cssText = DIM_LABEL_CSS;
    div.textContent = `${abbr}: ${Math.round(value)} mm`;

    div.addEventListener('click', (e) => {
      e.stopPropagation();
      // Allerede i redigeringsmodus? Da bobler klikket fra input-et (f.eks. spinner-
      // pilene) opp hit — ikke gjenskap feltet, ellers nullstilles verdien.
      if (div.querySelector('input')) return;
      const input = startEditingLabel(div, abbr, value, '1');

      const commit = () => {
        const newVal = Math.max(1, Number(input.value) || 1);
        const shape = store.project.shapes.find((sh) => sh.id === shapeId);
        if (shape) {
          const oldSize = shape[field][axis];
          const newSize = [...shape[field]] as [number, number, number];
          newSize[axis] = newVal;
          // Bevar corner-posisjon (samme logikk som TransformPanel) så Z ikke
          // endres når H endres, X ikke endres når B endres, osv.
          const delta = (newVal - oldSize) / 2;
          const newPos = [...shape.position] as [number, number, number];
          newPos[axis] = shape.position[axis] + delta;
          store.updateShape(shapeId, { [field]: newSize, position: newPos });
        }
        // The $effect will rebuild labels with new value
      };
      input.addEventListener('blur', commit, { once: true });
      input.addEventListener('keydown', (ke) => {
        if (ke.key === 'Enter') {
          input.blur();
        } else if (ke.key === 'Escape') {
          // Restore label without committing
          input.value = String(Math.round(value));
          input.blur();
        }
        ke.stopPropagation();  // Don't trigger Akse.svelte's keyboard shortcuts
      });
    });

    return div;
  }

  /**
   * Z-løft-etikett: viser hvor høyt over arbeidsflaten figurens bunn er.
   * Klikkbar — bruker kan endre løfte-høyden direkte. Z=0 = på arbeidsflaten.
   * Konverterer mellom corner-Z (det brukeren ser) og center-Z (intern: corner + size_z/2).
   */
  function createZLiftLabel(
    shapeId: string,
    cornerZ: number,
  ): HTMLDivElement {
    const div = document.createElement('div');
    div.className = 'akse-dim-label';
    div.style.cssText = DIM_LABEL_CSS;
    div.textContent = `Z: ${Math.round(cornerZ)} mm`;

    div.addEventListener('click', (e) => {
      e.stopPropagation();
      // Allerede i redigeringsmodus? Da bobler klikket fra input-et (f.eks. spinner-
      // pilene) opp hit — ikke gjenskap feltet, ellers nullstilles verdien.
      if (div.querySelector('input')) return;
      const input = startEditingLabel(div, 'Z', cornerZ, '0');

      const commit = () => {
        const newCornerZ = Math.max(0, Number(input.value) || 0);
        const shape = store.project.shapes.find((s) => s.id === shapeId);
        if (shape) {
          const newCenterZ = newCornerZ + shapeHalfExtents(shape)[2];
          const newPos: [number, number, number] = [
            shape.position[0],
            shape.position[1],
            newCenterZ,
          ];
          store.updateShape(shapeId, { position: newPos });
        }
      };
      input.addEventListener('blur', commit, { once: true });
      input.addEventListener('keydown', (ke) => {
        if (ke.key === 'Enter') input.blur();
        else if (ke.key === 'Escape') {
          input.value = String(Math.round(cornerZ));
          input.blur();
        }
        ke.stopPropagation();
      });
    });

    return div;
  }

  /** Flytende "Rediger plantegning"-knapp over sketch-figurer. */
  function createEditSketchButton(shapeId: string): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'akse-edit-sketch-btn';
    btn.style.cssText = `
      pointer-events: auto;
      cursor: pointer;
      background: #fffbeb;
      color: #92400e;
      border: 1px solid #fcd34d;
      border-radius: 999px;
      padding: 4px 12px;
      font-size: 12px;
      font-weight: 600;
      font-family: inherit;
      user-select: none;
      white-space: nowrap;
      box-shadow: 0 2px 6px rgba(15, 23, 42, 0.15);
    `;
    btn.innerHTML = '<i class="fa-solid fa-compass-drafting" aria-hidden="true"></i> Rediger plantegning';
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      store.requestEditSketch(shapeId);
    });
    btn.addEventListener('pointerdown', (e) => e.stopPropagation());

    return btn;
  }

  function updateGizmo() {
    // Kun i pointer-modus og Flytt-modus: Størrelse eies av hjørnehåndtakene,
    // og Roter eies av de tre 3D-buepilene (som virker likt på én og flere figurer).
    if (store.inputMode !== 'pointer' || gizmoMode !== 'translate') {
      transformControls?.detach();
      return;
    }
    const selected = store.selectedShapes();
    if (selected.length === 0) {
      transformControls?.detach();
      return;
    }
    if (!gizmoTarget) {
      gizmoTarget = new THREE.Object3D();
      scene.add(gizmoTarget);
    }

    if (selected.length === 1) {
      const s = selected[0];
      // User Z-up → Three.js Y-up swap
      gizmoTarget.position.set(s.position[0], s.position[2], -s.position[1]);
      gizmoTarget.rotation.set(
        THREE.MathUtils.degToRad(s.rotation[0]),
        THREE.MathUtils.degToRad(s.rotation[2]),
        THREE.MathUtils.degToRad(s.rotation[1]),
      );
    } else {
      // Gruppe: pilene står i midten av utvalget og peker langs aksene.
      const midt = selectionCenter(selected);
      gizmoTarget.position.set(midt[0], midt[2], -midt[1]);
      gizmoTarget.rotation.set(0, 0, 0);
    }
    transformControls.attach(gizmoTarget);
  }

  /** Flytt gizmoen til et punkt i brukerens rom: (x, y, z) → three (x, z, −y). */
  function setGizmoPosition(p: [number, number, number]) {
    gizmoTarget?.position.set(p[0], p[2], -p[1]);
  }

  /** Samme midtpunkt, rundet — gizmoens startpunkt må ligge på samme rutenett
   *  som posisjonene som skrives, ellers forskyves utvalget ett hakk. */
  function selectionCenterRounded(shapes: Shape[]): [number, number, number] {
    const m = selectionCenter(shapes);
    return [Math.round(m[0]), Math.round(m[1]), Math.round(m[2])];
  }

  /** Midtpunktet i boksen rundt flere figurer, i brukerens rom. */
  function selectionCenter(shapes: Shape[]): [number, number, number] {
    const box = store.selectionBounds(shapes);
    if (!box) return [0, 0, 0];
    return [
      (box.min[0] + box.max[0]) / 2,
      (box.min[1] + box.max[1]) / 2,
      (box.min[2] + box.max[2]) / 2,
    ];
  }

  function onGizmoChange() {
    if (!gizmoTarget) return;
    const valgt = store.selectedShapes();
    if (valgt.length === 0) return;
    if (valgt.length > 1) {
      moveGroupByGizmo();
      return;
    }
    const s = valgt[0];
    const p = gizmoTarget.position;
    const r = gizmoTarget.rotation;

    // Pilene flytter i alle tre retninger, så her kan figuren også lande
    // oppå noe. Snappen regnes på bevegelsen fra der draget startet, og det
    // snappede tallet skrives som det er — ville det gått gjennom
    // heltallsrundingen under, ville kontakten blitt brutt igjen.
    let posisjon: [number, number, number] = [
      Math.round(p.x),
      Math.round(-p.z),
      Math.round(p.y),
    ];
    if (gizmoStartPos) {
      // Stoppet mot arbeidsplaten regnes på selve flyttingen, ikke etterpå på
      // figuren: storen løfter en figur som havner under platen, og da ville
      // den forskjøvet seg i forhold til forhåndsvisningen i scenen.
      const delta = groundedDeltaForBox(
        gizmoStartBox,
        applySnap(
          [
            posisjon[0] - gizmoStartPos[0],
            posisjon[1] - gizmoStartPos[1],
            posisjon[2] - gizmoStartPos[2],
          ],
          [0, 1, 2],
        ),
      );
      posisjon = [
        gizmoStartPos[0] + delta[0],
        gizmoStartPos[1] + delta[1],
        gizmoStartPos[2] + delta[2],
      ];
      // Sett pilene der figuren faktisk havnet. TransformControls flytter
      // gizmoen fritt dit pekeren drar, så uten dette blir den liggende igjen
      // under arbeidsplaten mens figuren står på den. Neste musebevegelse
      // regnes fra draget sitt startpunkt, ikke herfra, så det er trygt.
      setGizmoPosition(posisjon);
    }

    if (gizmoStartPos) {
      applyLiveMove([
        posisjon[0] - gizmoStartPos[0],
        posisjon[1] - gizmoStartPos[1],
        posisjon[2] - gizmoStartPos[2],
      ]);
    }

    store.updateShape(s.id, {
      position: posisjon,
      rotation: [
        Math.round(THREE.MathUtils.radToDeg(r.x)),
        Math.round(THREE.MathUtils.radToDeg(r.z)),
        Math.round(THREE.MathUtils.radToDeg(r.y)),
      ],
    });
  }

  /**
   * Flytt hele utvalget med pilene.
   *
   * Gizmoen står i midten av utvalget og flytter bare seg selv; figurene må
   * forskyves like mye hver. Bevegelsen regnes fra der draget startet, ikke
   * fra forrige bilde — da samler ikke avrundingen seg opp underveis.
   */
  function moveGroupByGizmo() {
    if (!gizmoTarget || !gizmoStartPos) return;
    const p = gizmoTarget.position;
    const nå: [number, number, number] = [Math.round(p.x), Math.round(-p.z), Math.round(p.y)];
    const delta = groundedDeltaForBox(
      gizmoStartBox,
      applySnap(
        [nå[0] - gizmoStartPos[0], nå[1] - gizmoStartPos[1], nå[2] - gizmoStartPos[2]],
        [0, 1, 2],
      ),
    );
    // Som for én figur: pilene skal stå der utvalget havnet, ikke der pekeren
    // dro dem — ellers sklir de under arbeidsplaten mens figurene står på den.
    setGizmoPosition([
      gizmoStartPos[0] + delta[0],
      gizmoStartPos[1] + delta[1],
      gizmoStartPos[2] + delta[2],
    ]);
    applyLiveMove(delta);
    const updates = new Map<string, { position: [number, number, number] }>();
    for (const [id, start] of gizmoStartShapes.entries()) {
      updates.set(id, {
        position: [start[0] + delta[0], start[1] + delta[1], start[2] + delta[2]],
      });
    }
    store.applyRigidTransforms(updates);
  }

  function handleKeyDown(e: KeyboardEvent) {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.key === 'Escape' && viewsMenuOpen) {
      viewsMenuOpen = false;
      return;
    }
    if (e.key === 'Escape' && measureMode) {
      // Første Esc avbryter punktet man holder på med, neste lukker verktøyet
      // og rydder bort målene.
      if (measurePending) {
        measurePending = null;
        renderMeasurements();
      } else {
        exitMeasureMode();
      }
      return;
    }
    if ((e.key === 'd' || e.key === 'D') && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      toggleMeasureMode();
      return;
    }
    // Er en modal åpen, eier den tastaturet. Uten dette traff T og R også
    // gizmoen bak Plantegning og Tegning, som begge bruker de tastene selv.
    if (store.shortcutsOpen || document.querySelector('.modal-backdrop')) return;

    if (!e.ctrlKey && !e.metaKey && !e.altKey) {
      const view = STANDARD_VIEWS.find((v) => v.key === e.key);
      if (view) {
        e.preventDefault();
        applyStandardView(view.view);
        return;
      }
      if (e.key === '0') {
        e.preventDefault();
        applyStandardView('home');
        return;
      }
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        fitAllInView();
        return;
      }
    }
    if (e.key === 'y' || e.key === 'Y') {
      // Y ligger ved siden av T og R, som er de to andre modusene.
      setGizmoMode('scale');
    } else if (e.key === 't' || e.key === 'T') {
      setGizmoMode('translate');
    } else if (e.key === 'r' || e.key === 'R') {
      // R = roter rundt sist valgte akse (default Z)
      setRotateAxis(rotateAxis);
    } else if (
      gizmoMode === 'translate' &&
      store.selectedIds.size > 0 &&
      (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown')
    ) {
      // Piltaster flytter valgte figurer ett move-snap-steg.
      // Shift+opp/ned = langs Z (opp/ned); ellers i arbeidsplanet (X/Y).
      e.preventDefault();
      const s = moveSnapMm;
      if (e.shiftKey && e.key === 'ArrowUp') nudgePosition(0, 0, s);
      else if (e.shiftKey && e.key === 'ArrowDown') nudgePosition(0, 0, -s);
      else if (e.key === 'ArrowLeft') nudgePosition(-s, 0);
      else if (e.key === 'ArrowRight') nudgePosition(s, 0);
      else if (e.key === 'ArrowUp') nudgePosition(0, s);
      else nudgePosition(0, -s);
    }
    // Scale via panel — ikke gizmo (Task 20)
  }

  function setGizmoMode(mode: 'translate' | 'rotate' | 'scale') {
    gizmoMode = mode;
    if (transformControls) {
      transformControls.showX = true;
      transformControls.showY = true;
      transformControls.showZ = true;
    }
    if (mode !== 'translate') {
      transformControls?.detach();
      return;
    }
    transformControls?.setMode('translate');
    updateGizmo();
  }

  function setRotateSnap(deg: number) {
    store.rotateSnapDeg = deg;
    transformControls?.setRotationSnap(THREE.MathUtils.degToRad(deg));
  }

  function setRotateAxis(axis: 0 | 1 | 2) {
    rotateAxis = axis;
    setGizmoMode('rotate');
  }

  // Aktiv rotasjons-akse (for farge og navn på slider/knapper).
  let activeAxis = $derived(rotateAxisDef(rotateAxis));

  let sliderAngle = $derived(store.selectedIds.size === 0 ? 0 : groupSliderAngle);

  let sliderLastDelta = 0;

  function beginSliderRotate() {
    if (sliderTxOpen) return;
    const sel = store.selectedShapes();
    if (sel.length === 0) return;
    sliderTxOpen = true;
    sliderLastDelta = 0;
    sliderStartShapes = sel.map((s) => ({
      id: s.id,
      position: [...s.position] as [number, number, number],
      rotation: [...s.rotation] as [number, number, number],
    }));
    sliderStartPivot = sel.length === 1 ? ([...sel[0].position] as [number, number, number]) : selectionCenter(sel);
    sliderStartAngle = sliderAngle;
    const pivotThree = new THREE.Vector3(sliderStartPivot[0], sliderStartPivot[2], -sliderStartPivot[1]);
    beginLiveRotate(sel.map((s) => s.id), rotateAxis, pivotThree);
  }

  function endSliderRotate() {
    if (!sliderTxOpen) return;
    const shapes = sliderStartShapes;
    const delta = sliderLastDelta;
    const pivot = sliderStartPivot;
    sliderTxOpen = false;
    sliderStartShapes = null;
    sliderLastDelta = 0;

    if (shapes && Math.abs(delta) > 1e-6) {
      if (shapes.length === 1) {
        const s0 = shapes[0];
        const updates = rotateShapesRigidly([s0], rotateAxis, delta, pivot);
        const u = updates.get(s0.id);
        if (u) store.updateShape(s0.id, { rotation: u.rotation });
      } else {
        const updates = rotateShapesRigidly(shapes, rotateAxis, delta, pivot);
        store.applyRigidTransforms(updates);
      }
    }
    endLiveRotate();
  }

  /** Sett absolutt rotasjon rundt aktiv akse for alle valgte figurer (60fps live). */
  function applyRotationAngle(value: number) {
    if (store.readOnly) return;
    if (!sliderStartShapes) beginSliderRotate();
    if (!sliderStartShapes) return;
    const delta = value - sliderStartAngle;
    sliderLastDelta = delta;
    applyLiveRotate(delta);
    groupSliderAngle = ((value % 360) + 360) % 360;
  }

  /** Velg snap-steg for flytting (piltaster + gizmo-drag). */
  function setMoveSnap(mm: number) {
    moveSnapMm = mm;
    transformControls?.setTranslationSnap(mm);
  }

  /** Roter valgte figurer ett snap-steg (dir=±1) rundt aksen, og velg aksen. */
  function nudgeRotation(axis: 0 | 1 | 2, dir: 1 | -1) {
    if (store.readOnly) return;
    setRotateAxis(axis);  // velg akse + gå til rotér-modus (slider følger)
    const sel = store.selectedShapes();
    if (sel.length === 0) return;
    const delta = dir * store.rotateSnapDeg;
    if (sel.length === 1) {
      const sh = sel[0];
      const updates = rotateShapesRigidly([sh], axis, delta, sh.position);
      const u = updates.get(sh.id);
      if (u) store.updateShape(sh.id, { rotation: u.rotation });
      groupSliderAngle = (((groupSliderAngle + delta) % 360) + 360) % 360;
      return;
    }
    const pivot = selectionCenter(sel);
    const updates = rotateShapesRigidly(sel, axis, delta, pivot);
    store.applyRigidTransforms(updates);
    groupSliderAngle = (((groupSliderAngle + delta) % 360) + 360) % 360;
  }

  /** Flytt valgte figurer (dx,dy,dz i mm). dz>0 = oppover langs Z. Ett angre-steg.
   *  Hele utvalget stopper samlet ved arbeidsplaten — se groundedDeltaForBox. */
  function nudgePosition(dx: number, dy: number, dz = 0) {
    if (store.readOnly) return;
    const sel = store.selectedShapes();
    if (sel.length === 0) return;
    const [sx, sy, sz] = groundedDeltaForBox(store.selectionBounds(sel), [dx, dy, dz]);
    const updates = new Map<string, { position: [number, number, number] }>();
    for (const sh of sel) {
      updates.set(sh.id, {
        position: [sh.position[0] + sx, sh.position[1] + sy, sh.position[2] + sz],
      });
    }
    store.applyRigidTransforms(updates);
  }

  // rAF-id for en utsatt tung rebuild (se rebuildMeshes).
  let deferredRebuildRaf: number | null = null;

  function rebuildMeshes(shapes: typeof store.project.shapes) {
    if (!csgEngine || !shapeRoot) return;

    // Når en tung kompilering er flagget (gruppering av tekst e.l.): utsett selve
    // compile-en til etter at nettleseren har rukket å tegne spinneren. Uten dette
    // kjøres compile synkront i samme oppdatering som flagget settes (selectedIds-
    // effekten kaller rebuildMeshes umiddelbart), tråden blokkeres, og spinneren
    // rekker aldri å vises. Dobbel rAF garanterer minst én paint før vi blokkerer.
    if (store.isCompiling) {
      if (deferredRebuildRaf !== null) return;  // allerede planlagt
      deferredRebuildRaf = requestAnimationFrame(() => {
        deferredRebuildRaf = requestAnimationFrame(() => {
          deferredRebuildRaf = null;
          doRebuildMeshes(store.project.shapes);
          store.isCompiling = false;
        });
      });
      return;
    }

    doRebuildMeshes(shapes);
  }

  function doRebuildMeshes(shapes: typeof store.project.shapes) {
    if (!csgEngine || !shapeRoot) return;

    // Tøm eksisterende
    while (shapeRoot.children.length > 0) {
      const c = shapeRoot.children[0];
      shapeRoot.remove(c);
      // ikke disposere geometrier her — csgEngine eier dem
    }

    const compiled = csgEngine.compile(shapes);
    const groupBounds = new Map<string, { min: [number, number, number]; max: [number, number, number] }>();
    for (const c of compiled) {
      if (c.mesh) {
        // Behold det csgEngine alt har satt (isHoleGhost) — det avgjør både
        // overlapp-markeringen under og hva STL-eksporten tar med.
        c.mesh.userData = { ...c.mesh.userData, groupId: c.groupId, shapeIds: c.shapeIds };
        // Geometrien er bygget rundt gruppas origo, ikke i verdenskoordinater:
        // bruker (x, y, z) → three (x, z, −y).
        c.mesh.position.set(c.origin[0], c.origin[2], -c.origin[1]);
        shapeRoot.add(c.mesh);
        if (c.groupId) {
          c.mesh.updateMatrixWorld(true);
          const b = boundsOf(c.mesh);
          if (b) groupBounds.set(c.groupId, b);
        }
      }
    }
    store.setCompiledGroupBounds(groupBounds);

    updateOverlapMarkers();
  }

  // ── Overlapp mellom et løst hull og en figur ──────────────────────────────
  // Et hull som ennå ikke er gruppert viser bare hvor hullet *ligger*. Det som
  // er interessant er hvor det kommer til å bite: sonen der hullet og figuren
  // deler plass. Den markeres med en ramme og en svak tone, så man ser hvor
  // mye av figuren som faktisk blir borte før man grupperer.
  //
  // Sonen er snittet av de aksejusterte boksene, ikke den ekte CSG-skjæringen.
  // En ekte skjæring måtte regnes om for hver eneste musebevegelse mens hullet
  // dras, og det er nøyaktig det vi ikke kan be de gamle maskinene om.

  const OVERLAP_COLOR = 0xf59e0b;
  /** Under dette er det berøring, ikke overlapp — ingen grunn til å markere. */
  const MIN_OVERLAP_MM = 0.05;

  function clearOverlapMarkers() {
    if (!overlapRoot) return;
    while (overlapRoot.children.length > 0) {
      const c = overlapRoot.children[0] as THREE.Mesh;
      overlapRoot.remove(c);
      c.geometry?.dispose();
      (c.material as THREE.Material)?.dispose?.();
    }
  }

  function updateOverlapMarkers() {
    clearOverlapMarkers();
    if (!overlapRoot || !shapeRoot) return;

    // Ingen løse hull → ingenting å markere, og ingen grunn til å måle noe.
    const ghosts = shapeRoot.children.filter((c) => c.userData?.isHoleGhost);
    if (ghosts.length === 0) return;

    const faste = shapeRoot.children.filter((c) => !c.userData?.isHoleGhost);
    if (faste.length === 0) return;

    const bokser = (liste: THREE.Object3D[]) =>
      liste.map((o) => new THREE.Box3().setFromObject(o)).filter((b) => !b.isEmpty());

    for (const hull of bokser(ghosts)) {
      for (const fast of bokser(faste)) {
        const snitt = hull.clone().intersect(fast);
        if (snitt.isEmpty()) continue;
        const str = snitt.getSize(new THREE.Vector3());
        if (str.x < MIN_OVERLAP_MM || str.y < MIN_OVERLAP_MM || str.z < MIN_OVERLAP_MM) continue;
        addOverlapMarker(snitt, str);
      }
    }
  }

  function addOverlapMarker(box: THREE.Box3, size: THREE.Vector3) {
    const senter = box.getCenter(new THREE.Vector3());

    const fyll = new THREE.Mesh(
      new THREE.BoxGeometry(size.x, size.y, size.z),
      new THREE.MeshBasicMaterial({
        color: OVERLAP_COLOR,
        transparent: true,
        opacity: 0.14,
        depthTest: false,
        depthWrite: false,
      }),
    );
    fyll.position.copy(senter);
    fyll.renderOrder = 4;
    overlapRoot.add(fyll);

    const ramme = new THREE.LineSegments(
      new THREE.EdgesGeometry(fyll.geometry),
      new THREE.LineBasicMaterial({
        color: OVERLAP_COLOR,
        transparent: true,
        opacity: 0.95,
        depthTest: false,
      }),
    );
    ramme.position.copy(senter);
    ramme.renderOrder = 5;
    overlapRoot.add(ramme);
  }
</script>

<div class="scene-wrapper" class:place-mode={store.pendingShapeKind}>
  <div bind:this={containerEl} class="scene-container"></div>
  <div bind:this={dimStackHost} class="dim-stack-layer"></div>

  {#if webglUnavailable}
    <div class="webgl-missing" role="alert">
      <div class="webgl-card">
        <h2>{config.texts.webglUnavailableTitle}</h2>
        <p>{config.texts.webglUnavailableBody}</p>
        <p class="hint">{config.texts.webglUnavailableHint}</p>
        {#if webglFailureReason()}
          <p class="reason">
            {interpolate(config.texts.webglUnavailableReason, { reason: webglFailureReason()! })}
          </p>
        {/if}
      </div>
    </div>
  {/if}

  {#if measureMode}
    <div class="place-hint measure-hint">{config.texts.sceneMeasureHint}</div>
  {/if}

  {#if store.pendingShapeKind}
    <div class="place-hint">
      Klikk på arbeidsflaten for å plassere figuren — eller trykk Esc for å avbryte
    </div>
  {/if}

  {#if arcDragBadge}
    {@const badgeDef = rotateAxisDef(arcDragBadge.axis)}
    <div
      class="arc-drag-badge"
      style="left: {arcDragBadge.x + 14}px; top: {arcDragBadge.y - 28}px; background: {badgeDef.color};"
    >
      {config.texts[badgeDef.labelKey]} {arcDragBadge.deg > 0 ? `+${arcDragBadge.deg}` : arcDragBadge.deg}°
    </div>
  {/if}

  {#if showBoxSelect}
    <div
      class="select-box"
      style="
        left: {Math.min(boxStartX, boxEndX)}px;
        top: {Math.min(boxStartY, boxEndY)}px;
        width: {Math.abs(boxEndX - boxStartX)}px;
        height: {Math.abs(boxEndY - boxStartY)}px;
      "
    ></div>
  {/if}

  <div class="top-left-controls">
    <div class="view-row">
      <button
        type="button"
        class="home-btn"
        onclick={resetCameraView}
        title={config.texts.sceneHomeTooltip}
        aria-label={config.texts.sceneHomeAria}
      >
        <i class="fa-solid fa-house icon" aria-hidden="true"></i>
        <span class="label">{config.texts.sceneHome}</span>
      </button>

      <button
        type="button"
        class="home-btn"
        onclick={fitAllInView}
        title={interpolate(config.texts.sceneViewFitTooltip, { key: 'F' })}
        aria-label={config.texts.sceneViewFit}
      >
        <i class="fa-solid fa-expand icon" aria-hidden="true"></i>
        <span class="label">{config.texts.sceneViewFit}</span>
      </button>

      <button
        type="button"
        class="home-btn"
        class:on={measureMode}
        onclick={toggleMeasureMode}
        title={interpolate(config.texts.sceneMeasureTooltip, { key: 'D' })}
        aria-label={config.texts.sceneMeasure}
        aria-pressed={measureMode}
      >
        <i class="fa-solid fa-ruler icon" aria-hidden="true"></i>
        <span class="label">{config.texts.sceneMeasure}</span>
      </button>

      {#if measurements.length > 0 || measurePending}
        <button
          type="button"
          class="home-btn"
          onclick={clearMeasurements}
          title={config.texts.sceneMeasureClear}
          aria-label={config.texts.sceneMeasureClear}
        >
          <i class="fa-solid fa-xmark icon" aria-hidden="true"></i>
        </button>
      {/if}

      <div class="views-menu-anchor">
        <button
          type="button"
          class="home-btn"
          onclick={() => (viewsMenuOpen = !viewsMenuOpen)}
          title={config.texts.sceneViewsTooltip}
          aria-label={config.texts.sceneViewsTooltip}
          aria-expanded={viewsMenuOpen}
        >
          <i class="fa-solid fa-cube icon" aria-hidden="true"></i>
          <span class="label">{config.texts.sceneViewsLabel}</span>
          <i class="fa-solid fa-chevron-down caret" aria-hidden="true"></i>
        </button>
        {#if viewsMenuOpen}
          <!-- Klikk utenfor lukker menyen; selve menyen stopper klikket sitt. -->
          <div class="views-menu" role="menu">
            {#each STANDARD_VIEWS as v (v.view)}
              <button
                type="button"
                class="view-item"
                role="menuitem"
                onclick={() => chooseView(v.view)}
                title={interpolate(config.texts.sceneViewTooltip, {
                  view: config.texts[v.labelKey],
                  key: v.key,
                })}
              >
                <i class="fa-solid {v.icon}" aria-hidden="true"></i>
                <span>{config.texts[v.labelKey]}</span>
                <kbd>{v.key}</kbd>
              </button>
            {/each}
          </div>
        {/if}
      </div>
    </div>
  </div>

  <ViewControls onOrbit={orbitCamera} onPan={panCamera} bottomInset={sceneBottomInset} />

  <!-- Hurtigtaster: samme plassering som i Vektor, nede til høyre i lerretet -->
  <button
    type="button"
    class="shortcuts-btn"
    style:bottom="{12 + sceneBottomInset}px"
    onclick={() => (store.shortcutsOpen = true)}
    title={config.texts.shortcutsOpenHint}
    aria-label={config.texts.shortcutsOpenHint}
  >
    <i class="fa-solid fa-keyboard" aria-hidden="true"></i>
  </button>

  {#if store.isCompiling}
    <div class="compiling-overlay">
      <div class="compiling-box">
        <div class="spinner" aria-hidden="true"></div>
        <span>{config.texts.sceneCompiling}</span>
      </div>
    </div>
  {/if}
</div>

<style>
  .scene-container {
    width: 100%;
    height: 100%;
    position: relative;
    touch-action: none;  /* viktig for pinch/orbit på touch */
  }
  .dim-stack-layer {
    position: absolute;
    inset: 0;
    pointer-events: none;
    overflow: hidden;
    z-index: 4;
  }
  .scene-wrapper {
    position: relative;
    width: 100%;
    height: 100%;
  }
  /* Felles container øverst til venstre: Hjem-knapp + (ved utvalg) modus-baren. */
  .shortcuts-btn {
    position: absolute;
    right: 12px;
    display: flex; align-items: center; justify-content: center;
    width: 32px; height: 32px;
    border: 1px solid var(--border-color, #e3e8f0);
    border-radius: var(--akse-radius-sm, 8px);
    background: var(--akse-glass, var(--card-bg, white));
    color: var(--text-secondary, #64748b);
    cursor: pointer; padding: 0; font-size: 14px;
    box-shadow: var(--akse-shadow-md, 0 2px 6px rgba(15, 23, 42, 0.12));
    transition: background 0.15s, color 0.15s;
    z-index: 5;
  }
  .shortcuts-btn:hover {
    background: var(--akse-tint, #e8f0fe);
    color: var(--primary-color, #2563eb);
  }
  .top-left-controls {
    position: absolute;
    top: 12px;
    left: 12px;
    display: flex;
    align-items: flex-start;
    gap: 8px;
    z-index: 5;
  }
  .home-btn {
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 9px 13px;
    background: rgba(255, 255, 255, 0.82);
    backdrop-filter: blur(12px) saturate(1.4);
    -webkit-backdrop-filter: blur(12px) saturate(1.4);
    border: 1px solid rgba(15, 23, 42, 0.1);
    border-radius: var(--akse-radius-md, 12px);
    cursor: pointer;
    font-family: inherit;
    font-size: 13px;
    font-weight: 500;
    color: #334155;
    box-shadow: var(--akse-shadow-md, 0 2px 6px rgba(0, 0, 0, 0.15));
    transition: color 0.15s, transform 0.1s;
  }
  .home-btn:hover { color: var(--primary-color, #2563eb); }
  .home-btn:active { transform: scale(0.95); }
  .home-btn .icon { font-size: 14px; line-height: 1; }
  /* Måleverktøyet er en modus, ikke en handling — den må se påslått ut. */
  .home-btn.on {
    background: #7c3aed;
    border-color: #7c3aed;
    color: white;
    box-shadow: 0 2px 8px rgba(124, 58, 237, 0.35);
  }
  .home-btn.on:hover { color: white; }

  /* Hjem / Tilpass / Visninger står som én rad; verktøypanelet til høyre. */
  .view-row {
    display: flex;
    align-items: flex-start;
    gap: 8px;
  }
  .views-menu-anchor { position: relative; }
  .home-btn .caret { font-size: 10px; opacity: 0.6; margin-left: 1px; }
  .views-menu {
    position: absolute;
    top: calc(100% + 6px);
    left: 0;
    min-width: 170px;
    display: flex;
    flex-direction: column;
    padding: 5px;
    background: rgba(255, 255, 255, 0.92);
    backdrop-filter: blur(12px) saturate(1.4);
    -webkit-backdrop-filter: blur(12px) saturate(1.4);
    border: 1px solid rgba(15, 23, 42, 0.1);
    border-radius: var(--akse-radius-md, 12px);
    box-shadow: var(--akse-shadow-md, 0 2px 6px rgba(0, 0, 0, 0.15));
    z-index: 6;
  }
  .view-item {
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 7px 9px;
    background: none;
    border: none;
    border-radius: var(--akse-radius-sm, 8px);
    cursor: pointer;
    font-family: inherit;
    font-size: 13px;
    color: #334155;
    text-align: left;
  }
  .view-item:hover { background: var(--akse-tint, #eef2ff); color: var(--primary-color, #2563eb); }
  .view-item i { width: 14px; text-align: center; font-size: 13px; }
  .view-item span { flex: 1; }
  .view-item kbd {
    font-family: inherit;
    font-size: 11px;
    font-weight: 600;
    color: #64748b;
    background: rgba(15, 23, 42, 0.06);
    border-radius: 4px;
    padding: 1px 6px;
  }

  .arc-drag-badge {
    position: absolute;
    pointer-events: none;
    z-index: 30;
    padding: 4px 10px;
    border-radius: 999px;
    color: #fff;
    font-size: 0.8rem;
    font-weight: 700;
    white-space: nowrap;
    box-shadow: 0 3px 10px rgba(15, 23, 42, 0.25);
  }

  .select-box {
    position: absolute;
    border: 1.5px dashed var(--primary-color, #2563eb);
    background: var(--akse-ring, rgba(37, 99, 235, 0.1));
    border-radius: 4px;
    pointer-events: none;
    z-index: 20;
  }
  .scene-wrapper.place-mode .scene-container {
    cursor: crosshair;
  }
  /* Forklaring når nettleseren ikke gir oss WebGL — dekker hele scenen, siden
     det ikke finnes noe å navigere i bak den. */
  .webgl-missing {
    position: absolute;
    inset: 0;
    z-index: 8;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
    background: var(--card-bg, #ffffff);
  }
  .webgl-card {
    max-width: 480px;
    text-align: left;
    color: var(--text-primary, #1f2937);
    font-size: 14px;
    line-height: 1.55;
  }
  .webgl-card h2 {
    margin: 0 0 10px;
    font-size: 17px;
    font-weight: 600;
  }
  .webgl-card p {
    margin: 0 0 10px;
  }
  .webgl-card .hint,
  .webgl-card .reason {
    color: var(--text-secondary, #6b7280);
    font-size: 13px;
  }
  .webgl-card .reason {
    margin-bottom: 0;
    font-family: var(--akse-font-mono, ui-monospace, monospace);
    overflow-wrap: anywhere;
  }
  .place-hint {
    position: absolute;
    /* Under knapperaden, ikke oppå den — og aldri i veien for et klikk:
       stripen er en forklaring, ikke noe man skal trykke på. */
    top: 62px;
    pointer-events: none;
    left: 50%;
    transform: translateX(-50%);
    background: var(--primary-color, #2563eb);
    color: white;
    padding: 9px 18px;
    border-radius: 999px;
    font-size: 13px;
    font-weight: 500;
    z-index: 6;
    box-shadow: var(--akse-shadow-md, 0 2px 6px rgba(0, 0, 0, 0.2));
    animation: akse-hint-in 0.25s cubic-bezier(0.34, 1.3, 0.64, 1);
  }
  /* Måle-stripen bruker verktøyets egen farge, ikke primærfargen. */
  .place-hint.measure-hint { background: #7c3aed; }
  @keyframes akse-hint-in {
    from { opacity: 0; transform: translateX(-50%) translateY(-8px); }
    to { opacity: 1; transform: translateX(-50%) translateY(0); }
  }

  /* Spinner-overlay mens en tung CSG-kompilering pågår (gruppering av tekst e.l.) */
  .compiling-overlay {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(15, 23, 42, 0.25);
    backdrop-filter: blur(2px);
    -webkit-backdrop-filter: blur(2px);
    z-index: 30;
  }
  .compiling-box {
    display: flex;
    align-items: center;
    gap: 12px;
    background: white;
    padding: 16px 24px;
    border-radius: var(--akse-radius-lg, 16px);
    box-shadow: var(--akse-shadow-lg, 0 4px 16px rgba(0, 0, 0, 0.25));
    font-size: 14px;
    font-weight: 500;
    color: #334155;
  }
  .spinner {
    width: 22px;
    height: 22px;
    border: 3px solid #e2e8f0;
    border-top-color: var(--primary-color, #2563eb);
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
    flex-shrink: 0;
  }
  @keyframes spin {
    to { transform: rotate(360deg); }
  }
  @media (prefers-reduced-motion: reduce) {
    .place-hint { animation: none; }
  }
</style>
