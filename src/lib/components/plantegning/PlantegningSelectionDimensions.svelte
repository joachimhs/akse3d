<!-- Copyright (C) 2026 Skaperiet (Joachim Haagen Skeie) — SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import { getContext } from 'svelte';
  import type { SketchStore } from '$lib/akse/plantegning/SketchStore.svelte';
  import type { SketchFigure } from '$lib/akse/plantegning/sketchTypes';
  import { polygonize } from '$lib/akse/plantegning/polygonize';
  import { labelScaleFor } from '$lib/akse/plantegning/labelScale';
  import { minScaleFactor } from '$lib/akse/plantegning/scaleFigures';
  import { getAkseConfig } from '$lib/config';

  const config = getAkseConfig();

  const store = getContext<SketchStore>('sketchStore');

  // Etiketten er tegnet for 2,8 mm skrift. På et lite lerret blir det for smått,
  // og da løftes hele pillen med samme faktor. 1 når det er plass nok.
  const pxPerMm = getContext<() => number>('pxPerMm');
  let ls = $derived(labelScaleFor(2.8, pxPerMm?.() ?? 0));

  // Etikettens «pille» i mm, skalert.
  let padX = $derived(11 * ls);
  let padY = $derived(2.6 * ls);

  let selected = $derived.by<SketchFigure[]>(() =>
    store.figures.filter(f => store.selectedIds.has(f.id)),
  );

  // Én figur: etiketten endrer figurens eget mål.
  let single = $derived(selected.length === 1 ? selected[0] : null);
  // Flere figurer: etiketten viser totalen for utvalget, og endrer den ved å
  // skalere alt uniformt — samme regnestykke som hjørnehåndtakene.
  let isMulti = $derived(selected.length >= 2);

  // Bbox i mm: figurens egen, eller utvalgets samlede
  let bbox = $derived.by(() => {
    const figs = isMulti ? selected : single ? [single] : [];
    if (figs.length === 0) return null;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const fig of figs) {
      for (const [x, y] of polygonize(fig).ring) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    if (!Number.isFinite(minX)) return null;
    return { minX, maxX, minY, maxY, w: maxX - minX, h: maxY - minY };
  });

  let editing = $state<'w' | 'h' | null>(null);
  let editValue = $state<number>(0);
  let isGrouped = $derived(!!single?.groupId);
  // Etikettene vises for én ugruppert figur, eller for et utvalg på to eller fler.
  let visible = $derived(!!bbox && (isMulti || (!!single && !isGrouped)));

  function startEdit(axis: 'w' | 'h') {
    if (!visible) return;
    editing = axis;
    const v = axis === 'w' ? bbox!.w : bbox!.h;
    editValue = Math.round(v * 10) / 10;
  }

  function commitEdit() {
    if (editing === null || !bbox) {
      editing = null;
      return;
    }
    const newVal = editValue;
    if (!Number.isFinite(newVal) || newVal <= 0) {
      editing = null;
      return;
    }
    if (isMulti) {
      // Aspektet bevares: den andre aksen følger med. Utvalget skaleres om sitt
      // eget sentrum, så det blir stående der det står.
      const nå = editing === 'w' ? bbox.w : bbox.h;
      if (nå > 0) {
        const faktor = Math.max(newVal / nå, minScaleFactor(selected));
        store.scaleSelected(faktor, {
          x: (bbox.minX + bbox.maxX) / 2,
          y: (bbox.minY + bbox.maxY) / 2,
        });
      }
    } else if (single) {
      applyDimension(single, editing, newVal, bbox);
    }
    editing = null;
  }

  function applyDimension(
    fig: SketchFigure,
    axis: 'w' | 'h',
    newVal: number,
    currentBbox: { w: number; h: number },
  ) {
    switch (fig.kind) {
      case 'rectangle':
      case 'roundedRect':
        if (axis === 'w') {
          const ratio = newVal / currentBbox.w;
          store.updateFigure(fig.id, { width: (fig.width ?? 20) * ratio });
        } else {
          const ratio = newVal / currentBbox.h;
          store.updateFigure(fig.id, { height: (fig.height ?? 20) * ratio });
        }
        return;

      case 'triangle':
        if (axis === 'w') {
          // Skaler width OG apexX proporsjonalt, slik at trekanten beholder formen
          const ratio = newVal / currentBbox.w;
          store.updateFigure(fig.id, {
            width: (fig.width ?? 20) * ratio,
            apexX: (fig.apexX ?? 0) * ratio,
          });
        } else {
          const ratio = newVal / currentBbox.h;
          store.updateFigure(fig.id, { height: (fig.height ?? 20) * ratio });
        }
        return;

      case 'ellipse':
        if (axis === 'w') {
          const ratio = newVal / currentBbox.w;
          store.updateFigure(fig.id, { radiusX: (fig.radiusX ?? 15) * ratio });
        } else {
          const ratio = newVal / currentBbox.h;
          store.updateFigure(fig.id, { radiusY: (fig.radiusY ?? 10) * ratio });
        }
        return;

      case 'circle':
      case 'polygon': {
        const referenceBboxDim = axis === 'w' ? currentBbox.w : currentBbox.h;
        if (referenceBboxDim <= 0) return;
        const ratio = newVal / referenceBboxDim;
        const patch: Partial<SketchFigure> = { radius: (fig.radius ?? 10) * ratio };
        if (fig.innerRadius !== undefined) patch.innerRadius = fig.innerRadius * ratio;
        store.updateFigure(fig.id, patch);
        return;
      }
    }
  }

  function cancelEdit() {
    editing = null;
  }

  function stop(e: Event) {
    e.stopPropagation();
  }

  /** Svelte-action: fokuser inputen og marker innholdet ved mount. */
  function focusSelect(node: HTMLInputElement) {
    // requestAnimationFrame så foreignObject rekker å mountes før select()
    requestAnimationFrame(() => {
      node.focus();
      node.select();
    });
  }
