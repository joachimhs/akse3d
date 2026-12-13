<!-- Copyright (C) 2026 Skaperiet (Joachim Haagen Skeie) — SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import { getContext } from 'svelte';
  import { ProjectStore, STORE_CONTEXT_KEY } from '$lib/akse/ProjectStore.svelte';
  import { getAkseConfig } from '$lib/config';
  import { generateUuidIsh } from '$lib/util/uuid';
  import { selectAllOnFocus } from '$lib/util/selectAllOnFocus';

  const store = getContext<ProjectStore>(STORE_CONTEXT_KEY);
  const config = getAkseConfig();

  // mode 'new-project': fra Nytt prosjekt-knappen — begge valg nullstiller
  // prosjektet, X/backdrop avbryter helt (ikke noe nytt prosjekt).
  // mode 'app-start': prosjektet er allerede blankt — dialogen nullstiller
  // ingenting, og lukking betyr bare «fortsett uten autolagring».
  let { mode, onClose } = $props<{
    mode: 'new-project' | 'app-start';
    onClose: () => void;
  }>();

  let name = $state(
    mode === 'app-start' && store.project.name?.trim()
      ? store.project.name
      : config.texts.topbarNewProject,
  );
  let saving = $state(false);
  let saveErr = $state<string | null>(null);

  const canSave = $derived(name.trim().length > 0 && !saving);

  function resetProject(projectName: string) {
    const user = store.currentUser;
    store.init(
      { ...store.project, id: generateUuidIsh(), name: projectName, shapes: [], user } as any,
      user,
      false,
      false,  // ikke i cloud før første save
    );
  }

  async function startWithAutosave() {
    if (!canSave) return;
    saving = true;
    saveErr = null;
    try {
      if (mode === 'new-project') {
        resetProject(name.trim());
      } else {
        store.setName(name.trim());
      }
      // Første create setter savedToCloud=true — deretter tar den eksisterende
      // 30-sekunders auto-saven i Akse.svelte over.
      await store.save();
      onClose();
    } catch (e) {
      console.error(e);
      saveErr = config.texts.newProjectModalSaveError;
    } finally {
      saving = false;
    }
  }

  function continueWithout() {
    if (mode === 'new-project') resetProject(config.texts.topbarNewProject);
    onClose();
  }
</script>

<div class="modal-backdrop" onclick={onClose} role="presentation">
  <div class="modal" onclick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
    <button class="close" onclick={onClose} aria-label={config.texts.commonClose} title={config.texts.commonClose}>
      <i class="fa-solid fa-xmark"></i>
    </button>
    <div class="content">
      <div class="section-title"><i class="fa-solid fa-cloud-arrow-up"></i> {config.texts.newProjectModalTitle}</div>
      <p>{config.texts.newProjectModalIntro}</p>
      <label class="field">
        {config.texts.newProjectModalNameLabel}
        <input
          type="text"
          bind:value={name}
          onfocus={selectAllOnFocus}
          placeholder={config.texts.modalSaveNamePlaceholder}
          onkeydown={(e) => { if (e.key === 'Enter') startWithAutosave(); }}
        />
      </label>
      {#if saveErr}<div class="error-msg">{saveErr}</div>{/if}
      <button class="btn primary big" disabled={!canSave} onclick={startWithAutosave}>
        {#if saving}
          <i class="fa-solid fa-spinner fa-spin"></i> {config.texts.modalSaveSaving}
        {:else}
          <i class="fa-solid fa-cloud-arrow-up"></i> {config.texts.newProjectModalWithAutosave}
        {/if}
      </button>
      <button class="btn big" disabled={saving} onclick={continueWithout}>
        {config.texts.newProjectModalWithoutAutosave}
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
    width: 95vw; max-width: 460px;
    position: relative;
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
  .close {
    position: absolute; top: 14px; right: 14px;
    display: flex; align-items: center; justify-content: center;
    width: 36px; height: 36px;
    background: white; border: 1px solid var(--border-color, #e3e8f0);
    border-radius: 50%;
    font-size: 15px; color: var(--text-secondary, #64748b);
    cursor: pointer; font-family: inherit;
    box-shadow: var(--akse-shadow-sm, 0 1px 4px rgba(15, 23, 42, 0.08));
    transition: background 0.15s, color 0.15s, transform 0.1s;
    z-index: 2;
  }
  .close:hover { background: #f3f4f6; color: var(--text-primary, #1e293b); }
  .close:active { transform: scale(0.92); }
  .content {
    padding: 32px;
    display: flex; flex-direction: column; gap: 14px;
  }
  .section-title {
    font-size: 17px; font-weight: 700; display: flex; align-items: center; gap: 10px;
    color: var(--text-primary, #1e293b);
    padding-right: 36px;  /* plass til lukkekrysset */
  }
  .section-title i { color: var(--primary-color, #2563eb); font-size: 15px; }
  .content p { margin: 0; color: #4b5563; font-size: 14px; line-height: 1.5; }
  .field {
    display: flex; flex-direction: column; gap: 4px; font-size: 13px; color: #374151;
  }
  .field input {
    padding: 9px 11px; border: 1px solid var(--border-color, #e3e8f0);
    border-radius: var(--akse-radius-sm, 8px);
    font-family: inherit; font-size: 14px; box-sizing: border-box;
    transition: border-color 0.15s, box-shadow 0.15s;
  }
  .field input:focus {
    outline: none; border-color: var(--primary-color, #2563eb);
    box-shadow: 0 0 0 3px var(--akse-ring, var(--primary-light-bg, #e8f0fe));
  }
  .btn {
    display: inline-flex; align-items: center; justify-content: center; gap: 7px;
    padding: 10px 16px; border: 1px solid var(--border-color, #e3e8f0);
    border-radius: var(--akse-radius-sm, 8px);
    cursor: pointer; font-family: inherit; font-size: 14px; font-weight: 600;
    background: white; color: #374151;
    transition: background 0.15s, filter 0.15s, box-shadow 0.15s, transform 0.1s;
  }
  .btn:hover:not(:disabled) { background: #f8fafc; }
  .btn:active:not(:disabled) { transform: scale(0.98); }
  .btn.primary {
    background: var(--primary-color, #2563eb); color: white; border-color: transparent;
    box-shadow: 0 2px 8px var(--akse-ring, rgba(37, 99, 235, 0.25));
  }
  .btn.primary:hover:not(:disabled) { background: var(--primary-color, #2563eb); filter: brightness(1.08); }
  .btn.primary:disabled { opacity: 0.45; cursor: not-allowed; box-shadow: none; }
  .btn:disabled { opacity: 0.45; cursor: not-allowed; }
  .btn.big { padding: 14px; font-size: 15px; }
  .error-msg {
    background: #fee2e2; color: #991b1b; padding: 8px 12px;
    border-radius: var(--akse-radius-sm, 8px);
    font-size: 13px;
  }
</style>
