<!-- Copyright (C) 2026 Skaperiet (Joachim Haagen Skeie) — SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import { getContext } from 'svelte';
  import type { SketchStore } from '$lib/akse/plantegning/SketchStore.svelte';
  import type { SketchFigure } from '$lib/akse/plantegning/sketchTypes';
  import { getAkseConfig } from '$lib/config';
  import { normalizeDegrees, ROTATE_STEP_DEG } from '$lib/akse/plantegning/rotateFigures';
  import { alignPatches, type AlignMode } from '$lib/akse/plantegning/alignFigures';
  import { polygonize } from '$lib/akse/plantegning/polygonize';
  import { interpolate } from '$lib/texts';

  const config = getAkseConfig();

  const store = getContext<SketchStore>('sketchStore');
  const inputModeGetter = getContext<() => 'pointer' | 'touch'>('inputMode');
  let inputMode = $derived(inputModeGetter ? inputModeGetter() : 'pointer');

  let selectedFigures = $derived(
    store.figures.filter(f => store.selectedIds.has(f.id)),
  );

  let single = $derived(selectedFigures.length === 1 ? selectedFigures[0] : null);
  let multi = $derived(selectedFigures.length > 1);
  let isGrouped = $derived(!!single?.groupId);

  function updateNumber(field: keyof SketchFigure, value: number) {
    if (!single) return;
    store.updateFigure(single.id, { [field]: value } as Partial<SketchFigure>);
  }

  function updatePos(axis: 'x' | 'y', value: number) {
    if (!single) return;
    store.updateFigure(single.id, {
      position: { ...single.position, [axis]: value },
    });
  }

  let allHole = $derived(selectedFigures.length > 0 && selectedFigures.every(f => f.mode === 'hole'));

  function setMode(mode: 'solid' | 'hole') {
    if (selectedFigures.length === 0) return;
    const toChange = selectedFigures.filter(f => f.mode !== mode);
    if (toChange.length === 0) return;
    store.beginDrag();
    for (const f of toChange) {
      store.updateFigureLive(f.id, { mode });
    }
  }

  // Justering (multi-select) — justerer på faktiske ytterkanter (bounding-box)
  // i forhold til første valgte objekt, og samler alle flyttinger i ett angre-steg.
  function applyAlign(mode: AlignMode) {
    const byId = new Map(store.figures.map(f => [f.id, f]));
    const ordered: SketchFigure[] = [];
    for (const id of store.selectedIds) {
      const fig = byId.get(id);
      if (fig) ordered.push(fig);
    }
    const patches = alignPatches(ordered, mode, f => polygonize(f).ring);
    if (patches.size === 0) return;
    store.beginDrag();
    for (const [id, patch] of patches) {
      store.updateFigureLive(id, patch);
    }
  }
  const alignLeft   = () => applyAlign('left');
  const alignRight  = () => applyAlign('right');
  const alignTop    = () => applyAlign('top');
  const alignBottom = () => applyAlign('bottom');
  const centerH     = () => applyAlign('centerH');
  const centerV     = () => applyAlign('centerV');

  function setPolygonMode(star: boolean) {
    if (!single || single.kind !== 'polygon') return;
    if (star) {
      // Sett innerRadius til ~50% av outer ved første aktivering
      const ir = single.innerRadius ?? (single.radius ?? 10) * 0.5;
      store.updateFigure(single.id, { starMode: true, innerRadius: ir });
    } else {
      store.updateFigure(single.id, { starMode: false });
    }
  }

  function presetTriangle(kind: 'equilateral' | 'rightLeft' | 'rightRight') {
    if (!single || single.kind !== 'triangle') return;
    const w = single.width ?? 20;
    switch (kind) {
      case 'equilateral':
        store.updateFigure(single.id, {
          height: Math.round((w * Math.sqrt(3)) / 2 * 10) / 10,
          apexX: 0,
        });
        return;
      case 'rightLeft':
        store.updateFigure(single.id, { apexX: -w / 2 });
        return;
      case 'rightRight':
        store.updateFigure(single.id, { apexX: w / 2 });
        return;
    }
  }

  /** Knappene på hver side av slideren: ett fast steg om figurens eget anker. */
  function stepRotation(retning: 1 | -1) {
    if (!single) return;
    updateNumber('rotation', normalizeDegrees(single.rotation + retning * ROTATE_STEP_DEG));
  }

  function stepValue(field: keyof SketchFigure, delta: number) {
    if (!single) return;
    const current = (single[field] as number) ?? 0;
    updateNumber(field, current + delta);
  }
</script>

