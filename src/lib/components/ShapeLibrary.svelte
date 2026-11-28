<!-- Copyright (C) 2026 Skaperiet (Joachim Haagen Skeie) — SPDX-License-Identifier: AGPL-3.0-only -->
<!-- src/lib/components/akse/ShapeLibrary.svelte -->
<script lang="ts">
  import { getContext } from 'svelte';
  import { ProjectStore, STORE_CONTEXT_KEY } from '$lib/akse/ProjectStore.svelte';
  import type { ShapeKind } from '$lib/models';
  import ScribbleEditor from './ScribbleEditor.svelte';
  import PlantegningEditor from './plantegning/PlantegningEditor.svelte';
  import type { SketchData } from '$lib/akse/plantegning/sketchTypes';
  import { DEFAULT_EXTRUDE_HEIGHT_MM } from '$lib/akse/plantegning/sketchTypes';
  import { parseStl } from '$lib/akse/stlImport';
  import { parseSvg, MAX_SVG_POINTS } from '$lib/akse/svgImport';
  import { DEFAULT_SCRIBBLE_STROKE_MM } from '$lib/akse/scribbleGeometry';
  import { getAkseConfig } from '$lib/config';
  import { interpolate, type AkseTexts } from '$lib/texts';

  const store = getContext<ProjectStore>(STORE_CONTEXT_KEY);
  const config = getAkseConfig();

  // Tegneverktøyene bruker FontAwesome; grunnfigurene bruker inline-SVG-er
  // (samme ikoner som på landingssiden) med tre fylltoner styrt via CSS.
  type Figure = {
    kind: ShapeKind;
    labelKey: keyof AkseTexts;
    icon?: string;        // FontAwesome class (uten "fa-solid")
    iconStyle?: string;   // ekstra inline-stil (rotasjon osv.)
    svg?: string;         // inline-SVG-innhold (viewBox 0 0 64 64)
    hotkey?: string;      // tastatursnarvei (stor bokstav); vises som brikke på knappen
  };

  // T er reservert av scene-snarveiene, så ingen av disse kan få forbokstaven
  // sin. Tasten vises som egen brikke på knappen — samme form som i
  // Plantegning og i visnings-menyen — så den trenger ikke finnes i selve
  // ordet, og fungerer likt på norsk og engelsk.
  const drawingTools: Figure[] = [
    { kind: 'scribble', labelKey: 'shapeDrawing', icon: 'fa-pencil',            hotkey: 'G' },
    { kind: 'sketch',   labelKey: 'shapeSketch',  icon: 'fa-drafting-compass',  hotkey: 'L' },
    { kind: 'text',     labelKey: 'shapeText',    icon: 'fa-font',              hotkey: 'E' },
  ];

  // Fylltoner: f-mid = hovedflate, f-light = topp/lysflate, f-dark = skyggeflate.
  // Fargene settes i CSS (via :global siden innholdet injiseres med {@html}).
  const shapeSvgs: Record<string, string> = {
    box: '<path class="f-mid" d="M32 8 54 19v22L32 52 10 41V19z"/><path class="f-light" d="M32 8 54 19 32 30 10 19z"/><path class="f-dark" d="M32 30v22L10 41V19z"/>',
    cylinder: '<rect class="f-mid" x="16" y="16" width="32" height="32"/><ellipse class="f-dark" cx="32" cy="48" rx="16" ry="7"/><ellipse class="f-light" cx="32" cy="16" rx="16" ry="7"/>',
    sphere: '<circle class="f-mid" cx="32" cy="32" r="22"/><ellipse class="f-light" cx="25" cy="25" rx="8" ry="5" transform="rotate(-30 25 25)"/>',
    cone: '<path class="f-mid" d="M32 8 50 48H14z"/><ellipse class="f-dark" cx="32" cy="48" rx="18" ry="7"/>',
    pyramid: '<path class="f-mid" d="M32 8 54 48H10z"/><path class="f-dark" d="M32 8 54 48 32 42z"/>',
    wedge: '<path class="f-mid" d="M10 50V22l44 28z"/><path class="f-dark" d="M10 50h44L10 22z" opacity=".45"/>',
    torus: '<path class="f-mid" fill-rule="evenodd" d="M32 10a22 22 0 1 0 0 44 22 22 0 0 0 0-44Zm0 13a9 9 0 1 1 0 18 9 9 0 0 1 0-18Z"/>',
    // Halvkule: kuppel med flat bunnstrek.
    hemisphere: '<path class="f-mid" d="M8 44a24 24 0 0 1 48 0z"/><path class="f-light" d="M20 30a14 10 0 0 1 14-8 24 24 0 0 0-14 8z"/><rect class="f-dark" x="8" y="44" width="48" height="6" rx="3"/>',
    // Flat smultring: ring sett på skrå, med flat bunn.
    halfTorus: '<path class="f-mid" d="M32 18c13 0 24 6 24 14v6c0 2-11 6-24 6S8 40 8 38v-6c0-8 11-14 24-14Zm0 10c-6 0-10 2-10 4s4 4 10 4 10-2 10-4-4-4-10-4Z"/><ellipse class="f-light" cx="32" cy="32" rx="24" ry="13" opacity=".35"/><rect class="f-dark" x="8" y="38" width="48" height="6" rx="3"/>',
  };

  // Hotkeys: forbokstavene kolliderer (Kube/Kule/Kjegle/Kile,
  // Sylinder/Smultring), så hver figur har fått en distinkt bokstav.
  // Opptatt ellers: T og R av scene-snarveiene (flytt/roter gizmo), H av
  // solid/hull, F og 0–4 av visningene, D av måleverktøyet, og G/L/E av
  // tegneverktøyene over.
  const primitives: Figure[] = [
    { kind: 'box',      labelKey: 'shapeBox',      svg: shapeSvgs.box,      hotkey: 'K' },
    { kind: 'cylinder', labelKey: 'shapeCylinder',  svg: shapeSvgs.cylinder, hotkey: 'S' },
    { kind: 'sphere',   labelKey: 'shapeSphere',    svg: shapeSvgs.sphere,   hotkey: 'U' },
    { kind: 'cone',     labelKey: 'shapeCone',      svg: shapeSvgs.cone,     hotkey: 'J' },
    { kind: 'pyramid',  labelKey: 'shapePyramid',   svg: shapeSvgs.pyramid,  hotkey: 'P' },
    { kind: 'wedge',    labelKey: 'shapeWedge',     svg: shapeSvgs.wedge,    hotkey: 'I' },
    { kind: 'torus',    labelKey: 'shapeTorus',     svg: shapeSvgs.torus,    hotkey: 'M' },
    { kind: 'hemisphere', labelKey: 'shapeHemisphere', svg: shapeSvgs.hemisphere, hotkey: 'A' },
    { kind: 'halfTorus',  labelKey: 'shapeHalfTorus',  svg: shapeSvgs.halfTorus,  hotkey: 'O' },
  ];

  function handleHotkey(e: KeyboardEvent) {
    if (store.readOnly) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (showScribbleEditor || showPlantegningEditor) return;
    // Leser man hurtigtast-panelet, skal ikke tastene man prøver legge igjen
    // figurer i plasser-modus bak modalen.
    if (store.shortcutsOpen) return;
    const t = e.target as HTMLElement | null;
    if (
      t instanceof HTMLInputElement ||
      t instanceof HTMLTextAreaElement ||
      (t && t.isContentEditable)
    ) return;
    const tast = e.key.toUpperCase();
    const fig =
      drawingTools.find((f) => f.hotkey === tast) ??
      primitives.find((f) => f.hotkey === tast);
    if (!fig) return;
    e.preventDefault();
    add(fig.kind);  // samme som klikk: toggler place-mode for figuren
  }

  let showScribbleEditor = $state(false);
  let scribbleEditingId = $state<string | null>(null);
  let scribbleInitial = $state<{ paths: number[][]; fill: boolean; stroke: number } | null>(null);
  let showPlantegningEditor = $state(false);
  let plantegningInitialData = $state<SketchData | null>(null);
  let plantegningEditingId = $state<string | null>(null);

  // Guideboblen flytter seg unna modalens knapper når en editor er åpen.
  $effect(() => {
    store.editorModalOpen = showScribbleEditor || showPlantegningEditor;
  });

  function add(kind: ShapeKind) {
    if (store.readOnly) return;
    if (kind === 'scribble') {
      scribbleEditingId = null;
      scribbleInitial = null;
      showScribbleEditor = true;
      return;
    }
    if (kind === 'sketch') {
      plantegningInitialData = {
        figures: [],
        extrudeHeight: DEFAULT_EXTRUDE_HEIGHT_MM,
      };
      plantegningEditingId = null;
      showPlantegningEditor = true;
      return;
    }
    if (store.pendingShapeKind === kind) {
      store.setPendingShape(null);
    } else {
      store.setPendingShape(kind);
    }
  }

  function handleScribbleCommit(paths: number[][], fill: boolean, strokeMm: number) {
    if (scribbleEditingId) {
      store.updateScribbleShape(scribbleEditingId, paths, fill, strokeMm);
    } else {
      store.addScribbleShape(paths, fill, strokeMm);
    }
    showScribbleEditor = false;
    scribbleEditingId = null;
    scribbleInitial = null;
  }

  function handlePlantegningCommit(data: SketchData) {
    if (plantegningEditingId) {
      store.updateSketchShape(plantegningEditingId, data);
    } else {
      store.addSketchShape(data);
    }
    showPlantegningEditor = false;
    plantegningInitialData = null;
    plantegningEditingId = null;
  }

  let stlInput: HTMLInputElement;

  // Trekant-antall der CSG og visning begynner å hakke merkbart
  const STL_TRIANGLE_WARN_LIMIT = 100_000;

  const fmtCount = (n: number) => Math.round(n).toLocaleString('nb-NO');

  async function handleStlFile(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';  // tillat re-import av samme fil
    if (!file || store.readOnly) return;
    try {
      const buffer = await file.arrayBuffer();
      const parsed = parseStl(buffer);
      if (parsed.triangleCount === 0) {
        alert(config.texts.shapeStlNoTriangles);
        return;
      }
      // Hard grense satt av host (lagringshensyn — meshen lagres i prosjekt-JSON-en)
      if (parsed.triangleCount > config.maxStlTriangles) {
        alert(
          interpolate(config.texts.shapeStlTooMany, {
            count: fmtCount(parsed.triangleCount),
            limit: fmtCount(config.maxStlTriangles),
          }),
        );
        return;
      }
      if (
        parsed.triangleCount > STL_TRIANGLE_WARN_LIMIT &&
        !confirm(
          interpolate(config.texts.shapeStlWarningSlowdown, {
            count: fmtCount(parsed.triangleCount),
          }),
        )
      ) {
        return;
      }
      store.addStlShape(parsed, file.name.replace(/\.stl$/i, ''));
    } catch (err) {
      console.error('STL-import feilet:', err);
      alert(config.texts.shapeStlInvalid);
    }
  }

  let svgInput: HTMLInputElement;

  /**
   * SVG-import: tegningen blir en vanlig «tegning»-figur, altså samme format
   * som tegneverktøyet lager. Dermed kan den redigeres videre der, og den går
   * gjennom CSG og STL-eksporten som alt annet.
   */
  async function handleSvgFile(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';  // tillat re-import av samme fil
    if (!file || store.readOnly) return;
    try {
      const result = parseSvg(await file.text());
      if (result.paths.length === 0) {
        alert(config.texts.shapeSvgNoPaths);
        return;
      }
      if (result.pointCount > MAX_SVG_POINTS) {
        alert(
          interpolate(config.texts.shapeSvgTooComplex, {
            count: fmtCount(result.pointCount),
            limit: fmtCount(MAX_SVG_POINTS),
          }),
        );
        return;
      }
      // En logo eller silhuett skal normalt fylles; strektegninger skal ikke.
      // Valget kan gjøres om igjen senere via «Rediger tegning».
      const fill = confirm(config.texts.shapeSvgFillQuestion);
      store.addScribbleShape(result.paths, fill);
    } catch (err) {
      console.error('SVG-import feilet:', err);
      alert(config.texts.shapeSvgInvalid);
    }
  }

  // Observer store.editingScribbleId og åpne tegne-editoren når den settes.
  $effect(() => {
    const id = store.editingScribbleId;
    if (!id) return;
    const shape = store.project.shapes.find(s => s.id === id);
    if (!shape || shape.kind !== 'scribble') {
      store.editingScribbleId = null;
      return;
    }
    scribbleInitial = {
      paths: (shape.paths ?? (shape.points ? [shape.points] : [])).map(p => [...p]),
      fill: shape.scribbleFill ?? false,
      stroke: shape.scribbleStroke ?? DEFAULT_SCRIBBLE_STROKE_MM,
    };
    scribbleEditingId = id;
    showScribbleEditor = true;
    store.editingScribbleId = null;
  });

  // Observer store.editingSketchId og åpne editor når den settes.
  $effect(() => {
    const id = store.editingSketchId;
    if (!id) return;
    const shape = store.project.shapes.find(s => s.id === id);
    if (!shape || !shape.sketchData) {
      store.editingSketchId = null;
      return;
    }
    plantegningInitialData = shape.sketchData;
    plantegningEditingId = id;
    showPlantegningEditor = true;
    // Clear flagget — modalen er åpen nå
    store.editingSketchId = null;
  });
