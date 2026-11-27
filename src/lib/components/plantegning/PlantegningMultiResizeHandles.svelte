<!-- Copyright (C) 2026 Skaperiet (Joachim Haagen Skeie) — SPDX-License-Identifier: AGPL-3.0-only -->
<!--
  Hjørnehåndtak rundt hele utvalget når to eller flere figurer er valgt.
  Bare hjørner: en uniform skalering er det eneste som bevarer aspektet, og da
  gir kantmidtpunkter (som ville strukket i én retning) ingen mening.
  Motsatt hjørne er anker og står stille mens man drar.
-->
<script lang="ts">
  import { getContext } from 'svelte';
  import type { SketchStore } from '$lib/akse/plantegning/SketchStore.svelte';
  import type { SketchFigure } from '$lib/akse/plantegning/sketchTypes';
  import { polygonize } from '$lib/akse/plantegning/polygonize';
  import { uniformScalePatches, minScaleFactor } from '$lib/akse/plantegning/scaleFigures';
  import { labelScaleFor } from '$lib/akse/plantegning/labelScale';

  const store = getContext<SketchStore>('sketchStore');

  type Corner = 'ne' | 'nw' | 'se' | 'sw';

  const HANDLE_SIZE = 2.4;   // synlig firkant (mm i viewBox)
  const HIT_SIZE = 5;        // usynlig treff-flate, romsligere for touch
  const MAX_FACTOR = 20;     // sikkerhetstak, så et vilt dra ikke sprenger arket

  // Håndtakene er satt i mm, som resten av lerretet, og blir for små å treffe på
  // en liten skjerm. Samme løft som mål-etikettene.
  const pxPerMm = getContext<() => number>('pxPerMm');
  let hs = $derived(labelScaleFor(HANDLE_SIZE, pxPerMm?.() ?? 0));

  let selected = $derived.by<SketchFigure[]>(() => {
    if (store.selectedIds.size < 2) return [];
    return store.figures.filter(f => store.selectedIds.has(f.id));
  });

  let bbox = $derived.by(() => {
    if (selected.length < 2) return null;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const fig of selected) {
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

  // Y er flippet i ytre <g> så +y er opp på skjermen — 'n' er derfor maxY
  let corners = $derived.by<Array<{ dir: Corner; x: number; y: number }>>(() => {
    if (!bbox) return [];
    const { minX, maxX, minY, maxY } = bbox;
    return [
      { dir: 'nw', x: minX, y: maxY },
      { dir: 'ne', x: maxX, y: maxY },
      { dir: 'sw', x: minX, y: minY },
      { dir: 'se', x: maxX, y: minY },
    ];
  });

  const CURSORS: Record<Corner, string> = {
    ne: 'nesw-resize', sw: 'nesw-resize',
    nw: 'nwse-resize', se: 'nwse-resize',
  };

  let gEl: SVGGElement;

  let resizeState = $state<{
    pointerId: number;
    /** Hjørnet rett overfor det som dras — står stille. */
    anchor: { x: number; y: number };
    startW: number;
    startH: number;
    startFigs: SketchFigure[];
    minFactor: number;
  } | null>(null);

  function clientToMm(clientX: number, clientY: number): { x: number; y: number } {
    const ctm = gEl.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const pt = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
    return { x: pt.x, y: pt.y };
  }

  function startResize(e: PointerEvent, dir: Corner) {
    if (!bbox || selected.length < 2) return;
    if (store.activeTool !== 'select') return;
    if (e.button !== 0) return;
    e.stopPropagation();

    store.beginDrag();  // én undo-step for hele dra-operasjonen
    resizeState = {
      pointerId: e.pointerId,
      anchor: {
        x: dir.includes('e') ? bbox.minX : bbox.maxX,
        y: dir.includes('n') ? bbox.minY : bbox.maxY,
      },
      startW: Math.max(bbox.w, 0.1),
      startH: Math.max(bbox.h, 0.1),
      startFigs: selected.map(f => ({ ...f, position: { ...f.position } })),
      minFactor: minScaleFactor(selected),
    };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  }

  function moveResize(e: PointerEvent) {
    if (!resizeState) return;
    const { anchor, startW, startH, startFigs, minFactor } = resizeState;
    const mm = clientToMm(e.clientX, e.clientY);

    // Én faktor for begge akser. Vi tar den største av de to, så utvalget alltid
    // rekker ut til pekeren — ellers føles draget tregt på den lange siden.
    const faktor = Math.min(
      MAX_FACTOR,
      Math.max(
        minFactor,
        Math.abs(mm.x - anchor.x) / startW,
        Math.abs(mm.y - anchor.y) / startH,
      ),
    );

    for (const [id, patch] of uniformScalePatches(startFigs, faktor, anchor)) {
      store.updateFigureLive(id, patch);
    }
  }

  function endResize(e: PointerEvent) {
    if (!resizeState) return;
    const target = e.currentTarget as Element;
    if (target.hasPointerCapture(e.pointerId)) target.releasePointerCapture(e.pointerId);
    resizeState = null;
  }
</script>

{#if bbox && selected.length >= 2 && store.activeTool === 'select'}
  <g bind:this={gEl}>
    <!-- Ramme rundt utvalget, så det er tydelig hva håndtakene griper om -->
    <rect
      x={bbox.minX} y={bbox.minY} width={bbox.w} height={bbox.h}
      fill="none" stroke="#f97316" stroke-width={0.2 * hs}
      stroke-dasharray="{1.5 * hs} {1 * hs}"
      pointer-events="none"
    />
    {#each corners as c (c.dir)}
      <g>
        <rect
          x={c.x - (HANDLE_SIZE * hs) / 2} y={c.y - (HANDLE_SIZE * hs) / 2}
          width={HANDLE_SIZE * hs} height={HANDLE_SIZE * hs}
          fill="white" stroke="#f97316" stroke-width={0.3 * hs} rx={0.4 * hs}
          pointer-events="none"
        />
        <rect
          x={c.x - (HIT_SIZE * hs) / 2} y={c.y - (HIT_SIZE * hs) / 2}
          width={HIT_SIZE * hs} height={HIT_SIZE * hs}
          fill="transparent"
          onpointerdown={(e) => startResize(e, c.dir)}
          onpointermove={moveResize}
          onpointerup={endResize}
          onpointercancel={endResize}
          style="cursor: {CURSORS[c.dir]};"
        />
      </g>
    {/each}
  </g>
{/if}