<div class="panel">
  <h3>{config.texts.plantegningPropertiesPanel}</h3>
  {#if !single && !multi}
    <p class="empty">{config.texts.plantegningSelectToEdit}</p>
  {:else}
    <!-- Solid/hull øverst som toggle — samme UX som i 3D-tegneren. -->
    <div class="mode-section">
      <div class="field-label">{config.texts.transformModeLabel} <span class="hotkey-hint">{config.texts.transformModeHotkey}</span></div>
      <label class="toggle-row mode-toggle-row">
        <span class="mode-option" class:active={!allHole}>{config.texts.plantegningModeSolid}</span>
        <button
          type="button"
          class="toggle-switch"
          class:on={allHole}
          aria-label={config.texts.transformToggleSolidHole}
          aria-pressed={allHole}
          onclick={() => setMode(allHole ? 'solid' : 'hole')}
        >
          <span class="toggle-slider"></span>
        </button>
        <span class="mode-option" class:active={allHole}>{config.texts.plantegningModeHole}</span>
      </label>
    </div>
  {/if}
  {#if single}
    <div class="grid">
      <label>{config.texts.plantegningX}
        <div class="num-wrap">
          {#if inputMode === 'touch'}
            <button class="step" onclick={() => updatePos('x', single.position.x - 1)}>−</button>
          {/if}
          <input type="number" step="0.1" value={single.position.x.toFixed(2)}
                 oninput={(e) => updatePos('x', +e.currentTarget.value)} />
          {#if inputMode === 'touch'}
            <button class="step" onclick={() => updatePos('x', single.position.x + 1)}>+</button>
          {/if}
        </div>
      </label>
      <label>{config.texts.plantegningY}
        <div class="num-wrap">
          {#if inputMode === 'touch'}
            <button class="step" onclick={() => updatePos('y', single.position.y - 1)}>−</button>
          {/if}
          <input type="number" step="0.1" value={single.position.y.toFixed(2)}
                 oninput={(e) => updatePos('y', +e.currentTarget.value)} />
          {#if inputMode === 'touch'}
            <button class="step" onclick={() => updatePos('y', single.position.y + 1)}>+</button>
          {/if}
        </div>
      </label>

      {#if single.kind === 'rectangle' || single.kind === 'roundedRect' || single.kind === 'triangle'}
        <label>{config.texts.plantegningWidth}
          <div class="num-wrap">
            {#if inputMode === 'touch' && !isGrouped}
              <button class="step" onclick={() => stepValue('width', -1)}>−</button>
            {/if}
            <input type="number" step="0.1" min="0.1" value={(single.width ?? 0).toFixed(2)}
                   disabled={isGrouped}
                   title={isGrouped ? config.texts.plantegningUngroupToResize : ''}
                   oninput={(e) => updateNumber('width', +e.currentTarget.value)} />
            {#if inputMode === 'touch' && !isGrouped}
              <button class="step" onclick={() => stepValue('width', 1)}>+</button>
            {/if}
          </div>
        </label>
        <label>{config.texts.plantegningHeight}
          <div class="num-wrap">
            {#if inputMode === 'touch' && !isGrouped}
              <button class="step" onclick={() => stepValue('height', -1)}>−</button>
            {/if}
            <input type="number" step="0.1" min="0.1" value={(single.height ?? 0).toFixed(2)}
                   disabled={isGrouped}
                   title={isGrouped ? config.texts.plantegningUngroupToResize : ''}
                   oninput={(e) => updateNumber('height', +e.currentTarget.value)} />
            {#if inputMode === 'touch' && !isGrouped}
              <button class="step" onclick={() => stepValue('height', 1)}>+</button>
            {/if}
          </div>
        </label>
      {/if}
      {#if single.kind === 'roundedRect'}
        <label>{config.texts.plantegningCornerRadius}
          <input type="number" step="0.1" min="0" value={(single.cornerRadius ?? 0).toFixed(2)}
                 disabled={isGrouped}
                 title={isGrouped ? config.texts.plantegningUngroupToResize : ''}
                 oninput={(e) => updateNumber('cornerRadius', +e.currentTarget.value)} />
        </label>
      {/if}
      {#if single.kind === 'circle' || single.kind === 'polygon'}
        <label>{config.texts.plantegningRadius}
          <div class="num-wrap">
            {#if inputMode === 'touch' && !isGrouped}
              <button class="step" onclick={() => stepValue('radius', -1)}>−</button>
            {/if}
            <input type="number" step="0.1" min="0.1" value={(single.radius ?? 0).toFixed(2)}
                   disabled={isGrouped}
                   title={isGrouped ? config.texts.plantegningUngroupToResize : ''}
                   oninput={(e) => updateNumber('radius', +e.currentTarget.value)} />
            {#if inputMode === 'touch' && !isGrouped}
              <button class="step" onclick={() => stepValue('radius', 1)}>+</button>
            {/if}
          </div>
        </label>
      {/if}
      {#if single.kind === 'polygon'}
        <label>{single.starMode ? config.texts.plantegningPolygonTags : config.texts.plantegningPolygonSides}
          <input type="number" step="1" min="3" max="12" value={single.sides ?? 6}
                 disabled={isGrouped}
                 title={isGrouped ? config.texts.plantegningUngroupToResize : ''}
                 oninput={(e) => updateNumber('sides', +e.currentTarget.value)} />
        </label>
        {#if single.starMode}
          <label>{config.texts.plantegningInnerRadius}
            <input type="number" step="0.1" min="0.1"
                   value={(single.innerRadius ?? (single.radius ?? 10) * 0.5).toFixed(2)}
                   disabled={isGrouped}
                   title={isGrouped ? config.texts.plantegningUngroupToResize : ''}
                   oninput={(e) => updateNumber('innerRadius', +e.currentTarget.value)} />
          </label>
        {/if}
      {/if}
      {#if single.kind === 'triangle'}
        <label class="span-2">{config.texts.plantegningApexX}
          <input type="number" step="0.1" value={(single.apexX ?? 0).toFixed(2)}
                 disabled={isGrouped}
                 title={isGrouped ? config.texts.plantegningUngroupToResize : config.texts.plantegningApexXInfo}
                 oninput={(e) => updateNumber('apexX', +e.currentTarget.value)} />
        </label>
      {/if}
      {#if single.kind === 'ellipse'}
        <label>{config.texts.plantegningRadiusX}
          <input type="number" step="0.1" min="0.1" value={(single.radiusX ?? 0).toFixed(2)}
                 disabled={isGrouped}
                 title={isGrouped ? config.texts.plantegningUngroupToResize : ''}
                 oninput={(e) => updateNumber('radiusX', +e.currentTarget.value)} />
        </label>
        <label>{config.texts.plantegningRadiusY}
          <input type="number" step="0.1" min="0.1" value={(single.radiusY ?? 0).toFixed(2)}
                 disabled={isGrouped}
                 title={isGrouped ? config.texts.plantegningUngroupToResize : ''}
                 oninput={(e) => updateNumber('radiusY', +e.currentTarget.value)} />
        </label>
      {/if}

      {#if isGrouped}
        <p class="grouped-hint"><i class="fa-solid fa-object-group" aria-hidden="true"></i> {config.texts.plantegningGroupedHint}</p>
      {/if}

    </div>

    <!-- Rotasjon på én linje, bygget som raden i 3D-scenen: knapp, slider,
         knapp, verdi. Verdien er et felt her og ikke bare en avlesning —
         å skrive inn en eksakt vinkel er fortsatt det beste når man vet
         hvilken man vil ha. Fokus på slideren tar ett angre-steg for hele
         dragningen (beginDrag); bevegelsen selv går live. -->
    <div class="field">
      <span class="field-label">{config.texts.plantegningRotation}</span>
      <div class="rotate-row">
        <button
          type="button"
          class="dir-btn"
          onclick={() => stepRotation(1)}
          title={interpolate(config.texts.plantegningRotateStepCCW, { deg: String(ROTATE_STEP_DEG) })}
          aria-label={config.texts.sceneRotateCCW}
        ><i class="fa-solid fa-rotate-left" aria-hidden="true"></i></button>
        <input
          class="rotate-slider"
          type="range"
          min="0"
          max="360"
          step="1"
          value={single.rotation}
          aria-label={config.texts.plantegningRotation}
          onfocus={() => store.beginDrag()}
          oninput={(e) => store.updateFigureLive(single!.id, { rotation: +e.currentTarget.value })}
        />
        <button
          type="button"
          class="dir-btn"
          onclick={() => stepRotation(-1)}
          title={interpolate(config.texts.plantegningRotateStepCW, { deg: String(ROTATE_STEP_DEG) })}
          aria-label={config.texts.sceneRotateCW}
        ><i class="fa-solid fa-rotate-right" aria-hidden="true"></i></button>
        <input
          class="rotate-value"
          type="number"
          step="1"
          value={single.rotation.toFixed(0)}
          aria-label={config.texts.plantegningRotation}
          oninput={(e) => updateNumber('rotation', normalizeDegrees(+e.currentTarget.value))}
        />
      </div>
    </div>

    {#if single.kind === 'triangle' && !isGrouped}
      <div class="presets">
        <div class="presets-label">{config.texts.plantegningPresetTriangles}</div>
        <div class="presets-row">
          <button type="button" class="preset-btn" title={config.texts.plantegningTriangleEquilateral} onclick={() => presetTriangle('equilateral')}>△</button>
          <button type="button" class="preset-btn" title={config.texts.plantegningTriangleRightLeft} onclick={() => presetTriangle('rightLeft')}>◣</button>
          <button type="button" class="preset-btn" title={config.texts.plantegningTriangleRightRight} onclick={() => presetTriangle('rightRight')}>◢</button>
        </div>
      </div>
    {/if}

    {#if single.kind === 'polygon' && !isGrouped}
      <div class="presets">
        <div class="presets-label">{config.texts.plantegningPolygonForm}</div>
        <div class="presets-row two-col">
          <button type="button" class="preset-btn" class:active={!single.starMode}
                  title={config.texts.plantegningPolygonRegular} onclick={() => setPolygonMode(false)}>⬡ Normal</button>
          <button type="button" class="preset-btn" class:active={single.starMode}
                  title={config.texts.plantegningPolygonStar} onclick={() => setPolygonMode(true)}>★ Stjerne</button>
        </div>
      </div>
    {/if}
  {:else if multi}
    <p class="multi-info">{interpolate(config.texts.plantegningSelectedCount, { count: selectedFigures.length })}</p>
    <div class="align-grid">
      <button onclick={alignLeft}    title={config.texts.plantegningAlignLeft}>⟸</button>
      <button onclick={centerH}      title={config.texts.plantegningAlignCenterH}>⇔</button>
      <button onclick={alignRight}   title={config.texts.plantegningAlignRight}>⟹</button>
      <button onclick={alignTop}     title={config.texts.plantegningAlignTop}>⤒</button>
      <button onclick={centerV}      title={config.texts.plantegningAlignCenterV}>⇕</button>
      <button onclick={alignBottom}  title={config.texts.plantegningAlignBottom}>⤓</button>
    </div>
  {/if}

  <hr />

  <label class="height">{config.texts.plantegning3DHeight}
    <input type="number" step="0.5" min="0.5" bind:value={store.extrudeHeight} />
  </label>
</div>

<style>
  .panel {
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
  /* Rotasjonsraden — samme oppbygning som i 3D-scenen. */
  .field { display: flex; flex-direction: column; gap: 2px; }
  .field-label { font-size: 12px; color: #6b7280; }
  .rotate-row { display: flex; align-items: center; gap: 4px; }
  .dir-btn {
    border: none;
    background: transparent;
    cursor: pointer;
    padding: 4px 6px;
    border-radius: var(--akse-radius-sm, 8px);
    font-size: 13px;
    line-height: 1;
    color: var(--primary-color, #2563eb);
    transition: background 0.15s, transform 0.1s;
  }
  .dir-btn:hover { background: var(--akse-tint, #dbe7fb); }
  .dir-btn:active { transform: scale(0.9); }
  .rotate-slider {
    flex: 1;
    min-width: 0;
    margin: 0;
    accent-color: var(--primary-color, #2563eb);
    cursor: pointer;
  }
  /* Må stå sterkere enn panelets input[type="number"] { width: 100% } —
     ellers krever tallfeltet hele linjen og dytter raden ut av panelet. */
  .rotate-row input.rotate-value {
    width: 52px;
    flex: 0 0 52px;
    padding: 5px 6px;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .empty, .multi-info { color: #9ca3af; font-size: 13px; }
  .grid {
    display: grid; grid-template-columns: 1fr 1fr; gap: 8px;
  }
  label {
    display: flex; flex-direction: column; gap: 2px; font-size: 12px; color: #6b7280;
  }
  input[type="number"] {
    padding: 6px 8px; border: 1px solid var(--border-color, #e3e8f0);
    border-radius: var(--akse-radius-sm, 8px);
    font-size: 14px; font-family: inherit;
    width: 100%; box-sizing: border-box;
    transition: border-color 0.15s, box-shadow 0.15s;
  }
  input[type="number"]:focus {
    outline: none; border-color: var(--primary-color, #2563eb);
    box-shadow: 0 0 0 3px var(--akse-ring, var(--primary-light-bg, #e8f0fe));
  }
  input[type="number"]:disabled {
    background: #f3f4f6; color: #9ca3af; cursor: not-allowed;
  }
  label.span-2 {
    grid-column: 1 / -1;
  }
  .presets {
    display: flex; flex-direction: column; gap: 4px;
  }
  .presets-label {
    font-size: 12px; color: #6b7280;
  }
  .presets-row {
    display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px;
  }
  .presets-row.two-col {
    grid-template-columns: 1fr 1fr;
  }
  .preset-btn {
    padding: 6px; border: 1px solid var(--border-color, #e3e8f0);
    border-radius: var(--akse-radius-sm, 8px); cursor: pointer;
    background: white; font-size: 14px; line-height: 1; font-family: inherit;
    transition: background 0.15s, border-color 0.15s, color 0.15s;
  }
  .preset-btn:hover { background: var(--akse-tint, #e8f0fe); color: var(--primary-color, #2563eb); }
  .preset-btn.active {
    background: var(--primary-color, #2563eb);
    border-color: var(--primary-color, #2563eb);
    color: white;
  }
  .grouped-hint {
    grid-column: 1 / -1;
    margin: 4px 0 0 0;
    font-size: 11px; color: #0369a1;
    background: #ecfeff;
    padding: 5px 8px;
    border-radius: var(--akse-radius-sm, 8px);
    border: 1px solid #bae6fd;
  }
  .num-wrap { display: flex; align-items: center; gap: 4px; }
  .num-wrap input { flex: 1; min-width: 0; }
  .step {
    width: 32px; height: 32px; font-size: 18px;
    border: 1px solid var(--border-color, #e3e8f0); background: white; cursor: pointer;
    border-radius: var(--akse-radius-sm, 8px);
    padding: 0;
    transition: background 0.15s, transform 0.1s;
  }
  .step:hover { background: var(--akse-tint, #e8f0fe); }
  .step:active { transform: scale(0.92); }
  .mode-section {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .hotkey-hint {
    font-weight: 500;
    color: var(--text-secondary, #6b7280);
    opacity: 0.75;
    margin-left: 4px;
  }
  .toggle-row {
    display: flex;
    flex-direction: row;
    align-items: center;
    gap: 8px;
  }
  .mode-toggle-row {
    gap: 10px;
  }
  .mode-option {
    font-size: 13px;
    font-weight: 500;
    color: var(--text-secondary, #6b7280);
    transition: color 0.15s;
  }
  .mode-option.active {
    color: var(--text-primary, #1e293b);
    font-weight: 600;
  }
  .toggle-switch {
    position: relative;
    width: 40px;
    height: 22px;
    background: #cbd5e1;
    border: none;
    border-radius: 999px;
    cursor: pointer;
    transition: background 0.2s;
    padding: 0;
  }
  .toggle-switch.on {
    background: var(--primary-color, #2563eb);
  }
  .toggle-switch:focus-visible {
    outline: none;
    box-shadow: 0 0 0 3px var(--akse-ring, rgba(37, 99, 235, 0.25));
  }
  .toggle-slider {
    position: absolute;
    top: 2px;
    left: 2px;
    width: 18px;
    height: 18px;
    background: white;
    border-radius: 50%;
    box-shadow: 0 1px 3px rgba(15, 23, 42, 0.25);
    transition: left 0.2s cubic-bezier(0.34, 1.4, 0.64, 1);
  }
  .toggle-switch.on .toggle-slider {
    left: 20px;
  }
  .align-grid {
    display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px;
  }
  .align-grid button {
    padding: 8px; border: 1px solid transparent;
    border-radius: var(--akse-radius-sm, 8px); cursor: pointer;
    background: var(--bg-secondary, #f4f6fb); font-size: 16px;
    transition: background 0.15s, color 0.15s;
  }
  .align-grid button:hover { background: var(--akse-tint, #e8f0fe); color: var(--primary-color, #2563eb); }
  hr { border: none; border-top: 1px solid var(--border-color, #e5e7eb); }
  .height { font-size: 12px; }

  /* Lav skjermhøyde: feltene står tettere, så alle de redigerbare
     egenskapene får plass uten å måtte scrolle. Rene tetthetsjusteringer —
     ingen felter skjules. */
  @media (max-height: 900px) {
    .panel { padding: 8px; gap: 7px; }
    .grid { gap: 6px; }
    label { font-size: 11px; }
    input[type="number"] { padding: 4px 7px; font-size: 13px; }
    .step { width: 28px; height: 28px; font-size: 16px; }
    .preset-btn { padding: 4px; font-size: 13px; }
    .presets { gap: 3px; }
    .presets-label, .presets-row { font-size: 11px; }
    .align-grid button { padding: 5px; font-size: 14px; }
    .grouped-hint { margin-top: 2px; padding: 4px 7px; }
    .height { font-size: 11px; }
  }
</style>
