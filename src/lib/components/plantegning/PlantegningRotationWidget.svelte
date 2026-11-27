<!-- Copyright (C) 2026 Skaperiet (Joachim Haagen Skeie) — SPDX-License-Identifier: AGPL-3.0-only -->
<!--
  Rotasjons-widget som svever over utvalget på lerretet.

  Egenskapspanelet har også en rotasjon, men det ligger langt fra figuren og
  virker bare på én om gangen. Denne står der blikket allerede er, og dreier
  like gjerne flere figurer samtidig.

  Den er HTML og ikke SVG fordi den inneholder en <input type="range">.
  Plasseringen regnes derfor om fra mm til piksler: lerretet er en kvadratisk
  viewBox med preserveAspectRatio="xMidYMid meet", så mm-origo ligger midt i
  svg-flaten og én mm er `pxPerMm` piksler.
-->
<script lang="ts">
  import { getContext } from 'svelte';
  import type { SketchStore } from '$lib/akse/plantegning/SketchStore.svelte';
  import type { SketchFigure } from '$lib/akse/plantegning/sketchTypes';
  import { polygonize } from '$lib/akse/plantegning/polygonize';
  import { normalizeDegrees, ROTATE_STEP_DEG } from '$lib/akse/plantegning/rotateFigures';
  import type { Point } from '$lib/akse/plantegning/scaleFigures';
  import { getAkseConfig } from '$lib/config';
  import { interpolate } from '$lib/texts';

  const config = getAkseConfig();
  const store = getContext<SketchStore>('sketchStore');
  const pxPerMm = getContext<() => number>('pxPerMm');

  /** Luft mellom toppen av utvalget og widgeten (piksler). */
  const GAP_PX = 14;

  let selected = $derived(store.figures.filter(f => store.selectedIds.has(f.id)));
  let single = $derived(selected.length === 1 ? selected[0] : null);

  // Samme bbox som mål-etikettene og hjørnehåndtakene regner ut.
  let bbox = $derived.by(() => {
    if (selected.length === 0) return null;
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
    return { minX, maxX, minY, maxY };
  });

  /** Dreiepunktet for flere figurer: midt i rammen brukeren ser rundt utvalget. */
  let pivot = $derived<Point | null>(
    bbox ? { x: (bbox.minX + bbox.maxX) / 2, y: (bbox.minY + bbox.maxY) / 2 } : null,
  );

  // Lerretets pikselstørrelse. Laget ligger nøyaktig oppå svg-en, så det holder
  // å måle seg selv.
  let lagEl = $state<HTMLDivElement>();
  let lagW = $state(0);
  let lagH = $state(0);
  $effect(() => {
    const el = lagEl;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      lagW = e.contentRect.width;
      lagH = e.contentRect.height;
    });
    ro.observe(el);
    return () => ro.disconnect();
  });

  /** mm → piksler i laget. Y snus: +y er opp i mm, nedover i piksler. */
  function tilPiksler(x: number, y: number): { left: number; top: number } {
    const skala = pxPerMm?.() ?? 0;
    return { left: lagW / 2 + x * skala, top: lagH / 2 - y * skala };
  }

  /** Omtrentlig halv bredde på widgeten — nok til å holde den innenfor kanten. */
  const HALF_W_PX = 100;
  /** Høyden den trenger over utvalget før den må legge seg under i stedet. */
  const HEIGHT_PX = 38;

  let plassering = $derived.by(() => {
    if (!bbox || lagW === 0) return null;
    const midtX = (bbox.minX + bbox.maxX) / 2;
    const over = tilPiksler(midtX, bbox.maxY);
    // Ligger utvalget helt øverst, er det ikke plass over det — da legger
    // widgeten seg under i stedet for å bli klippet bort av lerretkanten.
    const underEl = over.top - GAP_PX - HEIGHT_PX < 0;
    const under = tilPiksler(midtX, bbox.minY);
    return {
      left: Math.min(Math.max(over.left, HALF_W_PX), Math.max(lagW - HALF_W_PX, HALF_W_PX)),
      top: underEl ? under.top + GAP_PX + HEIGHT_PX : over.top - GAP_PX,
    };
  });

  // Widgeten henger over rammen rundt utvalget, og den rammen endrer seg mens
  // figuren dreier — en rotert firkant har en annen aksejustert boks enn en
  // urotert. Uten noe mer ville widgeten flyttet seg under pekeren akkurat
  // mens man dro i den, og slideren ville vært nær umulig å treffe.
  //
  // Så snart pekeren er på widgeten (eller en dragning er i gang), fryses
  // plasseringen. Den finner tilbake til rammen når man forlater den.
  let overWidget = $state(false);
  let drar = $state(false);
  let frosset = $state<{ left: number; top: number } | null>(null);

  function frys() {
    if (!frosset && plassering) frosset = { ...plassering };
  }
  function tin() {
    if (!overWidget && !drar) frosset = null;
  }

  let vistPlassering = $derived(frosset ?? plassering);

  // Én figur: slideren viser figurens egen vinkel, akkurat som feltet i
  // egenskapspanelet. Flere figurer har ingen felles vinkel, så da teller
  // slideren hvor langt utvalget er dreid siden det ble valgt.
  let gruppeVinkel = $state(0);
  let forrigeUtvalg = '';
  $effect(() => {
    const nøkkel = [...store.selectedIds].sort().join(',');
    if (nøkkel !== forrigeUtvalg) {
      forrigeUtvalg = nøkkel;
      gruppeVinkel = 0;
    }
  });

  let verdi = $derived(single ? Math.round(single.rotation) : gruppeVinkel);

  /** Figurene og vinkelen slik de var da dragingen startet. */
  let dragStart: { figures: SketchFigure[]; verdi: number; pivot: Point } | null = null;

  function startDrag() {
    if (!pivot) return;
    drar = true;
    frys();
    store.beginDrag();
    dragStart = {
      figures: selected.map(f => ({ ...f, position: { ...f.position } })),
      verdi,
      pivot,
    };
  }

  function dra(ny: number) {
    if (single) {
      store.updateFigureLive(single.id, { rotation: normalizeDegrees(ny) });
      return;
    }
    if (!dragStart) return;
    gruppeVinkel = ny;
    store.rotateSelectedLive(dragStart.figures, ny - dragStart.verdi, dragStart.pivot);
  }

  function sluttDrag() {
    dragStart = null;
    drar = false;
    tin();
  }

  /** Knappene på hver side: ett fast steg, uavhengig av slideren. */
  function stegDrei(retning: 1 | -1) {
    if (!pivot) return;
    // Uten dette ville knappen flyttet seg vekk fra pekeren etter første
    // klikk, og man kunne ikke trykke to ganger på rad. Bare når det faktisk
    // er en peker inne: ellers ville widgeten blitt stående frosset etter at
    // knappen ble trykket med tastaturet.
    if (overWidget) frys();
    if (single) {
      store.updateFigure(single.id, {
        rotation: normalizeDegrees(single.rotation + retning * ROTATE_STEP_DEG),
      });
      return;
    }
    gruppeVinkel = normalizeDegrees(gruppeVinkel + retning * ROTATE_STEP_DEG);
    store.rotateSelected(retning * ROTATE_STEP_DEG, pivot);
  }

  // Vises bare når noe er valgt og velg-verktøyet er aktivt — ellers ville den
  // ligget i veien mens man tegner.
  let synlig = $derived(selected.length > 0 && store.activeTool === 'select' && !!vistPlassering);