</script>

{#if visible && bbox}
  {@const cx = (bbox.minX + bbox.maxX) / 2}
  {@const cy = (bbox.minY + bbox.maxY) / 2}
  {@const labelOffset = 6}
  <!-- W (X-akse) under figuren -->
  <g class="axis-label">
    <line
      x1={bbox.minX} y1={bbox.minY - labelOffset}
      x2={bbox.maxX} y2={bbox.minY - labelOffset}
      stroke="#6b7280" stroke-width="0.15"
    />
    <line x1={bbox.minX} y1={bbox.minY - labelOffset - 1} x2={bbox.minX} y2={bbox.minY - labelOffset + 1}
          stroke="#6b7280" stroke-width="0.15" />
    <line x1={bbox.maxX} y1={bbox.minY - labelOffset - 1} x2={bbox.maxX} y2={bbox.minY - labelOffset + 1}
          stroke="#6b7280" stroke-width="0.15" />
    <g transform="translate({cx}, {bbox.minY - labelOffset - padY - 0.4}) scale(1, -1)">
      {#if editing === 'w'}
        <foreignObject x={-padX} y={-padY} width={padX * 2} height={padY * 2}>
          <div xmlns="http://www.w3.org/1999/xhtml" class="dim-edit-wrap" style="font-size: {3 * ls}px">
            <input class="dim-edit-input" type="number" step="0.1" min="0.1" bind:value={editValue}
                   use:focusSelect
                   onpointerdown={stop} onclick={stop}
                   onkeydown={(e) => { if (e.key === 'Enter') commitEdit(); if (e.key === 'Escape') cancelEdit(); }}
                   onblur={commitEdit} />
          </div>
        </foreignObject>
      {:else}
        <rect x={-padX} y={-padY} width={padX * 2} height={padY * 2} fill="#3b82f6" stroke="#1d4ed8" stroke-width={0.1 * ls} rx={0.8 * ls} />
        <text x="0" y="0" text-anchor="middle" dominant-baseline="middle"
              font-size={2.8 * ls} font-family="sans-serif" fill="white" font-weight="600"
              onpointerdown={stop}
              onclick={(e) => { e.stopPropagation(); startEdit('w'); }}
              style="cursor: pointer;">
          {config.texts.plantegningDimWidth} {bbox.w.toFixed(1)} mm
        </text>
      {/if}
    </g>
  </g>

  <!-- H (Y-akse) til høyre for figuren -->
  <g class="axis-label">
    <line
      x1={bbox.maxX + labelOffset} y1={bbox.minY}
      x2={bbox.maxX + labelOffset} y2={bbox.maxY}
      stroke="#6b7280" stroke-width="0.15"
    />
    <line x1={bbox.maxX + labelOffset - 1} y1={bbox.minY} x2={bbox.maxX + labelOffset + 1} y2={bbox.minY}
          stroke="#6b7280" stroke-width="0.15" />
    <line x1={bbox.maxX + labelOffset - 1} y1={bbox.maxY} x2={bbox.maxX + labelOffset + 1} y2={bbox.maxY}
          stroke="#6b7280" stroke-width="0.15" />
    <g transform="translate({bbox.maxX + labelOffset + padX - 8}, {cy}) scale(1, -1)">
      {#if editing === 'h'}
        <foreignObject x={-padX} y={-padY} width={padX * 2} height={padY * 2}>
          <div xmlns="http://www.w3.org/1999/xhtml" class="dim-edit-wrap" style="font-size: {3 * ls}px">
            <input class="dim-edit-input" type="number" step="0.1" min="0.1" bind:value={editValue}
                   use:focusSelect
                   onpointerdown={stop} onclick={stop}
                   onkeydown={(e) => { if (e.key === 'Enter') commitEdit(); if (e.key === 'Escape') cancelEdit(); }}
                   onblur={commitEdit} />
          </div>
        </foreignObject>
      {:else}
        <rect x={-padX} y={-padY} width={padX * 2} height={padY * 2} fill="#3b82f6" stroke="#1d4ed8" stroke-width={0.1 * ls} rx={0.8 * ls} />
        <text x="0" y="0" text-anchor="middle" dominant-baseline="middle"
              font-size={2.8 * ls} font-family="sans-serif" fill="white" font-weight="600"
              onpointerdown={stop}
              onclick={(e) => { e.stopPropagation(); startEdit('h'); }}
              style="cursor: pointer;">
          {config.texts.plantegningDimHeight} {bbox.h.toFixed(1)} mm
        </text>
      {/if}
    </g>
  </g>
{/if}

<style>
  :global(.dim-edit-wrap) {
    width: 100%; height: 100%; display: flex; align-items: stretch;
  }
  :global(.dim-edit-input) {
    width: 100%; height: 100%;
    font-size: inherit; line-height: 1;
    padding: 0; margin: 0;
    border: 0.15px solid #3b82f6; border-radius: 0.8px;
    box-sizing: border-box;
    font-family: sans-serif;
    background: white; color: #3b82f6;
    text-align: center;
    outline: none;
    -moz-appearance: textfield;
    appearance: textfield;
  }
  :global(.dim-edit-input::-webkit-outer-spin-button),
  :global(.dim-edit-input::-webkit-inner-spin-button) {
    -webkit-appearance: none;
    margin: 0;
  }
</style>
