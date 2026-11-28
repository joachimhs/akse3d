<!-- Copyright (C) 2026 Skaperiet (Joachim Haagen Skeie) — SPDX-License-Identifier: AGPL-3.0-only -->
<!--
  Hurtigtast-oversikt, samme form som Vektor sin: seksjoner med tast-brikke
  til venstre og forklaring til høyre. Listen er bygget av de faktiske
  snarveiene i ShapeLibrary, SceneCanvas, Akse.svelte og PlantegningEditor —
  endrer du en tast der, må den endres her også.

  Teksten gjenbruker eksisterende nøkler der de finnes (figurnavnene,
  Angre/Kopier/Lim inn, plantegning-verktøyene), så panelet og knappene ikke
  kan komme i utakt.
-->
<script lang="ts">
  import { getAkseConfig } from '$lib/config';

  let { onClose }: { onClose: () => void } = $props();

  const config = getAkseConfig();
  const t = config.texts;

  // ⌘ på Mac, Ctrl ellers — samme avgjørelse som resten av snarveiene gjør
  // i koden (de godtar begge, men brikken skal vise den brukeren har).
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  const mod = isMac ? '⌘' : 'Ctrl';

  type Row = { keys: string; desc: string };
  type Section = { title: string; rows: Row[] };

  const sections: Section[] = [
    {
      title: t.shortcutsSectionTools,
      rows: [
        { keys: 'G', desc: t.shapeDrawing },
        { keys: 'L', desc: t.shapeSketch },
        { keys: 'E', desc: t.shapeText },
        { keys: 'K', desc: t.shapeBox },
        { keys: 'S', desc: t.shapeCylinder },
        { keys: 'U', desc: t.shapeSphere },
        { keys: 'J', desc: t.shapeCone },
        { keys: 'P', desc: t.shapePyramid },
        { keys: 'I', desc: t.shapeWedge },
        { keys: 'M', desc: t.shapeTorus },
        { keys: 'A', desc: t.shapeHemisphere },
        { keys: 'O', desc: t.shapeHalfTorus },
        { keys: 'Esc', desc: t.shortcutsCancelPlacement },
      ],
    },
    {
      title: t.shortcutsSectionShape,
      rows: [
        { keys: 'T', desc: t.shortcutsGizmoMove },
        { keys: 'R', desc: t.shortcutsGizmoRotate },
        { keys: 'Y', desc: t.sceneResize },
        { keys: 'H', desc: t.transformToggleSolidHole },
        { keys: t.shortcutsKeyArrows, desc: t.shortcutsNudge },
        { keys: t.shortcutsKeyShiftArrows, desc: t.shortcutsNudgeZ },
        { keys: 'Delete', desc: t.shortcutsDelete },
      ],
    },
    {
      title: t.shortcutsSectionEdit,
      rows: [
        { keys: `${mod}+Z`, desc: t.topbarUndo },
        { keys: `${mod}+Shift+Z`, desc: t.topbarRedo },
        { keys: `${mod}+C`, desc: t.topbarCopy },
        { keys: `${mod}+V`, desc: t.topbarPaste },
        { keys: `${mod}+D`, desc: t.topbarDuplicate },
        { keys: `${mod}+A`, desc: t.shortcutsSelectAll },
        { keys: `${mod}+G`, desc: t.shortcutsGroup },
        { keys: `${mod}+Shift+G`, desc: t.shortcutsUngroup },
      ],
    },
    {
      title: t.shortcutsSectionView,
      rows: [
        { keys: 'F', desc: t.shortcutsViewFit },
        { keys: '0', desc: t.shortcutsViewHome },
        { keys: '1 2 3 4', desc: t.shortcutsViewStandard },
      ],
    },
    {
      title: t.shortcutsSectionMouse,
      rows: [
        { keys: t.shortcutsKeyLeftDrag, desc: t.shortcutsSelectDrag },
        { keys: t.shortcutsKeyDragEmpty, desc: t.shortcutsRubberBand },
        { keys: t.shortcutsKeyShiftClick, desc: t.shortcutsAddToSelection },
        { keys: t.shortcutsKeyDoubleClick, desc: t.shortcutsOpenEditor },
        { keys: t.shortcutsKeyRightDrag, desc: t.shortcutsOrbit },
        { keys: t.shortcutsKeyMiddleDrag, desc: t.shortcutsPan },
        { keys: t.shortcutsKeyScroll, desc: t.shortcutsZoom },
      ],
    },
    {
      title: t.shortcutsSectionMeasure,
      rows: [
        { keys: 'D', desc: t.shortcutsMeasureToggle },
        { keys: 'Esc', desc: t.shortcutsMeasureClear },
        { keys: t.shortcutsKeyAlt, desc: t.shortcutsSnapOff },
      ],
    },
    {
      title: t.shortcutsSectionDrawing,
      rows: [
        { keys: 'T', desc: t.scribbleDraw },
        { keys: 'V', desc: t.scribbleErase },
        { keys: `${mod}+Z`, desc: t.topbarUndo },
        { keys: `${mod}+Shift+Z`, desc: t.topbarRedo },
      ],
    },
    {
      title: t.shortcutsSectionBlueprint,
      rows: [
        { keys: 'V', desc: t.plantegningSelectTool },
        { keys: 'R', desc: t.plantegningRectangle },
        { keys: 'O', desc: t.plantegningRoundedRect },
        { keys: 'S', desc: t.plantegningCircle },
        { keys: 'E', desc: t.plantegningEllipse },
        { keys: 'T', desc: t.plantegningTriangle },
        { keys: 'P', desc: t.plantegningPolygon },
        { keys: 'H', desc: t.transformToggleSolidHole },
        { keys: `${mod}+A`, desc: t.shortcutsSelectAll },
        { keys: t.shortcutsKeyArrows, desc: t.shortcutsNudgeBlueprint },
      ],
    },
  ];

  function onKeydown(e: KeyboardEvent) {
    // Akse.svelte sin globale handler trekker seg når en .modal-backdrop finnes,
    // så både Esc og ? må håndteres her inne.
    if (e.key === 'Escape' || e.key === '?') {
      e.preventDefault();
      onClose();
    }
  }
