<!-- Copyright (C) 2026 Skaperiet (Joachim Haagen Skeie) — SPDX-License-Identifier: AGPL-3.0-only -->
<!-- src/lib/components/akse/TopBar.svelte -->
<script lang="ts">
  import { getContext } from 'svelte';
  import { ProjectStore, STORE_CONTEXT_KEY } from '$lib/akse/ProjectStore.svelte';
  import { CsgEngine, CSG_ENGINE_CONTEXT_KEY } from '$lib/akse/csgEngine';
  import { exportProjectToSTL, validateForExport } from '$lib/akse/stlExporter';
  import { saveAs } from 'file-saver';
  import AkseOpenProjectModal from './AkseOpenProjectModal.svelte';
  import AkseSaveProjectModal from './AkseSaveProjectModal.svelte';
  import AkseNewProjectModal from './AkseNewProjectModal.svelte';
  import AkseSliceModal from './AkseSliceModal.svelte';
  import { getAkseConfig } from '$lib/config';
  import { generateUuidIsh } from '$lib/util/uuid';
  import { selectAllOnFocus } from '$lib/util/selectAllOnFocus';

  const store = getContext<ProjectStore>(STORE_CONTEXT_KEY);
  // Delt CsgEngine fra Akse.svelte — geometrien er allerede kompilert og cachet
  // av SceneCanvas, så STL-eksporten slipper å re-kjøre CSG.
  const csgEngine = getContext<CsgEngine>(CSG_ENGINE_CONTEXT_KEY);
  const config = getAkseConfig();

  let showOpenModal = $state(false);
  let showSaveModal = $state(false);
  let showNewProjectModal = $state(false);
  let sliceStlBuffer = $state<ArrayBuffer | null>(null);
  let showStlMenu = $state(false);
  let stlButtonEl = $state<HTMLButtonElement | null>(null);
  let stlDropdownEl = $state<HTMLDivElement | null>(null);
  let stlMenuPos = $state({ top: 0, left: 0 });

  function toggleStlMenu() {
    if (showStlMenu) {
      showStlMenu = false;
      return;
    }
    if (stlButtonEl) {
      const rect = stlButtonEl.getBoundingClientRect();
      stlMenuPos = { top: Math.round(rect.bottom + 6), left: Math.round(rect.left) };
    }
    showStlMenu = true;
  }

  // Antall valgte objekter (grupperte figurer teller som ett objekt).
  let selectedObjectCount = $derived.by(() => {
    const groups = new Set<string>();
    let count = 0;
    for (const s of store.selectedShapes()) {
      if (s.groupId) {
        if (!groups.has(s.groupId)) {
          groups.add(s.groupId);
          count++;
        }
      } else {
        count++;
      }
    }
    return count;
  });

  let exportSelectedLabel = $derived(
    selectedObjectCount > 1
      ? config.texts.topbarExportStlSelectedMany
      : config.texts.topbarExportStlSelectedOne,
  );

  function handleWindowPointerDown(e: PointerEvent) {
    if (!showStlMenu) return;
    const target = e.target as Node;
    if (stlButtonEl?.contains(target) || stlDropdownEl?.contains(target)) return;
    showStlMenu = false;
  }

  function handleWindowKeyDown(e: KeyboardEvent) {
    if (showStlMenu && e.key === 'Escape') {
      showStlMenu = false;
    }
  }

  function handleExportSTL(scope: 'all' | 'selected') {
    showStlMenu = false;
    // Gjenbruk den delte motoren: compile() på hele prosjektet gir cache-treff
    // uten å kaste ut mesher som SceneCanvas fortsatt viser. Ved «valgt(e)»
    // filtrerer vi bare på de kompilerte meshene som tilhører utvalget.
    const allCompiled = csgEngine.compile(store.project.shapes);
    const compiled =
      scope === 'selected'
        ? allCompiled.filter((c) => c.shapeIds.some((id) => store.selectedIds.has(id)))
        : allCompiled;
    const validation = validateForExport(compiled, store.project.workplaneSize);

    if (!validation.ok) {
      alert(validation.warning);
      return;
    }
    if (validation.outOfBounds && !confirm(validation.warning!)) {
      return;
    }
    const result = exportProjectToSTL(compiled);
    const filename = (store.project.name || `akse-prosjekt-${store.project.id.slice(0, 8)}`) + '.stl';
    saveAs(new Blob([result.buffer], { type: 'model/stl' }), filename);
  }

  function handleOpenSlicer() {
    showStlMenu = false;
    if (!config.slicer) return;
    const compiled = csgEngine.compile(store.project.shapes);
    const validation = validateForExport(compiled, store.project.workplaneSize);
    if (!validation.ok) {
      alert(validation.warning);
      return;
    }
    if (validation.outOfBounds && !confirm(validation.warning!)) {
      return;
    }
    // Sentrer X/Y rundt origo (og bunn i Z=0) for in-browser slicere som three-slicer.
    const result = exportProjectToSTL(compiled, { centerXY: true });
    sliceStlBuffer = result.buffer;
  }

  function handleNewProject() {
    if (store.readOnly) return;
    // Innlogget med sky-lagring: modal med autolagre-valg erstatter confirm().
    if (config.capabilities.cloud.available && config.capabilities.cloud.canWrite) {
      showNewProjectModal = true;
      return;
    }
    if (!confirm(config.texts.topbarConfirmNewProject)) return;
    const user = store.currentUser;
    store.init(
      { ...store.project, id: generateUuidIsh(), name: config.texts.topbarNewProject, shapes: [], user } as any,
      user,
      false,
      false,  // ikke i cloud før første save
    );
  }

  function handleClone() {
    if (!config.session.authenticated) {
      alert(config.texts.topbarLoginRequiredForClone);
      return;
    }
    const user = config.session.user!;
    store.init(
      { ...store.project, id: generateUuidIsh(), user, name: store.project.name + config.texts.topbarClonedProjectSuffix } as any,
      user,
      false,
      false,  // klonen er ikke i cloud før første save
    );
  }

  // Reactive flag for dirty state on save button
  let isDirty = $derived(store.hasUnsavedChanges());
