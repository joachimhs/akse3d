<!-- Copyright (C) 2026 Skaperiet (Joachim Haagen Skeie) — SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import ScribblePreview3D from './ScribblePreview3D.svelte';
  import {
    DEFAULT_SCRIBBLE_STROKE_MM,
    SCRIBBLE_STROKE_STEP_MM,
    MIN_SCRIBBLE_STROKE_MM,
    MAX_SCRIBBLE_STROKE_MM,
    normalizeScribbleStroke,
  } from '$lib/akse/scribbleGeometry';
  import { getAkseConfig } from '$lib/config';
  import { interpolate } from '$lib/texts';

  const config = getAkseConfig();

  let { onCommit, onClose, initialPaths, initialFill, initialStroke } = $props<{
    onCommit: (paths: number[][], fill: boolean, strokeMm: number) => void;
    onClose: () => void;
    /** Streker i mm når en eksisterende tegning åpnes for redigering. */
    initialPaths?: number[][];
    initialFill?: boolean;
    initialStroke?: number;
  }>();

  const CANVAS_SIZE = 400;
  // Lerretet er 100 mm bredt (se toMmPaths), så 4 px = 1 mm. Streken tegnes
  // derfor i den tykkelsen den faktisk får i 3D.
  const PX_PER_MM = CANVAS_SIZE / 100;
  const ERASER_RADIUS_PX = 14; // viskelærets radius (litt større enn streken)

  let canvasEl: HTMLCanvasElement;
  let ctx: CanvasRenderingContext2D | null = null;
  let isDrawing = $state(false);
  let allPaths = $state<number[][]>([]);  // flat [x0,y0,x1,y1,...] per strek i lerret-piksler
  let currentPath: number[] = [];
  // initial*-propene leses bevisst bare ved oppstart: modalen monteres på nytt
  // hver gang den åpnes, og videre endringer eies av editoren.
  let fillMode = $state(initialFill ?? false);  // toggle: tegn fylt figur vs ribbon-strek
  // Strektykkelse i mm. Justeres i trinn på 0,2 — ikke brukt i fyllmodus,
  // der streken lukkes til en flate.
  let strokeMm = $state(normalizeScribbleStroke(initialStroke));
  let strokePx = $derived(strokeMm * PX_PER_MM);

  // Verktøy: tegn nye streker, eller visk bort der du gnir (deler streker ved behov)
  let tool = $state<'draw' | 'erase'>('draw');
  let eraserPos = $state<{ x: number; y: number } | null>(null);
  let isErasing = $state(false);  // $state: 3D-ruta pauses mens man visker
  let eraseSnapshotTaken = false; // én undo-snapshot per visk-bevegelse

  // Undo/redo: snapshots av allPaths (dypkopiert via JSON for enkelhet)
  let undoStack = $state<number[][][]>([]);
  let redoStack = $state<number[][][]>([]);
  const MAX_UNDO = 50;
  let canUndo = $derived(undoStack.length > 0);
  let canRedo = $derived(redoStack.length > 0);

  function snapshot() {
    undoStack.push(allPaths.map(p => [...p]));
    if (undoStack.length > MAX_UNDO) undoStack.shift();
    redoStack = [];
  }

  function undo() {
    if (undoStack.length === 0) return;
    redoStack.push(allPaths.map(p => [...p]));
    const prev = undoStack.pop()!;
    allPaths = prev;
    redraw();
  }

  function redo() {
    if (redoStack.length === 0) return;
    undoStack.push(allPaths.map(p => [...p]));
    const next = redoStack.pop()!;
    allPaths = next;
    redraw();
  }

  // Verktøy-taster. Bokstavene følger de norske navnene, slik Plantegning
  // gjør det (Velg = V, Rektangel = R …), og vises som brikke på knappen.
  const TOOL_KEYS: Record<string, 'draw' | 'erase'> = { t: 'draw', v: 'erase' };

  function handleKeydown(e: KeyboardEvent) {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
      e.preventDefault();
      undo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && (e.key === 'Z' || (e.key === 'z' && e.shiftKey))) {
      e.preventDefault();
      redo();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = TOOL_KEYS[e.key.toLowerCase()];
    if (t) {
      e.preventDefault();
      velgVerktoy(t);
    }
  }

  // Lerretet skal være kvadratisk: tegnebufferet er 400 × 400, og en ikke-
  // kvadratisk visning ville strukket streken i én retning. CSS klarer ikke
  // «størst mulig kvadrat innenfor boksen» uten å kunne forvrenge, så siden
  // måles her i stedet.
  let canvasWrapEl = $state<HTMLDivElement>();
  let canvasSide = $state(CANVAS_SIZE);
  const MIN_CANVAS_SIDE = 180;

  $effect(() => {
    const el = canvasWrapEl;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      canvasSide = Math.max(MIN_CANVAS_SIDE, Math.floor(Math.min(width, height)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  });

  $effect(() => {
    if (canvasEl && !ctx) {
      ctx = canvasEl.getContext('2d');
      redraw();
    }
  });

  // Åpnes editoren på en eksisterende tegning, legges strekene inn én gang.
  let initialLoaded = false;
  $effect(() => {
    if (initialLoaded) return;
    initialLoaded = true;
    if (initialPaths && initialPaths.length > 0) {
      allPaths = fromMmPaths(initialPaths);
      redraw();
    }
  });

  // Tegn lerretet på nytt når tykkelsen endres, så streken man ser er den
  // tykkelsen man faktisk får. Uten dette beholdt allerede tegnede streker
  // tykkelsen de ble tegnet med.
  $effect(() => {
    strokePx;  // spor
    redraw();
  });

  let redrawQueued = false;
  /** Opptegning på neste animasjonsbilde. Flere kall i samme bilde slås sammen. */
  function scheduleRedraw() {
    if (redrawQueued) return;
    redrawQueued = true;
    requestAnimationFrame(() => {
      redrawQueued = false;
      redraw();
    });
  }

  function redraw() {
    if (!ctx) return;
    // Bakgrunn + rutenett
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    ctx.strokeStyle = '#eef';
    ctx.lineWidth = 1;
    for (let i = 0; i <= CANVAS_SIZE; i += 20) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, CANVAS_SIZE);
      ctx.moveTo(0, i);
      ctx.lineTo(CANVAS_SIZE, i);
      ctx.stroke();
    }

    // Tegn alle ferdige streker
    ctx.strokeStyle = '#007bff';
    ctx.lineWidth = strokePx;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const path of allPaths) {
      drawPath(path);
    }
    // Tegn current path under tegning
    if (currentPath.length >= 2) drawPath(currentPath);

    // Viskelær-indikator: stiplet sirkel der viskelæret er
    if (tool === 'erase' && eraserPos) {
      ctx.beginPath();
      ctx.arc(eraserPos.x, eraserPos.y, ERASER_RADIUS_PX, 0, Math.PI * 2);
      ctx.strokeStyle = '#e74c3c';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  /**
   * Visk bort punkter innenfor viskelær-radius rundt (x, y). Streker som
   * viskes i midten deles i to; biter som blir for korte fjernes helt.
   */
  function eraseAt(x: number, y: number) {
    const r2 = ERASER_RADIUS_PX * ERASER_RADIUS_PX;
    let changed = false;
    const next: number[][] = [];
    for (const path of allPaths) {
      let run: number[] = [];
      let pathChanged = false;
      for (let i = 0; i < path.length; i += 2) {
        const dx = path[i] - x;
        const dy = path[i + 1] - y;
        if (dx * dx + dy * dy <= r2) {
          pathChanged = true;
          if (run.length >= 4) next.push(run);
          run = [];
        } else {
          run.push(path[i], path[i + 1]);
        }
      }
      if (run.length >= 4) next.push(run);
      else if (run.length > 0) pathChanged = true; // for kort rest forkastes
      if (pathChanged) changed = true;
    }
    if (!changed) return;
    if (!eraseSnapshotTaken) {
      snapshot(); // tas FØR endringen — hele visk-bevegelsen blir ett angre-steg
      eraseSnapshotTaken = true;
    }
    allPaths = next;
    redraw();
  }

  function drawPath(path: number[]) {
    if (!ctx || path.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(path[0], path[1]);
    for (let i = 2; i < path.length; i += 2) {
      ctx.lineTo(path[i], path[i + 1]);
    }
    ctx.stroke();
  }

  function getPointerPos(e: PointerEvent): [number, number] {
    const rect = canvasEl.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * CANVAS_SIZE;
    const y = ((e.clientY - rect.top) / rect.height) * CANVAS_SIZE;
    return [x, y];
  }

  function handlePointerDown(e: PointerEvent) {
    canvasEl.setPointerCapture(e.pointerId);
    const [x, y] = getPointerPos(e);
    if (tool === 'erase') {
      isErasing = true;
      eraseSnapshotTaken = false;
      eraserPos = { x, y };
      eraseAt(x, y);
      redraw();
      return;
    }
    isDrawing = true;
    currentPath = [];
    currentPath.push(x, y);
    redraw();
  }

  function handlePointerMove(e: PointerEvent) {
    const [x, y] = getPointerPos(e);
    if (tool === 'erase') {
      eraserPos = { x, y };
      if (isErasing) eraseAt(x, y);
      scheduleRedraw();
      return;
    }
    if (!isDrawing) return;
    const lastX = currentPath[currentPath.length - 2];
    const lastY = currentPath[currentPath.length - 1];
    const dx = x - lastX, dy = y - lastY;
    if (dx * dx + dy * dy < 9) return;  // sample threshold 3px
    currentPath.push(x, y);
    scheduleRedraw();
  }

  function handlePointerUp() {
    if (isErasing) {
      isErasing = false;
      return;
    }
    if (!isDrawing) return;
    isDrawing = false;
    if (currentPath.length >= 4) {
      snapshot();
      allPaths.push([...currentPath]);
    }
    currentPath = [];
    redraw();
  }

  function handlePointerLeave() {
    if (eraserPos) {
      eraserPos = null;
      redraw();
    }
  }

  function velgVerktoy(t: 'draw' | 'erase') {
    tool = t;
    if (t === 'draw') eraserPos = null;
    redraw();
  }

  function handleClear() {
    if (allPaths.length === 0) return;
    snapshot();
    allPaths = [];
    currentPath = [];
    redraw();
  }

  // Konverter pixel-koords (0..400, y-down) til mm (sentrert om origo, y-up).
  function toMmPaths(paths: number[][]): number[][] {
    const PIXEL_TO_MM = 100 / CANVAS_SIZE;  // 0.25
    return paths.map((path) => {
      const out: number[] = [];
      for (let i = 0; i < path.length; i += 2) {
        out.push(
          (path[i] - CANVAS_SIZE / 2) * PIXEL_TO_MM,
          -(path[i + 1] - CANVAS_SIZE / 2) * PIXEL_TO_MM,
        );
      }
      return out;
    });
  }

  /** Inversen av toMmPaths: mm tilbake til lerret-piksler. */
  function fromMmPaths(paths: number[][]): number[][] {
    const MM_TO_PIXEL = CANVAS_SIZE / 100;  // 4
    return paths.map((path) => {
      const out: number[] = [];
      for (let i = 0; i < path.length; i += 2) {
        out.push(
          path[i] * MM_TO_PIXEL + CANVAS_SIZE / 2,
          -path[i + 1] * MM_TO_PIXEL + CANVAS_SIZE / 2,
        );
      }
      return out;
    });
  }

  // Mates inn i 3D-forhåndsvisningen — oppdateres per fullført strek.
  let mmPaths = $derived(toMmPaths(allPaths));

  function handleCommit() {
    if (allPaths.length === 0) {
      alert(config.texts.scribbleNoPathsError);
      return;
    }
    onCommit(toMmPaths(allPaths), fillMode, strokeMm);
  }
</script>

<svelte:window onkeydown={handleKeydown} />

<div class="modal-backdrop" onclick={onClose} role="presentation">
  <div class="modal" onclick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
    <div class="header">
      <h2><i class="fa-solid fa-pencil" aria-hidden="true"></i> {config.texts.scribbleTitle}</h2>
      <button type="button" class="close" onclick={onClose} aria-label={config.texts.commonClose} title={config.texts.commonClose}>
        <i class="fa-solid fa-xmark"></i>
      </button>
    </div>

    <div class="body">
      <!-- Verktøyspalte, samme oppbygning som i Plantegning. -->
      <div class="toolbar">
        <h3>{config.texts.plantegningToolsHeading}</h3>
        <div class="tools">
          <button
            type="button"
            class:active={tool === 'draw'}
            onclick={() => velgVerktoy('draw')}
            title={interpolate(config.texts.plantegningToolWithShortcut, {
              label: config.texts.scribbleDrawTooltip,
              shortcut: 'T',
            })}
          >
            <span class="icon"><i class="fa-solid fa-pencil" aria-hidden="true"></i></span>
            <span class="label">{config.texts.scribbleDraw}</span>
            <kbd class="shortcut">T</kbd>
          </button>
          <button
            type="button"
            class:active={tool === 'erase'}
            onclick={() => velgVerktoy('erase')}
            title={interpolate(config.texts.plantegningToolWithShortcut, {
              label: config.texts.scribbleEraseTooltip,
              shortcut: 'V',
            })}
          >
            <span class="icon"><i class="fa-solid fa-eraser" aria-hidden="true"></i></span>
            <span class="label">{config.texts.scribbleErase}</span>
            <kbd class="shortcut">V</kbd>
          </button>
        </div>

        <hr />

        <button type="button" onclick={undo} disabled={!canUndo} title={config.texts.scribbleUndoTooltip}>
          <span class="icon"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i></span>
          <span class="label">{config.texts.topbarUndo}</span>
        </button>
        <button type="button" onclick={redo} disabled={!canRedo} title={config.texts.scribbleRedoTooltip}>
          <span class="icon"><i class="fa-solid fa-rotate-right" aria-hidden="true"></i></span>
          <span class="label">{config.texts.topbarRedo}</span>
        </button>
        <button type="button" onclick={handleClear} disabled={allPaths.length === 0}>
          <span class="icon"><i class="fa-solid fa-trash-can" aria-hidden="true"></i></span>
          <span class="label">{config.texts.scribbleClear}</span>
        </button>
      </div>

      <div class="canvas-area" bind:this={canvasWrapEl}>
        <canvas
          bind:this={canvasEl}
          class:erasing={tool === 'erase'}
          width={CANVAS_SIZE}
          height={CANVAS_SIZE}
          style:width="{canvasSide}px"
          style:height="{canvasSide}px"
          onpointerdown={handlePointerDown}
          onpointermove={handlePointerMove}
          onpointerup={handlePointerUp}
          onpointercancel={handlePointerUp}
          onpointerleave={handlePointerLeave}
        ></canvas>
      </div>

      <div class="right-col">
        <div class="panel">
          <h3>{config.texts.plantegningPropertiesPanel}</h3>
          <label class="fill-toggle">
            <input type="checkbox" bind:checked={fillMode} />
            {config.texts.scribbleFillToggle}
          </label>
          <label
            class="stroke-field"
            class:dimmed={fillMode}
            title={fillMode ? config.texts.scribbleStrokeFillDisabled : config.texts.scribbleStrokeTooltip}
          >
            <span>{config.texts.scribbleStrokeLabel}</span>
            <!-- Mens man skriver tas tallet rått, så feltet ikke overskrives midt i
                 innskrivingen (å normalisere der gjorde «0.4» til «0.44»). Avrunding
                 til 0,2-trinn skjer ved change: blur, Enter og piltaster. -->
            <input
              type="number"
              step={SCRIBBLE_STROKE_STEP_MM}
              min={MIN_SCRIBBLE_STROKE_MM}
              max={MAX_SCRIBBLE_STROKE_MM}
              disabled={fillMode}
              value={strokeMm}
              oninput={(e) => {
                const v = +e.currentTarget.value;
                if (Number.isFinite(v) && v > 0) strokeMm = v;
              }}
              onchange={(e) => {
                strokeMm = normalizeScribbleStroke(+e.currentTarget.value);
                e.currentTarget.value = String(strokeMm);
              }}
            />
          </label>
          <p class="hint">
            {config.texts.scribbleHintIntro}
            {fillMode ? config.texts.scribbleHintFillMode : config.texts.scribbleHintLineMode}
          </p>
        </div>
        <ScribblePreview3D paths={mmPaths} fill={fillMode} stroke={strokeMm} paused={isDrawing || isErasing} />
      </div>
    </div>

    <div class="footer">
      <button type="button" class="secondary" onclick={onClose}>{config.texts.commonCancel}</button>
      <button type="button" class="primary" onclick={handleCommit}>
        <i class="fa-solid fa-cube" aria-hidden="true"></i> {config.texts.plantegningCreateModel}
      </button>
    </div>
  </div>
</div>

<style>
  .modal-backdrop {
    position: fixed; inset: 0; background: rgba(15, 23, 42, 0.45);
    backdrop-filter: blur(4px);
    -webkit-backdrop-filter: blur(4px);
    display: flex; align-items: center; justify-content: center; z-index: 100;
    animation: akse-backdrop-in 0.18s ease-out;
  }
  .modal {
    background: white; border-radius: var(--akse-radius-xl, 20px);
    width: 95vw; height: 90vh;
    display: flex; flex-direction: column;
    overflow: hidden;
    box-shadow: var(--akse-shadow-lg, 0 24px 64px rgba(15, 23, 42, 0.25));
    animation: akse-modal-in 0.22s cubic-bezier(0.34, 1.2, 0.64, 1);
  }
  @keyframes akse-backdrop-in {
    from { opacity: 0; }
    to { opacity: 1; }
  }
  @keyframes akse-modal-in {
    from { opacity: 0; transform: scale(0.96) translateY(10px); }
    to { opacity: 1; transform: scale(1) translateY(0); }
  }
  @media (prefers-reduced-motion: reduce) {
    .modal-backdrop, .modal { animation: none; }
  }
  .header {
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
    padding: 14px 20px; border-bottom: 1px solid var(--border-color, #e3e8f0);
  }
  .header h2 {
    margin: 0; font-size: 17px; font-weight: 700;
    display: flex; align-items: center; gap: 10px;
  }
  .header h2 i { color: var(--primary-color, #2563eb); font-size: 15px; }
  .close {
    display: flex; align-items: center; justify-content: center;
    width: 32px; height: 32px;
    background: white; border: 1px solid var(--border-color, #e3e8f0);
    border-radius: 50%;
    font-size: 14px; color: var(--text-secondary, #64748b);
    cursor: pointer; padding: 0; font-family: inherit;
    transition: background 0.15s, color 0.15s;
  }
  .close:hover { background: #f3f4f6; color: var(--text-primary, #1e293b); }

  /* Resten følger Plantegning-editoren: tre kolonner med verktøy, lerret og
     egenskaper + 3D, og handlingene nede til høyre. */
  .body {
    flex: 1; display: grid;
    grid-template-columns: 200px 1fr 300px;
    gap: 12px; padding: 12px; min-height: 0;
  }

  /* ── Verktøyspalte ────────────────────────────────────────────────────── */
  .toolbar {
    display: flex; flex-direction: column; gap: 6px;
    padding: 8px; overflow-y: auto;
    border: 1px solid var(--border-color, #e3e8f0);
    border-radius: var(--akse-radius-md, 12px);
    background: var(--bg-secondary, #f4f6fb);
  }
  .toolbar h3 {
    margin: 0 0 4px 0; font-size: 12px; font-weight: 700;
    color: var(--text-secondary, #6b7280);
    text-transform: uppercase; letter-spacing: 0.07em;
  }
  .tools { display: flex; flex-direction: column; gap: 4px; }
  .toolbar button {
    display: flex; align-items: center; gap: 8px;
    padding: 8px 12px; border: 1px solid transparent;
    border-radius: var(--akse-radius-sm, 8px);
    background: white; cursor: pointer; text-align: left;
    font-family: inherit; font-size: 14px; font-weight: 500;
    color: var(--text-primary, #1e293b);
    transition: background 0.15s, border-color 0.15s, color 0.15s;
  }
  .toolbar button:hover:not(:disabled) {
    background: var(--akse-tint, #e8f0fe);
    color: var(--primary-color, #2563eb);
  }
  .toolbar button.active {
    background: var(--primary-color, #2563eb);
    border-color: var(--primary-color, #2563eb);
    color: white;
    box-shadow: 0 2px 8px var(--akse-ring, rgba(37, 99, 235, 0.3));
  }
  .toolbar button:disabled { opacity: 0.4; cursor: not-allowed; }
  .icon { font-size: 16px; width: 20px; text-align: center; }
  .label { flex: 1; }
  .shortcut {
    font-family: inherit; font-size: 11px; font-weight: 600;
    color: #6b7280; background: var(--bg-secondary, #f3f4f6);
    border: 1px solid var(--border-color, #d1d5db); border-radius: 4px;
    padding: 1px 5px; min-width: 16px; text-align: center;
  }
  .toolbar button.active .shortcut {
    color: white; background: rgba(255, 255, 255, 0.2);
    border-color: rgba(255, 255, 255, 0.4);
  }
  hr { border: none; border-top: 1px solid var(--border-color, #e5e7eb); margin: 4px 0; width: 100%; }

  /* ── Lerret ───────────────────────────────────────────────────────────── */
  .canvas-area {
    display: flex; align-items: center; justify-content: center;
    border: 1px solid var(--border-color, #e3e8f0);
    border-radius: var(--akse-radius-md, 12px);
    background: white;
    overflow: hidden;
    min-width: 0; min-height: 0;
  }
  canvas {
    /* Bredde og høyde settes inline fra den målte siden — se canvasSide. */
    border: 1px solid var(--border-color, #e3e8f0);
    border-radius: var(--akse-radius-md, 12px);
    box-shadow: inset 0 1px 3px rgba(15, 23, 42, 0.05);
    cursor: crosshair; touch-action: none;
    display: block;
  }
  /* Viskelær: sirkel-indikatoren tegnes på canvasen, så skjul pekeren */
  canvas.erasing { cursor: none; }

  /* ── Egenskaper + 3D ──────────────────────────────────────────────────── */
  .right-col {
    display: flex; flex-direction: column; gap: 12px; min-height: 0;
  }
  .panel {
    flex: 1 1 auto; min-height: 0;
    padding: 12px; display: flex; flex-direction: column; gap: 12px;
    overflow-y: auto;
    border: 1px solid var(--border-color, #e3e8f0);
    border-radius: var(--akse-radius-md, 12px);
  }
  .panel h3 {
    margin: 0; font-size: 12px; font-weight: 700;
    color: var(--text-secondary, #6b7280);
    text-transform: uppercase; letter-spacing: 0.07em;
  }
  .fill-toggle {
    display: flex; align-items: center; gap: 8px;
    font-size: 13px; font-weight: 500; color: #334155;
    padding: 8px 12px;
    background: var(--bg-secondary, #f4f6fb); border-radius: var(--akse-radius-sm, 8px);
    cursor: pointer; user-select: none;
  }
  .fill-toggle input { margin: 0; cursor: pointer; accent-color: var(--primary-color, #2563eb); }
  .stroke-field {
    display: flex; flex-direction: column; gap: 4px;
    font-size: 12px; color: #6b7280;
  }
  .stroke-field input {
    padding: 6px 8px;
    border: 1px solid var(--border-color, #e3e8f0);
    border-radius: var(--akse-radius-sm, 8px);
    font-family: inherit; font-size: 14px;
  }
  .stroke-field input:disabled { background: #f3f4f6; color: #9ca3af; cursor: not-allowed; }
  .stroke-field.dimmed { opacity: 0.55; }
  .hint { color: #6b7280; font-size: 12px; line-height: 1.45; margin: 0; }

  /* ── Bunnrad ──────────────────────────────────────────────────────────── */
  .footer {
    display: flex; justify-content: flex-end; gap: 8px;
    padding: 12px 20px; border-top: 1px solid var(--border-color, #e3e8f0);
  }
  .footer button {
    display: inline-flex; align-items: center; gap: 7px;
    padding: 9px 16px; border: 1px solid var(--border-color, #e3e8f0);
    border-radius: var(--akse-radius-sm, 8px);
    background: white; cursor: pointer; font-family: inherit; font-size: 14px; font-weight: 600;
    color: #374151;
    transition: background 0.15s, filter 0.15s, transform 0.1s;
  }
  .footer button:active { transform: scale(0.97); }
  .footer button.primary {
    background: var(--primary-color, #2563eb); color: white; border-color: transparent;
    box-shadow: 0 2px 8px var(--akse-ring, rgba(37, 99, 235, 0.25));
  }
  .footer button.primary:hover { filter: brightness(1.08); }
  .footer button.secondary:hover { background: #f8fafc; }

  @media (max-width: 1023px) {
    .body {
      grid-template-columns: 1fr;
      grid-template-rows: auto 1fr auto;
    }
    .toolbar { flex-direction: row; overflow-x: auto; overflow-y: hidden; }
    .toolbar h3 { display: none; }
    .tools { flex-direction: row; }
    hr { display: none; }
  }
  /* Lav skjermhøyde: samme tetthet som Plantegning bruker der. */
  @media (max-height: 900px) {
    .modal { height: 95vh; }
    .header { padding: 9px 16px; }
    .header h2 { font-size: 15px; }
    .body { gap: 8px; padding: 8px; }
    .toolbar { gap: 4px; padding: 6px; }
    .toolbar h3 { margin-bottom: 2px; font-size: 11px; }
    .tools { gap: 3px; }
    .toolbar button { padding: 5px 9px; font-size: 13px; gap: 6px; }
    .icon { font-size: 14px; width: 17px; }
    .right-col { gap: 8px; }
    .panel { padding: 8px; gap: 8px; }
    .footer { padding: 8px 16px; }
    .footer button { padding: 7px 14px; }
  }
</style>
