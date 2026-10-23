<!-- Copyright (C) 2026 Skaperiet (Joachim Haagen Skeie) — SPDX-License-Identifier: AGPL-3.0-only -->
<!-- src/lib/components/ViewControls.svelte -->
<!--
  Flytende navigasjons-widget nede til venstre i scenen (samme idé som
  Tinkercads view-widget):

  • Kula øverst roterer hele scenen. Dra i den med mus eller finger — dragningen
    fanges med pointer capture, så den kan fortsette utenfor widgeten. Med fokus
    på kula roterer piltastene 15° per trykk.
  • Styrekorset under flytter kameraet til venstre/høyre/opp/ned. Pilene kan
    klikkes (48 px) eller holdes inne for jevn bevegelse, og midtfeltet kan dras
    fritt i alle retninger.

  Komponenten gjør ingen three.js-matte selv: den oversetter gester til
  onOrbit/onPan-kall, og SceneCanvas flytter kameraet.
-->
<script lang="ts">
  import { onDestroy } from 'svelte';
  import { getAkseConfig } from '$lib/config';
  import type { AkseTexts } from '$lib/texts';

  let {
    onOrbit,
    onPan,
    bottomInset = 0,
  }: {
    /**
     * Rotasjon rundt kameraets mål, i radianer. Fortegnene følger
     * OrbitControls, slik at kula føles som å dra i selve scenen:
     * positiv azimut = som å dra mot høyre, positiv polar = som å dra nedover.
     */
    onOrbit: (deltaAzimuth: number, deltaPolar: number) => void;
    /** Panorering i skjermpiksler: +x flytter kameraet mot høyre, +y oppover. */
    onPan: (dx: number, dy: number) => void;
    /**
     * Antall piksler av scenens bunn som er klippet bort av viewporten eller en
     * host-forelder. Widgeten løftes tilsvarende, så den holder seg synlig når
     * Akse er embeddet i en side som er høyere enn skjermen.
     */
    bottomInset?: number;
  } = $props();

  const config = getAkseConfig();

  // ~0,6° per piksel: en dragning tvers over kula (≈88 px) svarer til ca. 55°.
  const ORBIT_RAD_PER_PX = 0.0105;
  // Piltast-trykk på kula.
  const ORBIT_KEY_STEP = Math.PI / 12;  // 15°
  // Ett trykk på en panoreringspil, i piksler.
  const PAN_CLICK_PX = 48;
  // Panorering per frame mens pilen holdes inne (≈180 px/s).
  const PAN_HOLD_PX = 3;
  // Hvor lenge pilen må holdes før den begynner å gjenta seg.
  const HOLD_DELAY_MS = 300;

  type PanDir = {
    x: -1 | 0 | 1;
    y: -1 | 0 | 1;
    icon: string;
    cls: string;
    textKey: keyof AkseTexts;
  };

  const PAN_DIRS: PanDir[] = [
    { x: 0, y: 1, icon: 'fa-chevron-up', cls: 'pad-up', textKey: 'sceneViewPanUp' },
    { x: -1, y: 0, icon: 'fa-chevron-left', cls: 'pad-left', textKey: 'sceneViewPanLeft' },
    { x: 1, y: 0, icon: 'fa-chevron-right', cls: 'pad-right', textKey: 'sceneViewPanRight' },
    { x: 0, y: -1, icon: 'fa-chevron-down', cls: 'pad-down', textKey: 'sceneViewPanDown' },
  ];

  // ── Dragning (kula + midtfeltet i styrekorset) ─────────────────────────────
  // Bare én peker av gangen: en ekstra finger på widgeten skal ikke hakke
  // visningen frem og tilbake mellom to bevegelser.
  let dragKind: 'orbit' | 'pan' | null = null;
  let dragPointerId: number | null = null;
  let orbitDragging = $state(false);
  let panDragging = $state(false);
  let lastX = 0;
  let lastY = 0;

  function startDrag(e: PointerEvent, kind: 'orbit' | 'pan') {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (dragPointerId !== null) return;
    dragKind = kind;
    dragPointerId = e.pointerId;
    lastX = e.clientX;
    lastY = e.clientY;
    if (kind === 'orbit') orbitDragging = true;
    else panDragging = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }

  function moveDrag(e: PointerEvent) {
    if (!dragKind || e.pointerId !== dragPointerId) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    if (dragKind === 'orbit') onOrbit(dx * ORBIT_RAD_PER_PX, dy * ORBIT_RAD_PER_PX);
    else onPan(dx, -dy);  // skjermens y peker nedover, kameraets oppover
  }

  function endDrag(e: PointerEvent) {
    if (e.pointerId !== dragPointerId) return;
    dragKind = null;
    dragPointerId = null;
    orbitDragging = false;
    panDragging = false;
  }

  // ── Trykk-og-hold på panoreringspilene ─────────────────────────────────────
  let holdTimer: ReturnType<typeof setTimeout> | null = null;
  let holdRaf: number | null = null;
  let holdPointerId: number | null = null;

  function startHold(step: () => void) {
    stopHold();
    holdTimer = setTimeout(() => {
      holdTimer = null;
      const tick = () => {
        step();
        holdRaf = requestAnimationFrame(tick);
      };
      holdRaf = requestAnimationFrame(tick);
    }, HOLD_DELAY_MS);
  }

  function stopHold() {
    holdPointerId = null;
    if (holdTimer !== null) {
      clearTimeout(holdTimer);
      holdTimer = null;
    }
    if (holdRaf !== null) {
      cancelAnimationFrame(holdRaf);
      holdRaf = null;
    }
  }

  function arrowPointerDown(e: PointerEvent, dir: PanDir) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (holdPointerId !== null) return;  // én pil av gangen
    onPan(dir.x * PAN_CLICK_PX, dir.y * PAN_CLICK_PX);
    startHold(() => onPan(dir.x * PAN_HOLD_PX, dir.y * PAN_HOLD_PX));
    holdPointerId = e.pointerId;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }

  function arrowPointerUp(e: PointerEvent) {
    if (holdPointerId !== null && e.pointerId !== holdPointerId) return;
    stopHold();
  }

  // Pilene gjør steget i pointerdown, så trykk-og-hold kan gjenta det. Et click
  // fra tastaturet (Enter/mellomrom) har detail === 0 og er det eneste som skal
  // utløse et steg her — mus og touch fikk sitt i pointerdown.
  function arrowClick(e: MouseEvent, dir: PanDir) {
    if (e.detail !== 0) return;
    onPan(dir.x * PAN_CLICK_PX, dir.y * PAN_CLICK_PX);
  }

  // ── Tastatur ───────────────────────────────────────────────────────────────
  const ARROW_KEYS: Record<string, [number, number]> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, 1],
    ArrowDown: [0, -1],
  };

  function orbitKeyDown(e: KeyboardEvent) {
    const dir = ARROW_KEYS[e.key];
    if (!dir) return;
    e.preventDefault();
    // SceneCanvas lytter på piltaster i window for å flytte valgt figur —
    // med fokus i widgeten er det visningen som skal flyttes.
    e.stopPropagation();
    onOrbit(dir[0] * ORBIT_KEY_STEP, -dir[1] * ORBIT_KEY_STEP);
  }

  function panKeyDown(e: KeyboardEvent) {
    const dir = ARROW_KEYS[e.key];
    if (!dir) return;
    e.preventDefault();
    e.stopPropagation();
    onPan(dir[0] * PAN_CLICK_PX, dir[1] * PAN_CLICK_PX);
  }

  onDestroy(stopHold);