</script>

<svelte:window onkeydown={onKeydown} />

<div class="modal-backdrop" onclick={onClose} role="presentation">
  <div
    class="modal"
    onclick={(e) => e.stopPropagation()}
    role="dialog"
    aria-modal="true"
    aria-label={t.shortcutsTitle}
  >
    <div class="modal-header">
      <h2><i class="fa-solid fa-keyboard" aria-hidden="true"></i> {t.shortcutsTitle}</h2>
      <button type="button" class="close" onclick={onClose} aria-label={t.commonClose} title={t.commonClose}>
        <i class="fa-solid fa-xmark"></i>
      </button>
    </div>
    <div class="modal-body">
      {#each sections as section (section.title)}
        <section class="group">
          <h3>{section.title}</h3>
          {#each section.rows as row (row.keys + row.desc)}
            <div class="row">
              <kbd>{row.keys}</kbd>
              <span class="desc">{row.desc}</span>
            </div>
          {/each}
        </section>
      {/each}
    </div>
  </div>
</div>

<style>
  .modal-backdrop {
    position: fixed; inset: 0; background: rgba(15, 23, 42, 0.45);
    backdrop-filter: blur(4px);
    -webkit-backdrop-filter: blur(4px);
    display: flex; align-items: center; justify-content: center; z-index: 120;
  }
  .modal {
    background: var(--card-bg, white);
    border-radius: var(--akse-radius-xl, 20px);
    width: min(860px, 94vw);
    max-height: 86vh;
    display: flex; flex-direction: column; overflow: hidden;
    box-shadow: var(--akse-shadow-lg, 0 24px 64px rgba(15, 23, 42, 0.25));
  }
  .modal-header {
    display: flex; align-items: center; justify-content: space-between;
    padding: 14px 20px; border-bottom: 1px solid var(--border-color, #e3e8f0);
  }
  .modal-header h2 {
    margin: 0; font-size: 17px; font-weight: 700;
    display: flex; align-items: center; gap: 10px;
    color: var(--text-primary, #1e293b);
  }
  .modal-header h2 i { color: var(--primary-color, #2563eb); font-size: 15px; }
  .close {
    display: flex; align-items: center; justify-content: center;
    width: 32px; height: 32px;
    background: var(--card-bg, white); border: 1px solid var(--border-color, #e3e8f0);
    border-radius: 50%;
    font-size: 14px; color: var(--text-secondary, #64748b);
    cursor: pointer; padding: 0; font-family: inherit;
    transition: background 0.15s, color 0.15s;
  }
  .close:hover { background: #f3f4f6; color: var(--text-primary, #1e293b); }
  .modal-body {
    padding: 16px 20px 20px;
    overflow-y: auto;
    /* Flere kolonner når det er plass: listen er ~45 rader, og i én kolonne
       må man scrolle gjennom hele. Tre kolonner får alt på skjermen selv på
       1280×800. */
    columns: 3;
    column-gap: 28px;
  }
  .group {
    break-inside: avoid;
    margin-bottom: 16px;
  }
  .group h3 {
    margin: 0 0 6px; font-size: 11px; font-weight: 700;
    color: var(--text-secondary, #6b7280);
    text-transform: uppercase; letter-spacing: 0.07em;
  }
  .row {
    display: flex; align-items: baseline; gap: 10px;
    padding: 3px 0;
  }
  kbd {
    flex: 0 0 auto;
    min-width: 62px; text-align: center;
    font-family: inherit; font-size: 11px; font-weight: 600;
    color: var(--text-primary, #1e293b);
    background: var(--bg-secondary, #f1f5f9);
    border: 1px solid var(--border-color, #e2e8f0);
    border-radius: 4px;
    padding: 2px 7px;
    white-space: nowrap;
  }
  .desc {
    font-size: 13px; color: var(--text-primary, #1e293b);
    line-height: 1.35;
  }
  @media (max-width: 1023px) {
    .modal-body { columns: 2; }
  }
  @media (max-width: 679px) {
    .modal-body { columns: 1; }
  }
  /* Lav skjermhøyde: samme tetthet som resten av Akse bruker der. */
  @media (max-height: 900px) {
    .modal-header { padding: 9px 16px; }
    .modal-header h2 { font-size: 15px; }
    .modal-body { padding: 12px 16px 16px; }
    .group { margin-bottom: 12px; }
    .row { padding: 1px 0; }
    .desc { font-size: 12px; }
  }
</style>