</script>

<svelte:window onkeydown={handleHotkey} />

<div class="shape-library">
  <h3 class="property-label">{config.texts.shapeDrawingToolsHeading}</h3>
  <div class="figure-grid">
    {#each drawingTools as fig (fig.kind)}
      <button
        type="button"
        class="figure-btn"
        class:active={store.pendingShapeKind === fig.kind}
        onclick={() => add(fig.kind)}
        disabled={store.readOnly}
        title={fig.hotkey ? interpolate(config.texts.shapeWithHotkey, { label: config.texts[fig.labelKey], hotkey: fig.hotkey }) : config.texts[fig.labelKey]}
      >
        {#if fig.hotkey}<kbd class="hotkey">{fig.hotkey}</kbd>{/if}
        {#if fig.svg}
          <svg class="icon shape-icon" viewBox="0 0 64 64" aria-hidden="true">{@html fig.svg}</svg>
        {:else if fig.icon}
          <i class="fa-solid {fig.icon} icon" style={fig.iconStyle ?? ''}></i>
        {/if}
        <span class="label">{config.texts[fig.labelKey]}</span>
      </button>
    {/each}
  </div>

  <h3 class="property-label">{config.texts.shapePrimitivesHeading}</h3>
  <div class="figure-grid">
    {#each primitives as fig (fig.kind)}
      <button
        type="button"
        class="figure-btn"
        class:active={store.pendingShapeKind === fig.kind}
        onclick={() => add(fig.kind)}
        disabled={store.readOnly}
        title={fig.hotkey ? interpolate(config.texts.shapeWithHotkey, { label: config.texts[fig.labelKey], hotkey: fig.hotkey }) : config.texts[fig.labelKey]}
      >
        {#if fig.hotkey}<kbd class="hotkey">{fig.hotkey}</kbd>{/if}
        {#if fig.svg}
          <svg class="icon shape-icon" viewBox="0 0 64 64" aria-hidden="true">{@html fig.svg}</svg>
        {:else if fig.icon}
          <i class="fa-solid {fig.icon} icon" style={fig.iconStyle ?? ''}></i>
        {/if}
        <span class="label">{config.texts[fig.labelKey]}</span>
      </button>
    {/each}
  </div>

  <h3 class="property-label">{config.texts.shapeImportHeading}</h3>
  <div class="figure-grid">
    <button
      type="button"
      class="figure-btn"
      onclick={() => stlInput.click()}
      disabled={store.readOnly}
      title={config.texts.shapeImportStlTitle}
    >
      <i class="fa-solid fa-file-import icon"></i>
      <span class="label">{config.texts.shapeImportStlLabel}</span>
    </button>
    <button
      type="button"
      class="figure-btn"
      onclick={() => svgInput.click()}
      disabled={store.readOnly}
      title={config.texts.shapeImportSvgTitle}
    >
      <i class="fa-solid fa-bezier-curve icon"></i>
      <span class="label">{config.texts.shapeImportSvgLabel}</span>
    </button>
  </div>
  <input
    type="file"
    accept=".stl,model/stl"
    bind:this={stlInput}
    onchange={handleStlFile}
    style="display: none;"
  />
  <input
    type="file"
    accept=".svg,image/svg+xml"
    bind:this={svgInput}
    onchange={handleSvgFile}
    style="display: none;"
  />
</div>

{#if showScribbleEditor}
  <ScribbleEditor
    initialPaths={scribbleInitial?.paths}
    initialFill={scribbleInitial?.fill}
    initialStroke={scribbleInitial?.stroke}
    onCommit={handleScribbleCommit}
    onClose={() => {
      showScribbleEditor = false;
      scribbleEditingId = null;
      scribbleInitial = null;
    }}
  />
{/if}

{#if showPlantegningEditor && plantegningInitialData}
  <PlantegningEditor
    initialData={plantegningInitialData}
    onCommit={handlePlantegningCommit}
    onClose={() => {
      showPlantegningEditor = false;
      plantegningInitialData = null;
      plantegningEditingId = null;
    }}
  />
{/if}

<style>
  .shape-library {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .property-label {
    display: flex;
    align-items: center;
    gap: 6px;
    text-transform: uppercase;
    font-size: 0.72rem;
    font-weight: 700;
    color: var(--text-secondary);
    letter-spacing: 0.07em;
    margin: 0 0 0.5rem 0;
  }
  /* Liten aksent-strek foran seksjonstitlene */
  .property-label::before {
    content: '';
    width: 3px;
    height: 12px;
    border-radius: 2px;
    background: var(--primary-color);
    opacity: 0.8;
  }
  .property-label + .figure-grid + .property-label {
    margin-top: 0.85rem;
    padding-top: 0.85rem;
    border-top: 1px solid var(--border-color);
  }
  .figure-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 7px;
  }
  .figure-btn {
    position: relative;  /* anker for hurtigtast-brikken */
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
    padding: 10px 6px 8px;
    background: var(--bg-secondary, #f4f6fb);
    border: 1px solid transparent;
    border-radius: var(--akse-radius-md, 12px);
    color: var(--text-primary);
    cursor: pointer;
    font-size: 0.7rem;
    transition: background 0.15s, border-color 0.15s, color 0.15s,
      transform 0.12s, box-shadow 0.15s;
  }
  .figure-btn:hover:not(:disabled) {
    background: var(--akse-tint, var(--primary-light-bg));
    border-color: var(--akse-ring, var(--primary-color));
    color: var(--primary-color);
    transform: translateY(-1px);
    box-shadow: var(--akse-shadow-sm);
  }
  .figure-btn:active:not(:disabled) {
    transform: translateY(0) scale(0.97);
  }
  .figure-btn:focus-visible {
    outline: none;
    box-shadow: 0 0 0 3px var(--akse-ring, var(--primary-light-bg));
  }
  .figure-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
  .figure-btn.active {
    background: var(--primary-color);
    border-color: var(--primary-color);
    color: white;
    box-shadow: 0 3px 10px var(--akse-ring, rgba(37, 99, 235, 0.3));
  }
  .icon {
    font-size: 1.2rem;
    line-height: 1;
  }
  .shape-icon {
    width: 26px;
    height: 26px;
  }
  /* Fylltoner — :global fordi SVG-innholdet injiseres med {@html} og
     dermed ikke får Sveltes scoping-attributt. */
  .shape-icon :global(.f-mid)   { fill: #4a90e2; }
  .shape-icon :global(.f-light) { fill: #6aa9ec; }
  .shape-icon :global(.f-dark)  { fill: #3a7bc8; }
  .figure-btn.active .shape-icon :global(.f-mid)   { fill: rgba(255, 255, 255, 0.95); }
  .figure-btn.active .shape-icon :global(.f-light) { fill: rgba(255, 255, 255, 0.7); }
  .figure-btn.active .shape-icon :global(.f-dark)  { fill: rgba(255, 255, 255, 0.5); }
  .label {
    font-size: 0.7rem;
    color: var(--text-secondary);
  }
  /* Hurtigtast-brikke, samme form som i Plantegning og i visnings-menyen.
     Ligger i hjørnet av knappen i stedet for i en egen kolonne, siden
     figurknappene er ruter med ikonet øverst. */
  .hotkey {
    position: absolute;
    top: 4px;
    right: 4px;
    font-family: inherit;
    font-size: 10px;
    font-weight: 600;
    line-height: 1;
    color: var(--text-secondary, #6b7280);
    background: var(--card-bg, #fff);
    border: 1px solid var(--border-color, #e2e8f0);
    border-radius: 4px;
    padding: 2px 4px;
    min-width: 14px;
    text-align: center;
  }
  .figure-btn:hover:not(:disabled) .hotkey {
    color: var(--primary-color, #2563eb);
    border-color: var(--akse-ring, var(--primary-color, #2563eb));
  }
  .figure-btn.active .hotkey {
    color: #fff;
    background: rgba(255, 255, 255, 0.2);
    border-color: rgba(255, 255, 255, 0.45);
  }
  .figure-btn:hover:not(:disabled) .label {
    color: var(--primary-color);
  }
  .figure-btn.active .label {
    color: rgba(255, 255, 255, 0.9);
  }
  @media (prefers-reduced-motion: reduce) {
    .figure-btn,
    .figure-btn:hover:not(:disabled),
    .figure-btn:active:not(:disabled) {
      transform: none;
    }
  }
</style>