</script>

<div
  class="view-controls"
  style="--akse-view-inset: {bottomInset}px"
  role="group"
  aria-label={config.texts.sceneViewNavAria}
>
  <button
    type="button"
    class="orbit-ball"
    class:dragging={orbitDragging}
    title={config.texts.sceneViewOrbitTooltip}
    aria-label={config.texts.sceneViewOrbitAria}
    onpointerdown={(e) => startDrag(e, 'orbit')}
    onpointermove={moveDrag}
    onpointerup={endDrag}
    onpointercancel={endDrag}
    onlostpointercapture={endDrag}
    onkeydown={orbitKeyDown}
  >
    <svg class="orbit-art" viewBox="0 0 64 64" aria-hidden="true">
      <circle class="ball" cx="32" cy="32" r="18" />
      <ellipse class="meridian" cx="32" cy="32" rx="18" ry="7.5" />
      <ellipse class="meridian" cx="32" cy="32" rx="7.5" ry="18" />
      <g class="drag-hint">
        <path d="M 28 10 L 32 6 L 36 10" />
        <path d="M 28 54 L 32 58 L 36 54" />
        <path d="M 10 28 L 6 32 L 10 36" />
        <path d="M 54 28 L 58 32 L 54 36" />
      </g>
    </svg>
  </button>

  <div class="pad-divider"></div>

  <div class="pan-pad" role="group" aria-label={config.texts.sceneViewPanAria}>
    {#each PAN_DIRS as dir}
      <button
        type="button"
        class="pad-btn {dir.cls}"
        title={config.texts[dir.textKey]}
        aria-label={config.texts[dir.textKey]}
        onpointerdown={(e) => arrowPointerDown(e, dir)}
        onpointerup={arrowPointerUp}
        onpointercancel={arrowPointerUp}
        onlostpointercapture={arrowPointerUp}
        onclick={(e) => arrowClick(e, dir)}
        onkeydown={panKeyDown}
      >
        <i class="fa-solid {dir.icon}" aria-hidden="true"></i>
      </button>
    {/each}

    <button
      type="button"
      class="pad-btn pad-center"
      class:dragging={panDragging}
      title={config.texts.sceneViewPanDragTooltip}
      aria-label={config.texts.sceneViewPanDragAria}
      onpointerdown={(e) => startDrag(e, 'pan')}
      onpointermove={moveDrag}
      onpointerup={endDrag}
      onpointercancel={endDrag}
      onlostpointercapture={endDrag}
      onkeydown={panKeyDown}
    >
      <i class="fa-solid fa-up-down-left-right" aria-hidden="true"></i>
    </button>
  </div>
</div>

<style>
  /* Samme «glass»-uttrykk som de andre flytende panelene over scenen. */
  .view-controls {
    position: absolute;
    left: 12px;
    /* --akse-view-inset: piksler av scenens bunn som ikke er synlige (settes
       av SceneCanvas; 0 når hele scenen er innenfor skjermen). */
    bottom: calc(12px + var(--akse-view-inset, 0px));
    z-index: 5;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding: 8px;
    background: rgba(255, 255, 255, 0.82);
    backdrop-filter: blur(12px) saturate(1.4);
    -webkit-backdrop-filter: blur(12px) saturate(1.4);
    border: 1px solid rgba(15, 23, 42, 0.1);
    border-radius: var(--akse-radius-md, 12px);
    box-shadow: var(--akse-shadow-md, 0 2px 6px rgba(0, 0, 0, 0.15));
    user-select: none;
    -webkit-user-select: none;
    touch-action: none;  /* dragning skal ikke bli sideskroll/zoom på touch */
  }

  /* ── Rotasjonskula ──────────────────────────────────────────────────────── */
  .orbit-ball {
    width: 88px;
    height: 88px;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: radial-gradient(
      circle at 32% 28%,
      rgba(255, 255, 255, 0.95),
      var(--akse-tint, #e8f0fe) 72%
    );
    cursor: grab;
    display: block;
    transition: box-shadow 0.15s;
  }
  .orbit-ball:hover {
    box-shadow: 0 0 0 3px var(--akse-ring, rgba(37, 99, 235, 0.22));
  }
  .orbit-ball:focus-visible {
    outline: 2px solid var(--primary-color, #2563eb);
    outline-offset: 2px;
  }
  .orbit-ball.dragging {
    cursor: grabbing;
    box-shadow: 0 0 0 3px var(--akse-ring, rgba(37, 99, 235, 0.3));
  }
  .orbit-art {
    width: 100%;
    height: 100%;
    display: block;
    fill: none;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .ball {
    fill: rgba(255, 255, 255, 0.55);
    stroke: #64748b;
    stroke-width: 1.6;
  }
  .meridian {
    stroke: rgba(100, 116, 139, 0.55);
    stroke-width: 1.2;
  }
  /* Små piler rundt kula: forteller at den kan dras i alle retninger. */
  .drag-hint {
    stroke: #94a3b8;
    stroke-width: 2.2;
  }
  .orbit-ball:hover .drag-hint,
  .orbit-ball.dragging .drag-hint {
    stroke: var(--primary-color, #2563eb);
  }
  .orbit-ball.dragging .ball {
    stroke: var(--primary-color, #2563eb);
  }

  .pad-divider {
    width: 60px;
    height: 1px;
    background: rgba(15, 23, 42, 0.12);
  }

  /* ── Styrekors for panorering ───────────────────────────────────────────── */
  .pan-pad {
    display: grid;
    grid-template-columns: repeat(3, 28px);
    grid-template-rows: repeat(3, 28px);
  }
  .pad-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: none;
    background: transparent;
    border-radius: var(--akse-radius-sm, 8px);
    color: #475569;
    cursor: pointer;
    font-size: 13px;
    line-height: 1;
    transition: background 0.15s, color 0.15s, transform 0.1s;
  }
  .pad-btn:hover {
    background: var(--akse-tint, #e8f0fe);
    color: var(--primary-color, #2563eb);
  }
  .pad-btn:active {
    transform: scale(0.92);
  }
  .pad-btn:focus-visible {
    outline: 2px solid var(--primary-color, #2563eb);
    outline-offset: -2px;
  }
  .pad-up { grid-area: 1 / 2; }
  .pad-left { grid-area: 2 / 1; }
  .pad-center { grid-area: 2 / 2; }
  .pad-right { grid-area: 2 / 3; }
  .pad-down { grid-area: 3 / 2; }
  .pad-center {
    color: #94a3b8;
    cursor: grab;
    font-size: 12px;
  }
  .pad-center.dragging {
    cursor: grabbing;
    background: var(--akse-tint-strong, #dbe7fb);
    color: var(--primary-color, #2563eb);
    transform: none;
  }

  /* Små skjermer: samme widget, mindre plass av scenen. */
  @media (max-width: 600px), (max-height: 560px) {
    .view-controls {
      left: 8px;
      bottom: calc(8px + var(--akse-view-inset, 0px));
      padding: 6px;
      gap: 4px;
    }
    .orbit-ball {
      width: 64px;
      height: 64px;
    }
    .pan-pad {
      grid-template-columns: repeat(3, 24px);
      grid-template-rows: repeat(3, 24px);
    }
    .pad-divider {
      width: 44px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .orbit-ball,
    .pad-btn {
      transition: none;
    }
  }
</style>
