<!-- Copyright (C) 2026 Skaperiet (Joachim Haagen Skeie) — SPDX-License-Identifier: AGPL-3.0-only -->
<!-- src/lib/components/akse/plantegning/PlantegningPreview3D.svelte -->
<script lang="ts">
  import { getContext, onMount, onDestroy } from 'svelte';
  import * as THREE from 'three';
  import type { SketchStore } from '$lib/akse/plantegning/SketchStore.svelte';
  import type { SketchData } from '$lib/akse/plantegning/sketchTypes';
  import { extrudeSketch } from '$lib/akse/plantegning/sketchExtrude';
  import { createRenderer } from '$lib/akse/webgl';
  import { getAkseConfig } from '$lib/config';

  const config = getAkseConfig();

  let containerEl: HTMLDivElement;
  let renderer: THREE.WebGLRenderer | undefined;
  let scene: THREE.Scene;
  let camera: THREE.PerspectiveCamera;
  let modelGroup: THREE.Group;
  let frameId: number | null = null;
  let resizeObserver: ResizeObserver | undefined;

  const ROTATION_SPEED = 0.3; // rad/s om Y-aksen
  const DEBOUNCE_MS = 300;

  const store = getContext<SketchStore>('sketchStore');
  const material = new THREE.MeshStandardMaterial({ color: 0x4a90e2 });

  let mesh: THREE.Mesh | null = null;
  let rebuildTimer: ReturnType<typeof setTimeout> | null = null;
  let status = $state<'empty' | 'ok' | 'error' | 'no-webgl'>('empty');

  onMount(() => {
    const w = Math.max(containerEl.clientWidth, 1);
    const h = Math.max(containerEl.clientHeight, 1);

    // Uten WebGL er det ingenting å forhåndsvise — vis en setning i stedet for
    // å la konstruktøren kaste.
    const created = createRenderer({ antialias: true });
    if (!created) {
      status = 'no-webgl';
      return;
    }
    renderer = created;
    renderer.setSize(w, h);
    containerEl.appendChild(renderer.domElement);

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x2a2a2a);

    camera = new THREE.PerspectiveCamera(45, w / h, 1, 5000);
    camera.position.set(120, 100, 120);
    camera.lookAt(0, 0, 0);

    scene.add(new THREE.AmbientLight(0xffffff, 0.6));
    const dir = new THREE.DirectionalLight(0xffffff, 0.8);
    dir.position.set(100, 200, 100);
    scene.add(dir);

    modelGroup = new THREE.Group();
    scene.add(modelGroup);

    resizeObserver = new ResizeObserver(() => {
      const cw = containerEl.clientWidth;
      const ch = containerEl.clientHeight;
      if (cw === 0 || ch === 0) return;
      camera.aspect = cw / ch;
      camera.updateProjectionMatrix();
      renderer!.setSize(cw, ch);
    });
    resizeObserver.observe(containerEl);

    let last = performance.now();
    const animate = (now: number) => {
      frameId = requestAnimationFrame(animate);
      const dt = (now - last) / 1000;
      last = now;
      modelGroup.rotation.y += ROTATION_SPEED * dt;
      renderer!.render(scene, camera);
    };
    frameId = requestAnimationFrame(animate);

    // Initiell ekstrudering — sikrer at en skisse som åpnes for re-redigering
    // vises umiddelbart, uavhengig av $effect-timingen.
    rebuild(store.toSketchData());
  });

  onDestroy(() => {
    if (frameId !== null) cancelAnimationFrame(frameId);
    if (rebuildTimer !== null) clearTimeout(rebuildTimer);
    resizeObserver?.disconnect();
    mesh?.geometry.dispose();
    material.dispose();
    renderer?.dispose();
  });

  // Live, debounced re-ekstrudering. Å lese store.toSketchData() her sporer
  // figurer, dimensjoner og extrudeHeight automatisk. selectedIds leses ikke,
  // så seleksjon trigger ikke re-ekstrudering.
  $effect(() => {
    const data = store.toSketchData();
    if (rebuildTimer !== null) clearTimeout(rebuildTimer);
    rebuildTimer = setTimeout(() => rebuild(data), DEBOUNCE_MS);
  });

  function rebuild(data: SketchData) {
    if (!modelGroup) return; // scenen er ikke satt opp ennå

    let geom: THREE.BufferGeometry | null = null;
    try {
      geom = extrudeSketch(data);
    } catch (e) {
      console.warn('[Plantegning] 3D-preview kunne ikke ekstruderes:', e);
      status = 'error';
      return; // behold forrige gyldige mesh
    }

    if (!geom) {
      // Tom skisse: fjern mesh.
      if (mesh) {
        modelGroup.remove(mesh);
        mesh.geometry.dispose();
        mesh = null;
      }
      status = 'empty';
      return;
    }

    if (mesh) {
      mesh.geometry.dispose();
      mesh.geometry = geom;
    } else {
      mesh = new THREE.Mesh(geom, material);
      modelGroup.add(mesh);
    }
    fitCamera(geom);
    status = 'ok';
  }

  // Plasser kameraet slik at geometrien (sentrert om origo) fyller ruten.
  function fitCamera(geom: THREE.BufferGeometry) {
    geom.computeBoundingSphere();
    const radius = geom.boundingSphere?.radius ?? 100;
    const fov = (camera.fov * Math.PI) / 180;
    const dist = (radius / Math.sin(fov / 2)) * 1.2; // 1.2 = litt luft rundt
    const dir = new THREE.Vector3(1, 0.8, 1).normalize().multiplyScalar(dist);
    camera.position.copy(dir);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  }
</script>

<div class="preview3d">
  <div class="canvas-host" bind:this={containerEl}></div>
  {#if status === 'empty'}
    <div class="overlay">{config.texts.plantegning3DEmpty}</div>
  {:else if status === 'no-webgl'}
    <div class="overlay">{config.texts.webglUnavailableShort}</div>
  {:else if status === 'error'}
    <div class="overlay note">{config.texts.plantegning3DError}</div>
  {/if}
</div>

<style>
  .preview3d {
    position: relative;
    width: 100%;
    aspect-ratio: 1 / 1;
    /* Kan krympe hvis kolonnen er trang — før gikk den aldri under kvadratet
       og spiste all plassen egenskapspanelet trengte. */
    flex: 0 1 auto;
    min-height: 100px;
    border: 1px solid var(--border-color, #e3e8f0);
    border-radius: var(--akse-radius-md, 12px);
    overflow: hidden;
    background: #2a2a2a;
  }
  .canvas-host {
    width: 100%;
    height: 100%;
  }
  .canvas-host :global(canvas) {
    display: block;
  }
  .overlay {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 12px;
    text-align: center;
    color: #9ca3af;
    font-size: 13px;
    pointer-events: none;
  }
  .overlay.note {
    align-items: flex-end;
    color: #fca5a5;
    font-size: 12px;
  }
  @media (max-width: 1023px) {
    .preview3d {
      max-width: 360px;
      align-self: center;
    }
  }
  /* Lav skjermhøyde: en lav, bred rute i stedet for et kvadrat. Modellen
     roterer fortsatt, og egenskapspanelet får ~150 px tilbake. */
  @media (max-height: 900px) {
    .preview3d {
      aspect-ratio: auto;
      /* Gir mer tilbake jo lavere skjermen er. */
      height: clamp(110px, 20vh, 170px);
    }
  }
</style>
