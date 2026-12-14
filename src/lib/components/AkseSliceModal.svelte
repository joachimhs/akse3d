<!-- Copyright (C) 2026 Skaperiet (Joachim Haagen Skeie) — SPDX-License-Identifier: AGPL-3.0-only -->
<!-- src/lib/components/AkseSliceModal.svelte -->
<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import * as THREE from 'three';
  import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
  import { saveAs } from 'file-saver';
  import { createRenderer } from '$lib/akse/webgl';
  import { getAkseConfig } from '$lib/config';
  import { interpolate } from '$lib/texts';
  import {
    AKSE_INFILL_PATTERNS,
    clipBinaryStlBelowZ,
    estimateFilamentGrams,
    formatPrintTime,
    getLayerMetrics,
    injectColorChangePauses,
    type AksePrinterTarget,
    type AkseSliceOptions,
    type AkseSliceResult,
    type AkseSlicerPort,
    type AkseSlicerProfile,
  } from '$lib/slicer';

  let {
    slicer,
    stlBuffer,
    projectName,
    onClose,
  }: {
    slicer: AkseSlicerPort;
    stlBuffer: ArrayBuffer;
    projectName: string;
    onClose: () => void;
  } = $props();

  const config = getAkseConfig();
  const t = $derived(config.texts);

  let profiles = $state<AkseSlicerProfile[]>([]);
  let selectedProfileId = $state('');
  let baseCutMm = $state(0);
  let adaptiveLayerHeight = $state(true);
  let layerHeightMm = $state(0.2);
  let infillPercent = $state(15);
  let infillPattern = $state('adaptivecubic');
  let primeMode = $state<'line' | 'skirt'>('line');
  let slowFirstLayer = $state(true);
  let supports = $state(false);
  let supportStyle = $state<'grid' | 'tree'>('grid');
  let brim = $state(false);
  let strongWalls = $state(false);
  let zHop = $state(false);
  let ironing = $state(false);
  let vaseMode = $state(false);
  let colorChangeLayers = $state<number[]>([]);

  let previewMode = $state<'3d' | 'first-layer'>('3d');
  let slicing = $state(false);
  let sliceDirty = $state(false);
  let progress = $state<{ done: number; total: number } | null>(null);
  let errorMsg = $state<string | null>(null);
  let webglError = $state(false);
  let result = $state<AkseSliceResult | null>(null);
  let visibleLayer = $state(1);
  let singleLayerOnly = $state(false);
  let showTravel = $state(false);

  let printers = $state<AksePrinterTarget[]>([]);
  let printersState = $state<'idle' | 'loading' | 'ready' | 'error'>('idle');
  let printersError = $state<string | null>(null);
  let selectedPrinterId = $state('');
  let sendingPrint = $state(false);
  let printFeedback = $state<{ ok: boolean; text: string } | null>(null);

  let previewEl = $state<HTMLDivElement | null>(null);
  let renderer: THREE.WebGLRenderer | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;
  let controls: OrbitControls | null = null;
  let lastBox: THREE.Box3 | null = null;
  let layerMeshes: Array<THREE.LineSegments | null> = [];
  let layerTravelMeshes: Array<THREE.LineSegments | null> = [];
  let rafId: number | null = null;
  let resizeObs: ResizeObserver | null = null;

  const activePattern = $derived(
    AKSE_INFILL_PATTERNS.find((p) => p.id === infillPattern) ?? AKSE_INFILL_PATTERNS[0],
  );

  const availablePrinters = $derived(printers.filter((p) => p.status === 'ready'));
  const printingPrintersCount = $derived(printers.filter((p) => p.status === 'printing').length);
  const offlinePrintersCount = $derived(printers.filter((p) => p.status === 'offline').length);
  const selectedPrinter = $derived(
    printers.find((p) => p.id === selectedPrinterId) ?? null,
  );
  const showDirectPrint = $derived(
    Boolean(slicer.sendToPrinter && slicer.getPrinters && slicer.canDirectPrint?.() !== false),
  );

  const filamentGrams = $derived(
    result
      ? (result.filamentGrams ?? estimateFilamentGrams(result.filamentMm))
      : 0,
  );

  const activeLayerMetrics = $derived(
    result?.layers ? getLayerMetrics(result.layers, visibleLayer - 1) : null,
  );

  function markDirty() {
    if (result) sliceDirty = true;
  }

  function handleInfillNumberInput(e: Event) {
    const raw = Number((e.currentTarget as HTMLInputElement).value);
    if (!Number.isFinite(raw)) return;
    infillPercent = Math.max(0, Math.min(100, Math.round(raw)));
    markDirty();
  }

  function getActiveStlBuffer(): ArrayBuffer {
    return baseCutMm > 0.01 ? clipBinaryStlBelowZ(stlBuffer, baseCutMm) : stlBuffer.slice(0);
  }

  async function startFromSelectedLayer() {
    if (!result || visibleLayer <= 1 || slicing) return;
    const prevLayer = result.layers?.[visibleLayer - 2];
    const cutDelta = prevLayer ? prevLayer.z : (visibleLayer - 1) * layerHeightMm;
    if (!Number.isFinite(cutDelta) || cutDelta <= 0) return;
    baseCutMm = Math.round((baseCutMm + cutDelta) * 100) / 100;
    colorChangeLayers = [];
    await runSlice();
  }

  async function resetBaseCut() {
    if (baseCutMm <= 0 || slicing) return;
    baseCutMm = 0;
    colorChangeLayers = [];
    await runSlice();
  }

  function toggleColorChangeAtLayer(layerNum: number) {
    if (layerNum <= 1) return;
    if (colorChangeLayers.includes(layerNum)) {
      colorChangeLayers = colorChangeLayers.filter((n) => n !== layerNum);
    } else {
      colorChangeLayers = [...colorChangeLayers, layerNum].sort((a, b) => a - b);
    }
  }

  function getFinalGcode(): string {
    if (!result) return '';
    return injectColorChangePauses(result.gcode, colorChangeLayers);
  }

  async function runSlice() {
    if (slicing) return;
    slicing = true;
    errorMsg = null;
    printFeedback = null;
    progress = null;

    try {
      const opts: AkseSliceOptions = {
        profileId: selectedProfileId || profiles[0]?.id || 'default',
        layerHeightMm,
        adaptiveLayerHeight,
        infillPercent,
        infillPattern,
        primeMode,
        slowFirstLayer,
        supports: vaseMode ? false : supports,
        supportStyle,
        brim,
        strongWalls,
        zHop,
        ironing: vaseMode ? false : ironing,
        vaseMode,
        colorChangeLayers: [...colorChangeLayers],
      };
      // Send en kopi (ev. bunnkuttet) så en worker som overfører bufferet ikke tømmer stlBuffer ved re-slice.
      const copy = getActiveStlBuffer();
      const res = await slicer.slice(copy, opts, {
        onProgress(done, total) {
          progress = { done, total };
        },
      });
      result = res;
      const totalLayers = res.layers?.length ?? res.layerCount;
      colorChangeLayers = colorChangeLayers.filter((n) => n >= 2 && n <= totalLayers);
      sliceDirty = false;
      if (previewMode === 'first-layer') {
        visibleLayer = 1;
        singleLayerOnly = true;
        rebuildLayerPreview(res, false);
        frameTopDown(lastBox);
      } else {
        visibleLayer = Math.max(1, res.layers?.length ?? res.layerCount);
        singleLayerOnly = false;
        rebuildLayerPreview(res, true);
      }
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : t.sliceErrorGeneric;
    } finally {
      slicing = false;
      progress = null;
    }
  }

  function handleDownloadGcode() {
    if (!result) return;
    const base = (projectName || 'akse-modell').replace(/[^\w\-æøåÆØÅ]+/g, '_');
    saveAs(new Blob([getFinalGcode()], { type: 'text/plain;charset=utf-8' }), `${base}.gcode`);
  }

  async function handleSendToPrinter() {
    if (!result || !slicer.sendToPrinter || !selectedPrinterId || sendingPrint) return;
    sendingPrint = true;
    printFeedback = null;
    try {
      const base = (projectName || 'akse-modell').replace(/[^\w\-æøåÆØÅ]+/g, '_');
      const printer = printers.find((p) => p.id === selectedPrinterId);
      const res = await slicer.sendToPrinter({
        printerId: selectedPrinterId,
        filename: `${base}.gcode`,
        gcode: getFinalGcode(),
        stl: getActiveStlBuffer(),
        profileId: selectedProfileId,
      });
      printFeedback = res.ok
        ? { ok: true, text: res.message || interpolate(t.slicePrintStarted, { printer: printer?.name ?? selectedPrinterId }) }
        : { ok: false, text: res.message || t.slicePrintFailed };
    } catch (err) {
      printFeedback = { ok: false, text: err instanceof Error ? err.message : t.slicePrintFailed };
    } finally {
      sendingPrint = false;
    }
  }

  // ── Høykontrast Three.js lag-for-lag forhåndsvisning (støtter også WebGL 1) ─
  // Maksimalt distinkte høykontrastfarger (0 = travel, 1 = vegger, 2 = infill, 3 = topp/bunn, 4 = skirt/brim, 5 = støtte):
  const ROLE_COLORS: Record<number, [number, number, number]> = {
    1: [1.0, 0.23, 0.42],  // vegger (korallrød #ff3b6b)
    2: [0.13, 0.90, 0.41], // infill (klar grønn #22e568)
    3: [1.0, 0.84, 0.04],  // topp/bunn (knallgul #ffd60a)
    4: [0.0, 0.83, 1.0],   // skirt / brim (elektrisk cyan #00d4ff)
    5: [0.70, 0.40, 1.0],  // støtte (klar lilla #b366ff)
  };
  const DEFAULT_COLOR: [number, number, number] = [0.38, 0.65, 0.98];
  const TRAVEL_COLOR: [number, number, number] = [0.58, 0.64, 0.72];

  function frameIsometric(box: THREE.Box3 | null) {
    if (!camera || !controls || !box || box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const dist = Math.max(size.x, size.y, size.z, 30) * 1.8;
    controls.target.copy(center);
    camera.position.set(center.x + dist * 0.7, center.y + dist * 0.65, center.z + dist * 0.7);
    controls.update();
  }

  function frameTopDown(box: THREE.Box3 | null) {
    if (!camera || !controls) return;
    const center = box && !box.isEmpty() ? box.getCenter(new THREE.Vector3()) : new THREE.Vector3(0, 0, 0);
    const size = box && !box.isEmpty() ? box.getSize(new THREE.Vector3()) : new THREE.Vector3(80, 10, 80);
    const dist = Math.max(size.x, size.z, 45) * 1.65;
    controls.target.set(center.x, 0.2, center.z);
    camera.position.set(center.x, dist, center.z + 0.01);
    controls.update();
  }

  function selectPreviewMode(mode: '3d' | 'first-layer') {
    previewMode = mode;
    if (mode === 'first-layer') {
      visibleLayer = 1;
      singleLayerOnly = true;
      frameTopDown(lastBox);
    } else {
      singleLayerOnly = false;
      if (result) visibleLayer = Math.max(1, result.layers?.length ?? result.layerCount);
      frameIsometric(lastBox);
    }
  }

  function initPreview() {
    if (!previewEl) return;
    const created = createRenderer({ antialias: true });
    if (!created) {
      webglError = true;
      return;
    }

    const w = Math.max(previewEl.clientWidth, 280);
    const h = Math.max(previewEl.clientHeight, 240);

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f172a);

    camera = new THREE.PerspectiveCamera(40, w / h, 0.5, 2000);
    camera.position.set(110, 95, 110);

    renderer = created;
    renderer.domElement.style.position = 'absolute';
    renderer.domElement.style.inset = '0';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.setSize(w, h, false);
    previewEl.appendChild(renderer.domElement);

    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;

    const plateGeo = new THREE.PlaneGeometry(220, 220);
    const plateMat = new THREE.MeshBasicMaterial({ color: 0x1e293b, side: THREE.DoubleSide });
    const plate = new THREE.Mesh(plateGeo, plateMat);
    plate.rotation.x = -Math.PI / 2;
    plate.position.y = -0.15;
    scene.add(plate);

    const grid = new THREE.GridHelper(220, 22, 0x475569, 0x283548);
    scene.add(grid);

    let lastW = w;
    let lastH = h;
    resizeObs = new ResizeObserver(() => {
      if (!previewEl || !renderer || !camera) return;
      const nw = Math.max(previewEl.clientWidth, 200);
      const nh = Math.max(previewEl.clientHeight, 200);
      if (nw === lastW && nh === lastH) return;
      lastW = nw;
      lastH = nh;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh, false);
    });
    resizeObs.observe(previewEl);

    const loop = () => {
      rafId = requestAnimationFrame(loop);
      controls?.update();
      if (renderer && scene && camera) renderer.render(scene, camera);
    };
    loop();
  }

  function clearLayerPreview() {
    if (!scene) return;
    for (const m of layerMeshes) {
      if (!m) continue;
      scene.remove(m);
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    for (const m of layerTravelMeshes) {
      if (!m) continue;
      scene.remove(m);
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    layerMeshes = [];
    layerTravelMeshes = [];
  }

  function rebuildLayerPreview(res: AkseSliceResult, shouldFrame = true) {
    clearLayerPreview();
    if (!scene || !camera || !controls || !res.layers || res.layers.length === 0) return;

    const box = new THREE.Box3();
    for (const layer of res.layers) {
      const paths = layer.paths;
      if (!paths || paths.length < 8) {
        layerMeshes.push(null);
        layerTravelMeshes.push(null);
        continue;
      }
      const segCount = Math.floor(paths.length / 8);
      const printPos: number[] = [];
      const printCol: number[] = [];
      const travelPos: number[] = [];
      const travelCol: number[] = [];

      for (let s = 0; s < segCount; s++) {
        const base = s * 8;
        const x0 = paths[base];
        const y0 = paths[base + 1];
        const z0 = paths[base + 2];
        const role = Math.floor(paths[base + 3]) & 15;
        const x1 = paths[base + 4];
        const y1 = paths[base + 5];
        const z1 = paths[base + 6];

        if (role === 0) {
          travelPos.push(x0, z0, -y0, x1, z1, -y1);
          travelCol.push(
            TRAVEL_COLOR[0], TRAVEL_COLOR[1], TRAVEL_COLOR[2],
            TRAVEL_COLOR[0], TRAVEL_COLOR[1], TRAVEL_COLOR[2],
          );
        } else {
          const [r, g, b] = ROLE_COLORS[role] ?? DEFAULT_COLOR;
          printPos.push(x0, z0, -y0, x1, z1, -y1);
          printCol.push(r, g, b, r, g, b);
          box.expandByPoint(new THREE.Vector3(x0, z0, -y0));
          box.expandByPoint(new THREE.Vector3(x1, z1, -y1));
        }
      }

      if (printPos.length >= 6) {
        const geom = new THREE.BufferGeometry();
        geom.setAttribute('position', new THREE.Float32BufferAttribute(printPos, 3));
        geom.setAttribute('color', new THREE.Float32BufferAttribute(printCol, 3));
        const mat = new THREE.LineBasicMaterial({
          vertexColors: true,
          transparent: true,
          opacity: 1,
        });
        const lines = new THREE.LineSegments(geom, mat);
        scene.add(lines);
        layerMeshes.push(lines);
      } else {
        layerMeshes.push(null);
      }

      if (travelPos.length >= 6) {
        const geom = new THREE.BufferGeometry();
        geom.setAttribute('position', new THREE.Float32BufferAttribute(travelPos, 3));
        geom.setAttribute('color', new THREE.Float32BufferAttribute(travelCol, 3));
        const mat = new THREE.LineBasicMaterial({
          vertexColors: true,
          transparent: true,
          opacity: 0.5,
        });
        const tLines = new THREE.LineSegments(geom, mat);
        tLines.visible = false;
        scene.add(tLines);
        layerTravelMeshes.push(tLines);
      } else {
        layerTravelMeshes.push(null);
      }
    }

    lastBox = box.isEmpty() ? null : box.clone();
    if (shouldFrame && !box.isEmpty()) {
      frameIsometric(box);
    }
  }

  $effect(() => {
    const cap = visibleLayer;
    const onlyOne = singleLayerOnly;
    const travelOn = showTravel;
    const highlightDark = !onlyOne && cap > 1;
    for (let i = 0; i < layerMeshes.length; i++) {
      const isTop = i === cap - 1;
      const visible = onlyOne ? isTop : i < cap;
      const mesh = layerMeshes[i];
      if (mesh) {
        mesh.visible = visible;
        const mat = mesh.material as THREE.LineBasicMaterial;
        if (isTop && highlightDark) {
          mat.color.setHex(0x111827);
          mat.opacity = 1.0;
        } else {
          mat.color.setHex(0xffffff);
          mat.opacity = onlyOne ? 1.0 : 0.85;
        }
      }
      const tMesh = layerTravelMeshes[i];
      if (tMesh) {
        tMesh.visible = visible && travelOn;
        (tMesh.material as THREE.LineBasicMaterial).opacity = isTop || onlyOne ? 0.65 : 0.18;
      }
    }
  });

  function handleKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') onClose();
  }

  /** Flytter modalen direkte til document.body så den slipper unna stacking-context (z-index: 7) i TopBar. */
  function portal(node: HTMLElement) {
    document.body.appendChild(node);
    return {
      destroy() {
        node.remove();
      },
    };
  }

  async function loadPrinters() {
    if (!slicer.getPrinters || slicer.canDirectPrint?.() === false) return;
    if (printersState === 'loading') return;
    printersState = 'loading';
    printersError = null;
    try {
      const list = await slicer.getPrinters();
      printers = list;
      printersState = 'ready';
      const stillReady = list.find((p) => p.id === selectedPrinterId && p.status === 'ready');
      if (stillReady) {
        selectedPrinterId = stillReady.id;
      } else {
        const firstReady = list.find((p) => p.status === 'ready');
        selectedPrinterId = firstReady ? firstReady.id : '';
      }
    } catch (err) {
      printers = [];
      selectedPrinterId = '';
      printersState = 'error';
      printersError = err instanceof Error ? err.message : t.slicePrintersUnreachable;
    }
  }

  onMount(async () => {
    window.addEventListener('keydown', handleKeyDown);
    initPreview();

    try {
      const list = await slicer.getProfiles();
      profiles = list;
      if (list.length > 0) {
        selectedProfileId = list[0].id;
      }
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : t.sliceErrorGeneric;
    }

    if (slicer.getPrinters && slicer.canDirectPrint?.() !== false) {
      void loadPrinters();
    }

    await runSlice();
  });

  onDestroy(() => {
    window.removeEventListener('keydown', handleKeyDown);
    if (slicing) slicer.cancel?.();
    if (rafId !== null) cancelAnimationFrame(rafId);
    resizeObs?.disconnect();
    clearLayerPreview();
    controls?.dispose();
    renderer?.dispose();
  });
</script>

<div class="modal-backdrop" use:portal onclick={onClose} role="presentation">
  <div
    class="modal"
    onclick={(e) => e.stopPropagation()}
    onkeydown={(e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      } else {
        e.stopPropagation();
      }
    }}
    role="dialog"
    aria-modal="true"
    aria-label={t.sliceModalTitle}
    tabindex="-1"
  >
    <div class="modal-header">
      <h2><i class="fa-solid fa-layer-group" aria-hidden="true"></i> {t.sliceModalTitle}</h2>
      <button type="button" class="close" onclick={onClose} aria-label={t.commonClose} title={t.commonClose}>
        <span aria-hidden="true">✕</span> {t.commonClose}
      </button>
    </div>

    <div class="modal-body">
      <div class="preview-col">
        {#if result && result.layers && result.layers.length > 0 && !webglError}
          <div class="preview-topbar">
            <div class="view-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={previewMode === '3d'}
                class:active={previewMode === '3d'}
                onclick={() => selectPreviewMode('3d')}
              >
                {t.sliceAllLayersView}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={previewMode === 'first-layer'}
                class:active={previewMode === 'first-layer'}
                onclick={() => selectPreviewMode('first-layer')}
              >
                {t.sliceFirstLayerView}
              </button>
            </div>
          </div>
        {/if}

        <div class="preview-canvas" bind:this={previewEl}>
          {#if previewMode === 'first-layer' && result && !slicing && !webglError}
            <div class="first-layer-banner">{t.sliceFirstLayerBanner}</div>
          {/if}
          {#if slicing}
            <div class="preview-overlay">
              <div class="spinner" aria-hidden="true"></div>
              <span>
                {t.sliceSlicing}
                {#if progress && progress.total > 0}
                  ({Math.round((progress.done / progress.total) * 100)}%)
                {/if}
              </span>
            </div>
          {:else if webglError}
            <div class="preview-empty">{t.sliceWebglUnavailable}</div>
          {:else if result && (!result.layers || result.layers.length === 0)}
            <div class="preview-empty">{t.sliceNoPreview}</div>
          {/if}
        </div>

        {#if result && result.layers && result.layers.length > 0 && !webglError}
          <div class="layer-bar">
            <div class="layer-controls">
              <button
                type="button"
                class="step-btn"
                disabled={visibleLayer <= 1}
                onclick={() => {
                  visibleLayer = Math.max(1, visibleLayer - 1);
                  if (previewMode === 'first-layer' && visibleLayer > 1) previewMode = '3d';
                }}
                aria-label="-"
              >
                −
              </button>
              <input
                id="akse-layer-range"
                type="range"
                min="1"
                max={result.layers.length}
                bind:value={visibleLayer}
                oninput={() => {
                  if (previewMode === 'first-layer' && visibleLayer > 1) previewMode = '3d';
                }}
                aria-label={interpolate(t.sliceLayerLabel, {
                  current: String(visibleLayer),
                  total: String(result.layers.length),
                })}
              />
              <button
                type="button"
                class="step-btn"
                disabled={visibleLayer >= result.layers.length}
                onclick={() => {
                  visibleLayer = Math.min(result?.layers?.length ?? 1, visibleLayer + 1);
                  if (previewMode === 'first-layer' && visibleLayer > 1) previewMode = '3d';
                }}
                aria-label="+"
              >
                +
              </button>
            </div>
            <div class="layer-actions-row">
              <button
                type="button"
                class="btn-cut-layer"
                disabled={visibleLayer <= 1 || slicing}
                onclick={startFromSelectedLayer}
              >
                ✂ {t.sliceCutFromLayer}
              </button>
              <button
                type="button"
                class="btn-color-layer"
                class:active={colorChangeLayers.includes(visibleLayer)}
                disabled={visibleLayer <= 1 || slicing}
                onclick={() => toggleColorChangeAtLayer(visibleLayer)}
                title={t.sliceColorChangeHint}
              >
                🎨 {t.sliceColorChangeAdd}
              </button>
              {#if baseCutMm > 0}
                <span class="cut-badge">-{baseCutMm.toFixed(1)} mm</span>
                <button
                  type="button"
                  class="btn-reset-cut"
                  disabled={slicing}
                  onclick={resetBaseCut}
                >
                  {t.sliceResetCut}
                </button>
              {/if}
              {#each colorChangeLayers as ccLayer (ccLayer)}
                <button
                  type="button"
                  class="color-badge"
                  onclick={() => toggleColorChangeAtLayer(ccLayer)}
                  title={t.sliceColorChangeHint}
                >
                  🎨 {interpolate(t.sliceColorChangeBadge, { layer: String(ccLayer) })} ✕
                </button>
              {/each}
            </div>
            {#if colorChangeLayers.length > 0}
              <p class="color-change-hint">{t.sliceColorChangeHint}</p>
            {/if}
            <div class="layer-meta">
              <span class="layer-info-text">
                {interpolate(t.sliceLayerLabel, {
                  current: String(visibleLayer),
                  total: String(result.layers.length),
                })}
                {#if result.layers[visibleLayer - 1]}
                  · Z {result.layers[visibleLayer - 1].z.toFixed(2)} mm
                {/if}
                {#if activeLayerMetrics}
                  {#if activeLayerMetrics.layerHeightMm > 0}
                    · {interpolate(t.sliceLayerHeightShort, { height: activeLayerMetrics.layerHeightMm.toFixed(2) })}
                  {/if}
                  · {#if activeLayerMetrics.fillKind === 'solid'}
                    {t.sliceLayerInfillSolid}
                  {:else if activeLayerMetrics.fillKind === 'none'}
                    {t.sliceLayerInfillNone}
                  {:else}
                    {interpolate(t.sliceLayerInfillShort, { percent: String(activeLayerMetrics.infillPercent) })}
                  {/if}
                {/if}
              </span>
              <div class="layer-toggles">
                <label class="single-toggle">
                  <input type="checkbox" bind:checked={singleLayerOnly} />
                  {t.sliceSingleLayerOnly}
                </label>
                <label class="single-toggle">
                  <input type="checkbox" bind:checked={showTravel} />
                  {t.sliceShowTravel}
                </label>
              </div>
            </div>
            <div class="legend">
              <span><i class="dot wall-out"></i> {t.sliceLegendOuterWall}</span>
              <span><i class="dot infill"></i> {t.sliceLegendInfill}</span>
              <span><i class="dot top"></i> {t.sliceLegendTopBottom}</span>
              <span><i class="dot wall-in"></i> {t.sliceLegendInnerWall}</span>
              <span><i class="dot support"></i> {t.sliceLegendSupport}</span>
              {#if showTravel}
                <span><i class="dot travel"></i> {t.sliceLegendTravel}</span>
              {/if}
            </div>
          </div>
        {/if}
      </div>

      <div class="controls-col">
        <div class="field">
          <span class="field-label">{t.sliceQualityLabel}</span>
          <div class="pill-group two-col">
            <button
              type="button"
              class:active={adaptiveLayerHeight}
              onclick={() => {
                adaptiveLayerHeight = true;
                markDirty();
              }}
            >
              {t.sliceQualityAdaptive}
            </button>
            <button
              type="button"
              class:active={!adaptiveLayerHeight}
              onclick={() => {
                adaptiveLayerHeight = false;
                markDirty();
              }}
            >
              {t.sliceQualityManual}
            </button>
          </div>
          {#if adaptiveLayerHeight}
            <p class="hint">{t.sliceQualityAdaptiveHint}</p>
          {:else}
            <select
              id="akse-slice-layer-height"
              value={String(layerHeightMm)}
              onchange={(e) => {
                layerHeightMm = Number((e.currentTarget as HTMLSelectElement).value) || 0.2;
                markDirty();
              }}
              aria-label={t.sliceQualityLabel}
            >
              <option value="0.12">{t.sliceQualityFine}</option>
              <option value="0.2">{t.sliceQualityNormal}</option>
              <option value="0.28">{t.sliceQualityFast}</option>
            </select>
          {/if}
        </div>

        <div class="field" class:field-disabled={vaseMode}>
          <div class="label-row">
            <label for="akse-slice-infill">{t.sliceInfillLabel}</label>
            <div class="number-input-wrap">
              <input
                id="akse-slice-infill-num"
                type="number"
                min="0"
                max="100"
                step="1"
                disabled={vaseMode}
                value={vaseMode ? 0 : infillPercent}
                oninput={handleInfillNumberInput}
                onblur={handleInfillNumberInput}
                aria-label={t.sliceInfillLabel}
              />
              <span>%</span>
            </div>
          </div>
          <input
            id="akse-slice-infill"
            type="range"
            min="0"
            max="100"
            step="5"
            disabled={vaseMode}
            bind:value={infillPercent}
            oninput={markDirty}
          />
        </div>

        <div class="field" class:field-disabled={vaseMode}>
          <label for="akse-slice-infill-pattern">{t.sliceInfillPatternLabel}</label>
          <select
            id="akse-slice-infill-pattern"
            disabled={vaseMode}
            bind:value={infillPattern}
            onchange={markDirty}
          >
            {#each AKSE_INFILL_PATTERNS as pat (pat.id)}
              <option value={pat.id}>
                {config.locale === 'en' ? pat.labelEn : pat.labelNo}
              </option>
            {/each}
          </select>
          {#if activePattern}
            <p class="hint">{config.locale === 'en' ? activePattern.hintEn : activePattern.hintNo}</p>
          {/if}
        </div>

        <div class="field">
          <span class="field-label">{t.slicePrimeModeLabel}</span>
          <div class="pill-group two-col">
            <button
              type="button"
              class:active={primeMode === 'line'}
              onclick={() => {
                primeMode = 'line';
                markDirty();
              }}
            >
              {t.slicePrimeLine}
            </button>
            <button
              type="button"
              class:active={primeMode === 'skirt'}
              onclick={() => {
                primeMode = 'skirt';
                markDirty();
              }}
            >
              {t.slicePrimeSkirt}
            </button>
          </div>
        </div>

        <div class="toggles-box">
          <label class="toggle-row full-span" title={t.sliceSlowFirstLayerHint}>
            <input type="checkbox" bind:checked={slowFirstLayer} onchange={markDirty} />
            <span><strong>{t.sliceSlowFirstLayerLabel}</strong></span>
          </label>
          <label class="toggle-row" title={t.sliceSupportsHint}>
            <input type="checkbox" bind:checked={supports} onchange={markDirty} />
            <span><strong>{t.sliceSupportsLabel}</strong></span>
          </label>
          <label class="toggle-row" title={t.sliceBrimHint}>
            <input type="checkbox" bind:checked={brim} onchange={markDirty} />
            <span><strong>{t.sliceBrimLabel}</strong></span>
          </label>
          <label class="toggle-row" title={t.sliceStrongWallsHint}>
            <input type="checkbox" bind:checked={strongWalls} onchange={markDirty} />
            <span><strong>{t.sliceStrongWallsLabel}</strong></span>
          </label>
          <label class="toggle-row" title={t.sliceZHopHint}>
            <input type="checkbox" bind:checked={zHop} onchange={markDirty} />
            <span><strong>{t.sliceZHopLabel}</strong></span>
          </label>
          <label class="toggle-row" title={t.sliceIroningHint}>
            <input type="checkbox" disabled={vaseMode} bind:checked={ironing} onchange={markDirty} />
            <span><strong>{t.sliceIroningLabel}</strong></span>
          </label>
          <label class="toggle-row" title={t.sliceVaseModeHint}>
            <input
              type="checkbox"
              bind:checked={vaseMode}
              onchange={() => {
                if (vaseMode) {
                  supports = false;
                  ironing = false;
                }
                markDirty();
              }}
            />
            <span><strong>{t.sliceVaseModeLabel}</strong></span>
          </label>
        </div>

        {#if supports && !vaseMode}
          <div class="field">
            <span class="field-label">{t.sliceSupportStyleLabel}</span>
            <div class="pill-group two-col">
              <button
                type="button"
                class:active={supportStyle === 'grid'}
                onclick={() => {
                  supportStyle = 'grid';
                  markDirty();
                }}
              >
                {t.sliceSupportStyleNormal}
              </button>
              <button
                type="button"
                class:active={supportStyle === 'tree'}
                onclick={() => {
                  supportStyle = 'tree';
                  markDirty();
                }}
              >
                {t.sliceSupportStyleTree}
              </button>
            </div>
          </div>
        {/if}

        {#if errorMsg}
          <div class="alert error" role="alert">{errorMsg}</div>
        {/if}

        {#if result}
          <div class="stats-card">
            <div class="stat">
              <span class="k">{t.sliceEstimatedTime}</span>
              <span class="v">{formatPrintTime(result.estimatedTimeSec, config.locale)}</span>
            </div>
            <div class="stat">
              <span class="k">{t.sliceFilament}</span>
              <span class="v">{filamentGrams} g ({(result.filamentMm / 1000).toFixed(1)} m)</span>
            </div>
            <div class="stat">
              <span class="k">{t.sliceLayersCount}</span>
              <span class="v">{result.layerCount}</span>
            </div>
          </div>

          {#if result.warnings && result.warnings.length > 0}
            <div class="alert warn" role="status">{result.warnings.join(', ')}</div>
          {/if}
        {/if}

        <button
          type="button"
          class="btn-slice"
          class:dirty={sliceDirty}
          onclick={runSlice}
          disabled={slicing}
        >
          <i class="fa-solid fa-rotate" aria-hidden="true"></i>
          {slicing ? t.sliceSlicing : sliceDirty ? t.sliceDirtyButton : t.sliceRunButton}
        </button>

        {#if result}
          {#if showDirectPrint}
            <div class="printer-box">
              <div class="printer-box-header">
                <span class="printer-status-line">
                  <i
                    class="status-dot"
                    class:status-dot--ok={printersState === 'ready' && availablePrinters.length > 0}
                    class:status-dot--warn={printersState === 'ready' && availablePrinters.length === 0}
                    class:status-dot--err={printersState === 'error'}
                    class:status-dot--busy={printersState === 'loading'}
                    aria-hidden="true"
                  ></i>
                  {#if printersState === 'loading'}
                    {t.slicePrintersLoading}
                  {:else if printersState === 'error'}
                    {t.slicePrintersUnreachable}
                  {:else if printers.length > 0}
                    {interpolate(t.slicePrintersSummary, {
                      ready: String(availablePrinters.length),
                      printing: String(printingPrintersCount),
                      offline: String(offlinePrintersCount),
                    })}
                  {:else}
                    {t.sliceNoPrintersReady}
                  {/if}
                </span>
                <button
                  type="button"
                  class="btn-refresh-printers"
                  onclick={loadPrinters}
                  disabled={printersState === 'loading'}
                  title={t.slicePrintersRefresh}
                >
                  <i
                    class="fa-solid fa-rotate"
                    class:fa-spin={printersState === 'loading'}
                    aria-hidden="true"
                  ></i>
                  {t.slicePrintersRefresh}
                </button>
              </div>

              {#if printersState === 'error' && printersError && printersError !== t.slicePrintersUnreachable}
                <p class="hint">{printersError}</p>
              {/if}

              {#if printersState === 'ready' && printers.length > 0}
                <div class="field">
                  <label for="akse-printer-select">{t.sliceSelectPrinterLabel}</label>
                  {#if availablePrinters.length > 0}
                    <select
                      id="akse-printer-select"
                      bind:value={selectedPrinterId}
                      onchange={() => (printFeedback = null)}
                    >
                      {#if !selectedPrinter || selectedPrinter.status !== 'ready'}
                        <option value="">{t.sliceSelectPrinterPlaceholder}</option>
                      {/if}
                      {#each availablePrinters as p (p.id)}
                        <option value={p.id}>{p.name}</option>
                      {/each}
                    </select>
                  {:else}
                    <p class="hint">{t.sliceNoPrintersReady}</p>
                  {/if}
                </div>

                {#if availablePrinters.length > 0}
                  <p class="color-note">{t.sliceColorNote}</p>

                  <button
                    type="button"
                    class="btn-print"
                    disabled={!result || !selectedPrinterId || sendingPrint}
                    onclick={handleSendToPrinter}
                  >
                    <i class="fa-solid fa-play" aria-hidden="true"></i>
                    {#if sendingPrint}
                      {t.sliceSending}
                    {:else if selectedPrinter && selectedPrinter.status === 'ready'}
                      {t.sliceSendToPrinter} ({selectedPrinter.name})
                    {:else}
                      {t.sliceSelectPrinterPlaceholder}
                    {/if}
                  </button>
                {/if}

                {#if printFeedback}
                  <div class="alert" class:ok={printFeedback.ok} class:error={!printFeedback.ok}>
                    {printFeedback.text}
                  </div>
                {/if}
              {/if}
            </div>
          {/if}

          <button type="button" class="btn-secondary" onclick={handleDownloadGcode}>
            <i class="fa-solid fa-download" aria-hidden="true"></i>
            {t.sliceDownloadGcode}
          </button>
        {/if}
      </div>
    </div>
  </div>
</div>

<style>
  .modal-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(15, 23, 42, 0.45);
    display: flex;
    align-items: stretch;
    justify-content: stretch;
    z-index: 9999;
    padding: 0;
  }
  .modal {
    width: 100%;
    height: 100%;
    max-height: 100dvh;
    background: var(--card-bg, #ffffff);
    color: var(--text-primary, #0f172a);
    border-radius: 0;
    box-shadow: none;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .modal-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10px 16px;
    border-bottom: 1px solid var(--border-color, #e2e8f0);
    flex-shrink: 0;
  }
  .modal-header h2 {
    margin: 0;
    font-size: 16px;
    font-weight: 700;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .close {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: #f1f5f9;
    border: 1px solid #cbd5e1;
    color: #0f172a;
    font-size: 13px;
    font-weight: 700;
    font-family: inherit;
    cursor: pointer;
    padding: 6px 12px;
    border-radius: 8px;
  }
  .close:hover {
    background: #e2e8f0;
    color: #0f172a;
  }
  .modal-body {
    display: grid;
    grid-template-columns: 1fr 330px;
    gap: 0;
    min-height: 0;
    flex: 1;
    overflow: hidden;
  }
  @media (max-width: 760px) {
    .modal-body {
      grid-template-columns: 1fr;
      overflow-y: auto;
    }
  }
  .preview-col {
    display: flex;
    flex-direction: column;
    background: #0f172a;
    border-right: 1px solid var(--border-color, #e2e8f0);
    min-height: 0;
    overflow: hidden;
  }
  .preview-canvas {
    position: relative;
    flex: 1;
    min-height: 260px;
    overflow: hidden;
  }
  @media (max-width: 760px) {
    .preview-canvas {
      flex: none;
      height: 300px;
    }
  }
  .preview-overlay,
  .preview-empty {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    padding: 16px;
    text-align: center;
    font-size: 13px;
    color: #e2e8f0;
    background: rgba(15, 23, 42, 0.82);
  }
  .layer-bar {
    display: flex;
    flex-direction: column;
    gap: 7px;
    padding: 10px 14px;
    border-top: 1px solid var(--border-color, #e2e8f0);
    background: var(--card-bg, #ffffff);
    font-size: 12.5px;
  }
  .layer-controls {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .layer-controls input[type='range'] {
    flex: 1;
  }
  .step-btn {
    width: 28px;
    height: 28px;
    border: 1px solid var(--border-color, #cbd5e1);
    background: var(--akse-tint, #f8fafc);
    color: var(--text-primary, #0f172a);
    border-radius: 7px;
    font-size: 15px;
    font-weight: 700;
    cursor: pointer;
  }
  .step-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
  .layer-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-weight: 600;
  }
  .layer-toggles {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }
  .single-toggle {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    cursor: pointer;
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    font-size: 11.5px;
    color: var(--text-secondary, #475569);
  }
  .legend span {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .dot {
    display: inline-block;
    width: 9px;
    height: 9px;
    border-radius: 50%;
  }
  .preview-topbar {
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 7px 10px;
    background: #1e293b;
    border-bottom: 1px solid #334155;
  }
  .view-tabs {
    display: inline-flex;
    background: #0f172a;
    padding: 3px;
    border-radius: 9px;
    gap: 3px;
  }
  .view-tabs button {
    border: none;
    background: transparent;
    padding: 5px 11px;
    border-radius: 7px;
    font-size: 12px;
    font-weight: 600;
    font-family: inherit;
    color: #94a3b8;
    cursor: pointer;
  }
  .view-tabs button.active {
    background: #334155;
    color: #f8fafc;
  }
  .first-layer-banner {
    position: absolute;
    top: 8px;
    left: 8px;
    right: 8px;
    z-index: 2;
    padding: 6px 10px;
    border-radius: 8px;
    background: rgba(15, 23, 42, 0.86);
    border: 1px solid rgba(56, 189, 248, 0.45);
    color: #e2e8f0;
    font-size: 11.5px;
    line-height: 1.35;
    pointer-events: none;
  }
  .layer-actions-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .btn-cut-layer {
    padding: 4px 10px;
    border: 1px solid #0284c7;
    background: #f0f9ff;
    color: #0369a1;
    border-radius: 7px;
    font-size: 12px;
    font-weight: 700;
    font-family: inherit;
    cursor: pointer;
  }
  .btn-cut-layer:hover:not(:disabled) {
    background: #e0f2fe;
  }
  .btn-cut-layer:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  .cut-badge {
    font-size: 11.5px;
    font-weight: 700;
    color: #92400e;
    background: #fef3c7;
    padding: 3px 8px;
    border-radius: 999px;
  }
  .btn-reset-cut {
    padding: 3px 8px;
    border: 1px solid var(--border-color, #cbd5e1);
    background: var(--card-bg, #ffffff);
    color: var(--text-primary, #334155);
    border-radius: 6px;
    font-size: 11.5px;
    font-weight: 600;
    font-family: inherit;
    cursor: pointer;
  }
  .btn-color-layer {
    padding: 4px 10px;
    border: 1px solid #9333ea;
    background: #faf5ff;
    color: #7e22ce;
    border-radius: 7px;
    font-size: 12px;
    font-weight: 700;
    font-family: inherit;
    cursor: pointer;
  }
  .btn-color-layer:hover:not(:disabled) {
    background: #f3e8ff;
  }
  .btn-color-layer.active {
    background: #7e22ce;
    color: #ffffff;
  }
  .btn-color-layer:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  .color-badge {
    border: 1px solid #d8b4fe;
    background: #f3e8ff;
    color: #6b21a8;
    font-size: 11.5px;
    font-weight: 700;
    font-family: inherit;
    padding: 3px 8px;
    border-radius: 999px;
    cursor: pointer;
  }
  .color-badge:hover {
    background: #e9d5ff;
  }
  .color-change-hint {
    margin: 0;
    font-size: 11px;
    color: var(--text-secondary, #475569);
  }
  .field-disabled {
    opacity: 0.5;
  }
  .printer-box {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 9px 10px;
    border: 1px solid var(--border-color, #e2e8f0);
    border-radius: 10px;
    background: var(--akse-tint, #f8fafc);
  }
  .printer-box-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .printer-status-line {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 11.5px;
    font-weight: 600;
    color: var(--text-primary, #334155);
  }
  .status-dot {
    display: inline-block;
    width: 8px;
    height: 8px;
    padding: 0;
    margin: 0;
    border-radius: 50%;
    flex-shrink: 0;
    background: #94a3b8;
  }
  .status-dot.status-dot--ok { background: #16a34a; }
  .status-dot.status-dot--warn { background: #f59e0b; }
  .status-dot.status-dot--err { background: #dc2626; }
  .status-dot.status-dot--busy {
    background: #0284c7;
    animation: akse-dot-pulse 1s ease-in-out infinite;
  }
  @keyframes akse-dot-pulse {
    0%, 100% { opacity: 1; transform: scale(1); }
    50% { opacity: 0.35; transform: scale(0.8); }
  }
  .btn-refresh-printers {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 8px;
    border: 1px solid var(--border-color, #cbd5e1);
    background: var(--card-bg, #ffffff);
    color: var(--text-primary, #0f172a);
    border-radius: 6px;
    font-size: 11.5px;
    font-weight: 600;
    font-family: inherit;
    cursor: pointer;
    flex-shrink: 0;
  }
  .btn-refresh-printers:hover:not(:disabled) {
    background: #f1f5f9;
  }
  .btn-refresh-printers:disabled {
    opacity: 0.6;
    cursor: wait;
  }
  .dot.wall-out { background: #ff3b6b; }
  .dot.wall-in { background: #00d4ff; }
  .dot.infill { background: #22e568; }
  .dot.top { background: #ffd60a; }
  .dot.support { background: #b366ff; }
  .dot.travel { background: #94a3b8; }
  .controls-col {
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    overflow-y: auto;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .field label,
  .field-label {
    font-size: 12px;
    font-weight: 600;
    color: var(--text-secondary, #475569);
  }
  .label-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .number-input-wrap {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 12.5px;
    font-weight: 600;
  }
  .number-input-wrap input[type='number'] {
    width: 56px;
    padding: 3px 6px;
    border: 1px solid var(--border-color, #cbd5e1);
    border-radius: 6px;
    font-size: 12.5px;
    font-weight: 600;
    text-align: right;
    background: var(--card-bg, #ffffff);
    color: var(--text-primary, #0f172a);
  }
  .pill-group {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 5px;
  }
  .pill-group.two-col {
    grid-template-columns: repeat(2, 1fr);
  }
  .pill-group button {
    padding: 6px 4px;
    border: 1px solid var(--border-color, #cbd5e1);
    border-radius: 8px;
    background: var(--akse-tint, #f8fafc);
    color: var(--text-primary, #334155);
    font-size: 11.5px;
    font-weight: 600;
    font-family: inherit;
    cursor: pointer;
    line-height: 1.2;
  }
  .pill-group button.active {
    border-color: var(--primary-color, #2563eb);
    background: rgba(37, 99, 235, 0.1);
    color: var(--primary-color, #1d4ed8);
  }
  .field select {
    padding: 7px 9px;
    border: 1px solid var(--border-color, #cbd5e1);
    border-radius: 8px;
    font-size: 13px;
    font-family: inherit;
    background: var(--card-bg, #ffffff);
    color: var(--text-primary, #0f172a);
  }
  .hint {
    margin: 2px 0 0;
    font-size: 11.5px;
    color: var(--text-secondary, #64748b);
    line-height: 1.4;
  }
  .toggles-box {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px 8px;
    padding: 8px;
    border-radius: 9px;
    background: var(--akse-tint, #f8fafc);
    border: 1px solid var(--border-color, #e2e8f0);
  }
  .toggle-row {
    display: flex;
    align-items: flex-start;
    gap: 6px;
    font-size: 11.5px;
    line-height: 1.25;
    cursor: pointer;
  }
  .toggle-row.full-span {
    grid-column: 1 / -1;
  }
  .toggle-row input {
    margin-top: 2px;
  }
  .btn-slice {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    padding: 8px 12px;
    border-radius: 9px;
    font-size: 13px;
    font-weight: 700;
    font-family: inherit;
    cursor: pointer;
    background: #f1f5f9;
    color: #0f172a;
    border: 1px solid #cbd5e1;
  }
  .btn-slice.dirty {
    background: #fef3c7;
    color: #92400e;
    border-color: #f59e0b;
  }
  .btn-slice:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
  .stats-card {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 6px;
    padding: 7px 9px;
    border-radius: 9px;
    background: #f0fdfa;
    border: 1px solid #ccfbf1;
    font-size: 11.5px;
    color: #134e4a;
    text-align: center;
  }
  .stat {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .stat .k {
    font-size: 10.5px;
    color: #0f766e;
  }
  .stat .v {
    font-weight: 700;
  }
  .color-note {
    margin: 0;
    padding: 7px 9px;
    border-left: 4px solid #b05555;
    background: #fdf5f5;
    font-size: 11.5px;
    color: #7f1d1d;
    line-height: 1.35;
  }
  .btn-secondary,
  .btn-print {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    padding: 9px 12px;
    border-radius: 9px;
    font-size: 13px;
    font-weight: 700;
    font-family: inherit;
    cursor: pointer;
    border: none;
  }
  .btn-secondary {
    background: #e2e8f0;
    color: #1e293b;
  }
  .btn-print {
    background: #2c772d;
    color: #ffffff;
    padding: 10px 12px;
  }
  .btn-secondary:disabled,
  .btn-print:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
  .alert {
    padding: 8px 10px;
    border-radius: 8px;
    font-size: 12px;
    line-height: 1.4;
  }
  .alert.error {
    background: #fef2f2;
    color: #991b1b;
  }
  .alert.warn {
    background: #fffbeb;
    color: #92400e;
  }
  .alert.ok {
    background: #f0fdf4;
    color: #166534;
  }
  .spinner {
    width: 22px;
    height: 22px;
    border: 3px solid #cbd5e1;
    border-top-color: var(--primary-color, #2563eb);
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
</style>