</script>

<div class="lag" bind:this={lagEl}>
  {#if synlig && vistPlassering}
    <div
      class="widget"
      style:left="{vistPlassering.left}px"
      style:top="{vistPlassering.top}px"
      role="group"
      aria-label={config.texts.plantegningRotateWidget}
      onpointerenter={() => { overWidget = true; frys(); }}
      onpointerleave={() => { overWidget = false; tin(); }}
    >
      <button
        type="button"
        onclick={() => stegDrei(1)}
        title={interpolate(config.texts.plantegningRotateStepCCW, { deg: String(ROTATE_STEP_DEG) })}
        aria-label={config.texts.sceneRotateCCW}
      >
        <i class="fa-solid fa-rotate-left" aria-hidden="true"></i>
      </button>

      <input
        type="range"
        min="0"
        max="360"
        step="1"
        value={verdi}
        aria-label={config.texts.plantegningRotateWidget}
        onpointerdown={startDrag}
        onfocus={startDrag}
        oninput={(e) => dra(+e.currentTarget.value)}
        onpointerup={sluttDrag}
        onpointercancel={sluttDrag}
        onblur={sluttDrag}
      />

      <button
        type="button"
        onclick={() => stegDrei(-1)}
        title={interpolate(config.texts.plantegningRotateStepCW, { deg: String(ROTATE_STEP_DEG) })}
        aria-label={config.texts.sceneRotateCW}
      >
        <i class="fa-solid fa-rotate-right" aria-hidden="true"></i>
      </button>

      <span class="verdi">{Math.round(verdi)}°</span>
    </div>
  {/if}
</div>

<style>
  /* Laget dekker lerretet, men slipper all peking gjennom til svg-en under —
     bortsett fra selve widgeten. */
  .lag {
    position: absolute;
    inset: 0;
    pointer-events: none;
    overflow: hidden;
  }
  .widget {
    position: absolute;
    transform: translate(-50%, -100%);
    pointer-events: auto;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 5px 8px;
    background: rgba(255, 255, 255, 0.94);
    backdrop-filter: blur(10px) saturate(1.3);
    -webkit-backdrop-filter: blur(10px) saturate(1.3);
    border: 1px solid var(--border-color, #e2e8f0);
    border-radius: var(--akse-radius-md, 12px);
    box-shadow: var(--akse-shadow-md, 0 2px 6px rgba(15, 23, 42, 0.15));
    font-family: inherit;
    white-space: nowrap;
  }
  .widget button {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: 1px solid var(--border-color, #e2e8f0);
    border-radius: var(--akse-radius-sm, 8px);
    background: var(--card-bg, #fff);
    color: #475569;
    cursor: pointer;
    font-size: 12px;
    font-family: inherit;
    transition: background 0.15s, color 0.15s;
  }
  .widget button:hover {
    background: var(--akse-tint, #eef2ff);
    color: var(--primary-color, #2563eb);
  }
  .widget input[type='range'] {
    width: 108px;
    margin: 0;
    accent-color: #f97316;  /* samme oransje som utvalgsmarkeringen */
    cursor: pointer;
  }
  .verdi {
    min-width: 34px;
    text-align: right;
    font-size: 12px;
    font-weight: 600;
    color: var(--text-primary, #1e293b);
    font-variant-numeric: tabular-nums;
  }
  /* Smalt lerret: slideren krymper før widgeten begynner å stikke utenfor. */
  @media (max-width: 1023px) {
    .widget input[type='range'] { width: 76px; }
  }
</style>