</script>

<svelte:window
  onpointerdown={handleWindowPointerDown}
  onkeydown={handleWindowKeyDown}
  onresize={() => (showStlMenu = false)}
/>

<div class="toolbar-container">
<div class="toolbar">
  <div class="akse-logo" title={config.texts.topbarLogoTitle}>
    <i class="fa-solid fa-cube logo-icon"></i>
    <span class="logo-stack">
      <span class="logo-text">Akse</span>
      <span class="logo-tagline">{config.texts.topbarLogoTaglineBefore}<strong>Skaperiet</strong>{config.texts.topbarLogoTaglineAfter}</span>
    </span>
  </div>

  <input
    type="text"
    class="project-name"
    value={store.project.name}
    oninput={(e) => store.setName(e.currentTarget.value)}
    onfocus={selectAllOnFocus}
    disabled={store.readOnly}
    placeholder={config.texts.topbarProjectNamePlaceholder}
  />

  <div class="divider"></div>

  <div class="tool-group">
    <button
      type="button"
      class="tool-button"
      onclick={handleNewProject}
      disabled={store.readOnly}
      title={config.texts.topbarNewProject}
      aria-label={config.texts.topbarNewProject}
    >
      <i class="fa-solid fa-file"></i>
    </button>
    {#if config.onOpenGuides}
      <button
        type="button"
        class="tool-button"
        onclick={() => config.onOpenGuides?.()}
        title={config.texts.topbarStartGuide}
        aria-label={config.texts.topbarStartGuide}
      >
        <i class="fa-solid fa-graduation-cap"></i>
      </button>
    {/if}
    <button
      type="button"
      class="tool-button"
      onclick={() => (showOpenModal = true)}
      title={config.texts.topbarOpenProject}
      aria-label={config.texts.topbarOpenProject}
    >
      <i class="fa-solid fa-folder-open"></i>
    </button>
    <button
      type="button"
      class="tool-button"
      onclick={() => (showSaveModal = true)}
      disabled={store.readOnly}
      title={config.texts.topbarSaveProject}
      aria-label={config.texts.topbarSaveProject}
    >
      <i class="fa-solid fa-floppy-disk"></i>
      {#if isDirty && !store.readOnly}
        <span class="dirty-dot" aria-hidden="true"></span>
      {/if}
    </button>
  </div>

  <div class="divider"></div>

  <div class="tool-group">
    <button
      type="button"
      class="tool-button"
      onclick={() => store.undo()}
      disabled={!store.canUndo || store.readOnly}
      title={config.texts.topbarUndoTitle}
      aria-label={config.texts.topbarUndo}
    >
      <i class="fa-solid fa-rotate-left"></i>
    </button>
    <button
      type="button"
      class="tool-button"
      onclick={() => store.redo()}
      disabled={!store.canRedo || store.readOnly}
      title={config.texts.topbarRedoTitle}
      aria-label={config.texts.topbarRedo}
    >
      <i class="fa-solid fa-rotate-right"></i>
    </button>
  </div>

  <div class="divider"></div>

  <div class="tool-group">
    <button
      type="button"
      class="tool-button"
      onclick={() => store.copySelected()}
      disabled={store.selectedIds.size === 0 || store.readOnly}
      title={config.texts.topbarCopyTitle}
      aria-label={config.texts.topbarCopy}
    >
      <i class="fa-solid fa-copy"></i>
    </button>
    <button
      type="button"
      class="tool-button"
      onclick={() => store.paste()}
      disabled={!store.canPaste || store.readOnly}
      title={config.texts.topbarPasteTitle}
      aria-label={config.texts.topbarPaste}
    >
      <i class="fa-solid fa-paste"></i>
    </button>
    <button
      type="button"
      class="tool-button"
      onclick={() => store.duplicateSelected()}
      disabled={store.selectedIds.size === 0 || store.readOnly}
      title={config.texts.topbarDuplicateTitle}
      aria-label={config.texts.topbarDuplicate}
    >
      <i class="fa-solid fa-clone"></i>
    </button>
  </div>

  <div class="divider"></div>

  <div class="tool-group">
    <button
      bind:this={stlButtonEl}
      type="button"
      class="tool-button stl-button"
      onclick={toggleStlMenu}
      title={config.texts.topbarExportStlTitle}
      aria-label={config.texts.topbarExportStl}
      aria-haspopup="menu"
      aria-expanded={showStlMenu}
    >
      <i class="fa-solid fa-cube"></i>
      <span class="stl-label">STL</span>
      <i class="fa-solid fa-chevron-down stl-caret" aria-hidden="true"></i>
    </button>
  </div>

  <div class="spacer"></div>

  <button
    type="button"
    class="tool-button theme-button"
    onclick={() => store.toggleSceneTheme()}
    title={store.sceneTheme === 'dark' ? config.texts.topbarThemeToLight : config.texts.topbarThemeToDark}
    aria-label={config.texts.topbarThemeToggle}
    aria-pressed={store.sceneTheme === 'light'}
  >
    <i class="fa-solid fa-circle-half-stroke"></i>
    <span class="theme-label">{store.sceneTheme === 'dark' ? config.texts.topbarThemeDark : config.texts.topbarThemeLight}</span>
  </button>

  <button
    type="button"
    class="tool-button lang-button"
    onclick={() => config.setLocale(config.locale === 'no' ? 'en' : 'no')}
    title={config.texts.topbarLanguageToggle}
    aria-label={config.texts.topbarLanguageToggle}
  >{config.locale === 'no' ? 'EN' : 'NO'}</button>

  {#if store.readOnly}
    <button type="button" class="primary-btn" onclick={handleClone} title={config.texts.topbarCloneTitle}>
      <i class="fa-solid fa-copy"></i>
      {config.texts.topbarClone}
    </button>
  {/if}
</div>
</div>

{#if showStlMenu}
  <!-- Utenfor .toolbar-container og med position: fixed, slik at menyen ikke
       klippes av .topbar-slot { overflow: hidden } eller container-query-containment. -->
  <div
    bind:this={stlDropdownEl}
    class="stl-dropdown"
    role="menu"
    aria-label={config.texts.topbarExportStl}
    style:top="{stlMenuPos.top}px"
    style:left="{stlMenuPos.left}px"
  >
    <button
      type="button"
      class="stl-menu-item"
      role="menuitem"
      disabled={store.project.shapes.length === 0}
      onclick={() => handleExportSTL('all')}
    >
      <i class="fa-solid fa-border-all" aria-hidden="true"></i>
      <span>{config.texts.topbarExportStlAll}</span>
    </button>
    <button
      type="button"
      class="stl-menu-item"
      role="menuitem"
      disabled={selectedObjectCount === 0}
      onclick={() => handleExportSTL('selected')}
    >
      <i class="fa-solid fa-object-group" aria-hidden="true"></i>
      <span>{exportSelectedLabel}</span>
    </button>
    {#if config.slicer}
      <div class="stl-menu-sep" role="separator"></div>
      <button
        type="button"
        class="stl-menu-item"
        role="menuitem"
        onclick={handleOpenSlicer}
      >
        <i class="fa-solid fa-layer-group" aria-hidden="true"></i>
        <span>{config.texts.topbarSliceAndPrint}</span>
      </button>
    {/if}
  </div>
{/if}

{#if sliceStlBuffer && config.slicer}
  <AkseSliceModal
    slicer={config.slicer}
    stlBuffer={sliceStlBuffer}
    projectName={store.project.name || `akse-prosjekt-${store.project.id.slice(0, 8)}`}
    onClose={() => (sliceStlBuffer = null)}
  />
{/if}

{#if showOpenModal}
  <AkseOpenProjectModal onClose={() => (showOpenModal = false)} />
{/if}

{#if showSaveModal}
  <AkseSaveProjectModal onClose={() => (showSaveModal = false)} />
{/if}

{#if showNewProjectModal}
  <AkseNewProjectModal mode="new-project" onClose={() => (showNewProjectModal = false)} />
{/if}

<style>
  /* Query-container for toolbar-en. Ligger her (og ikke på .topbar-slot i
     Akse.svelte) fordi containment gjør elementet til containing block for
     fixed-etterkommere i Chrome ≤128 — modalene under må stå utenfor. */
  .toolbar-container {
    width: 100%;
    height: 100%;
    min-width: 0;
    container-type: inline-size;
  }

  .toolbar {
    display: flex;
    align-items: center;
    gap: 0.85rem;
    padding: 0 1rem;
    width: 100%;
    height: 100%;
    /* Uten denne legger paddingen seg utenpå de 100 %, og det siste
       elementet — språkknappen — havner utenfor kanten og blir klippet.
       Vi kan ikke regne med at hosten har satt border-box globalt. */
    box-sizing: border-box;
  }

  .akse-logo {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    color: var(--text-primary);
    padding-right: 0.85rem;
    border-right: 1px solid var(--border-color);
    user-select: none;
  }
  .logo-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    font-size: 0.85rem;
    color: #fff;
    background: linear-gradient(
      135deg,
      var(--primary-color),
      color-mix(in srgb, var(--primary-color) 70%, #0ea5e9)
    );
    border-radius: var(--akse-radius-sm, 8px);
    box-shadow: 0 2px 6px var(--akse-ring, rgba(37, 99, 235, 0.25));
  }
  .logo-stack {
    display: flex;
    flex-direction: column;
    line-height: 1.15;
  }
  .logo-text {
    font-size: 0.9rem;
    font-weight: 700;
    letter-spacing: 0.01em;
  }
  /* Tagline under ordmerket — samme uttrykk som Blockuino-logoen. */
  .logo-tagline {
    font-size: 0.5rem;
    font-weight: 400;
    letter-spacing: 0.02em;
    color: var(--text-secondary, #64748b);
    white-space: nowrap;
  }
  .logo-tagline strong {
    font-weight: 700;
  }

  /* "Ghost"-felt: smelter inn til du peker på eller redigerer det. */
  .project-name {
    padding: 0.4rem 0.6rem;
    border: 1px solid transparent;
    border-radius: var(--akse-radius-sm, 8px);
    background: transparent;
    color: var(--text-primary);
    font-size: 0.85rem;
    font-weight: 500;
    min-width: 180px;
    max-width: 240px;
    transition: border-color 0.15s, box-shadow 0.15s, background 0.15s;
  }
  .project-name:hover:not(:disabled) {
    background: var(--bg-secondary, #f4f6fb);
    border-color: var(--border-color);
  }
  .project-name:focus {
    outline: none;
    background: var(--card-bg);
    border-color: var(--primary-color);
    box-shadow: 0 0 0 3px var(--akse-ring, var(--primary-light-bg));
  }
  .project-name:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .divider {
    width: 1px;
    background: var(--border-color);
    height: 22px;
  }

  .tool-group {
    display: flex;
    align-items: center;
    gap: 0.2rem;
  }

  .tool-button {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    padding: 0;
    border: 1px solid transparent;
    border-radius: var(--akse-radius-sm, 8px);
    background: transparent;
    color: var(--text-primary);
    cursor: pointer;
    font-size: 0.9rem;
    transition: background 0.15s, border-color 0.15s, color 0.15s, transform 0.1s;
  }
  .tool-button:hover:not(:disabled) {
    background: var(--akse-tint, var(--primary-light-bg));
    color: var(--primary-color);
  }
  .tool-button:active:not(:disabled) {
    transform: scale(0.92);
  }
  .tool-button:focus-visible {
    outline: none;
    box-shadow: 0 0 0 3px var(--akse-ring, var(--primary-light-bg));
  }
  .tool-button:disabled {
    opacity: 0.35;
    cursor: default;
  }
  .tool-button:disabled:hover {
    background: transparent;
    border-color: transparent;
    color: var(--text-primary);
  }

  .stl-button {
    width: auto;
    padding: 0 0.75rem;
    gap: 0.4rem;
    color: #fff;
    border: none;
    border-radius: 999px;
    background: linear-gradient(
      135deg,
      var(--primary-color),
      color-mix(in srgb, var(--primary-color) 72%, #0ea5e9)
    );
    box-shadow: 0 2px 8px var(--akse-ring, rgba(37, 99, 235, 0.25));
    font-weight: 600;
  }
  .stl-button:hover:not(:disabled) {
    background: var(--primary-color);
    color: #fff;
    filter: brightness(1.08);
    box-shadow: 0 4px 12px var(--akse-ring, rgba(37, 99, 235, 0.35));
  }
  .stl-label {
    font-size: 0.75rem;
    letter-spacing: 0.05em;
  }
  .stl-caret {
    font-size: 0.62rem;
    opacity: 0.9;
  }
  .stl-dropdown {
    position: fixed;
    min-width: 220px;
    background: var(--card-bg, #fff);
    border: 1px solid var(--border-color, #e2e8f0);
    border-radius: var(--akse-radius-md, 10px);
    box-shadow: 0 10px 25px rgba(15, 23, 42, 0.14);
    padding: 4px;
    z-index: 1000;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .stl-menu-item {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    width: 100%;
    padding: 0.5rem 0.65rem;
    border: none;
    border-radius: var(--akse-radius-sm, 7px);
    background: transparent;
    color: var(--text-primary, #1e293b);
    font-size: 0.82rem;
    font-weight: 500;
    font-family: inherit;
    text-align: left;
    white-space: nowrap;
    cursor: pointer;
    transition: background 0.12s, color 0.12s;
  }
  .stl-menu-item i {
    width: 14px;
    text-align: center;
    opacity: 0.75;
  }
  .stl-menu-item:hover:not(:disabled) {
    background: var(--akse-tint, var(--primary-light-bg, #eff6ff));
    color: var(--primary-color, #2563eb);
  }
  .stl-menu-item:hover:not(:disabled) i {
    opacity: 1;
  }
  .stl-menu-item:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
  .stl-menu-sep {
    height: 1px;
    background: var(--border-color, #e2e8f0);
    margin: 4px 6px;
  }

  .theme-button {
    width: auto;
    height: 30px;
    padding: 0 0.7rem;
    gap: 0.45rem;
    border: 1px solid var(--border-color);
    border-radius: 999px;
    background: var(--bg-secondary, #f4f6fb);
    font-weight: 500;
  }
  .theme-button:hover:not(:disabled) {
    border-color: var(--primary-color);
    background: var(--akse-tint, var(--primary-light-bg));
    color: var(--primary-color);
  }
  /* Aktiv = lys bakgrunn valgt: gi knappen et tydelig "på"-uttrykk */
  .theme-button[aria-pressed="true"] {
    background: var(--primary-color);
    border-color: var(--primary-color);
    color: #fff;
  }
  .theme-button[aria-pressed="true"]:hover {
    background: var(--primary-color);
    color: #fff;
    filter: brightness(1.05);
  }
  .theme-label {
    font-size: 0.8rem;
    letter-spacing: 0.01em;
  }

  /* Språkknappen står ved siden av tema-knappen og skal se ut som en av dem.
     Fast bredde, så den ikke hopper når teksten bytter mellom EN og NO. */
  .lang-button {
    width: auto;
    min-width: 44px;
    height: 30px;
    padding: 0 0.6rem;
    border: 1px solid var(--border-color);
    border-radius: 999px;
    background: var(--bg-secondary, #f4f6fb);
    font-size: 0.78rem;
    font-weight: 600;
    letter-spacing: 0.04em;
  }
  .lang-button:hover:not(:disabled) {
    border-color: var(--primary-color);
    background: var(--akse-tint, var(--primary-light-bg));
    color: var(--primary-color);
  }

  .dirty-dot {
    position: absolute;
    top: 4px;
    right: 4px;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #f59e0b;
    box-shadow: 0 0 0 2px var(--card-bg);
    animation: akse-dirty-pulse 2s ease-in-out infinite;
  }
  @keyframes akse-dirty-pulse {
    0%, 100% { transform: scale(1); opacity: 1; }
    50% { transform: scale(0.75); opacity: 0.65; }
  }
  @media (prefers-reduced-motion: reduce) {
    .dirty-dot { animation: none; }
  }

  .spacer { flex: 1; }

  .primary-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.45rem 0.85rem;
    border: none;
    border-radius: 999px;
    background: var(--primary-color);
    color: white;
    font-size: 0.8rem;
    font-weight: 600;
    cursor: pointer;
    box-shadow: 0 2px 8px var(--akse-ring, rgba(37, 99, 235, 0.25));
    transition: filter 0.15s, box-shadow 0.15s;
  }
  .primary-btn:hover {
    filter: brightness(1.08);
    box-shadow: 0 4px 12px var(--akse-ring, rgba(37, 99, 235, 0.35));
  }

  /* Komprimer til ikoner når toolbar-en blir trang (container = .toolbar-container). */
  @container (max-width: 720px) {
    .toolbar { gap: 0.5rem; padding: 0 0.5rem; }
    .project-name { min-width: 90px; max-width: 160px; }
    .theme-label { display: none; }
    .stl-label { display: none; }
    .logo-tagline { display: none; }
  }
  @container (max-width: 560px) {
    .akse-logo { padding-right: 0.4rem; }
    .logo-stack { display: none; }
    .project-name { min-width: 60px; }
  }
</style>
