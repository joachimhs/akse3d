<!-- Copyright (C) 2026 Skaperiet (Joachim Haagen Skeie) — SPDX-License-Identifier: AGPL-3.0-only -->
<!--
  «Vil du fortsette der du slapp?»

  Vises når localDraft fant en sikkerhetskopi for prosjektet som åpnes, og den
  er noe annet enn det som allerede ligger i scenen. Tre utganger:

    Hent tilbake  → kladden lastes inn (Akse.svelte gjør selve init-en)
    Forkast       → kladden slettes, etter en bekreftelse
    Lukk / Esc    → kladden blir liggende, spørsmålet kommer igjen neste gang

  Skrivingen av nye kladder er satt på pause mens denne står åpen — ellers ville
  det tomme prosjektet bak dialogen rukket å overskrive kladden brukeren ennå
  ikke har svart på.
-->
<script lang="ts">
  import { getAkseConfig } from '$lib/config';
  import { interpolate } from '$lib/texts';
  import { draftAge, type AkseDraft } from '$lib/akse/localDraft';

  let {
    draft,
    savedAt = null,
    onRestore,
    onDiscard,
    onClose,
  }: {
    draft: AkseDraft;
    /** Når den lagrede versjonen er fra, hvis prosjektet finnes i skyen. */
    savedAt?: number | null;
    onRestore: () => void;
    onDiscard: () => void;
    onClose: () => void;
  } = $props();

  const config = getAkseConfig();
  const t = $derived(config.texts);

  /** Alder som ferdig setning på gjeldende språk. */
  function ageText(ms: number): string {
    const { unit, value } = draftAge(ms);
    if (unit === 'now') return t.draftAgeNow;
    if (unit === 'minutes') {
      return value === 1 ? t.draftAgeMinuteOne : interpolate(t.draftAgeMinutes, { count: String(value) });
    }
    if (unit === 'hours') {
      return value === 1 ? t.draftAgeHourOne : interpolate(t.draftAgeHours, { count: String(value) });
    }
    return value === 1 ? t.draftAgeDayOne : interpolate(t.draftAgeDays, { count: String(value) });
  }

  const shapesText = $derived(
    draft.shapeCount === 1
      ? t.draftShapeCountOne
      : interpolate(t.draftShapeCount, { count: String(draft.shapeCount) }),
  );

  const projectLine = $derived(
    draft.projectName
      ? interpolate(t.draftRestoreProject, { name: draft.projectName, shapes: shapesText })
      : shapesText,
  );

  function discard() {
    if (!confirm(t.draftRestoreDiscardConfirm)) return;
    onDiscard();
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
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
    aria-label={t.draftRestoreTitle}
  >
    <button class="close" onclick={onClose} aria-label={t.commonClose} title={t.commonClose}>
      <i class="fa-solid fa-xmark"></i>
    </button>
    <div class="content">
      <div class="section-title">
        <i class="fa-solid fa-clock-rotate-left"></i> {t.draftRestoreTitle}
      </div>
      <p>{interpolate(t.draftRestoreIntro, { age: ageText(draft.savedAt) })}</p>

      <div class="draft-card">
        <i class="fa-solid fa-cubes" aria-hidden="true"></i>
        <span>{projectLine}</span>
      </div>

      {#if savedAt}
        <p class="muted">{interpolate(t.draftRestoreSavedVersion, { age: ageText(savedAt) })}</p>
      {/if}

      <button class="btn primary big" onclick={onRestore}>
        <i class="fa-solid fa-rotate-left"></i> {t.draftRestoreRestore}
      </button>
      <button class="btn big" onclick={discard}>{t.draftRestoreDiscard}</button>
      <p class="muted small">{t.draftRestoreKeepHint}</p>
    </div>
  </div>
</div>

<style>
  .modal-backdrop {
    position: fixed; inset: 0; background: rgba(15, 23, 42, 0.45);
    backdrop-filter: blur(4px);
    -webkit-backdrop-filter: blur(4px);
    display: flex; align-items: center; justify-content: center; z-index: 110;
    animation: akse-backdrop-in 0.18s ease-out;
  }
  .modal {
    background: var(--card-bg, white); border-radius: var(--akse-radius-xl, 20px);
    width: 95vw; max-width: 460px;
    position: relative; overflow: hidden;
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
    background: var(--card-bg, white); border: 1px solid var(--border-color, #e3e8f0);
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
    padding-right: 36px;
  }
  .section-title i { color: var(--primary-color, #2563eb); font-size: 15px; }
  .content p { margin: 0; color: #4b5563; font-size: 14px; line-height: 1.5; }
  .muted { color: var(--text-secondary, #64748b); }
  .small { font-size: 12.5px; }
  .draft-card {
    display: flex; align-items: center; gap: 10px;
    padding: 12px 14px;
    background: var(--akse-tint, #f8fafc);
    border: 1px solid var(--border-color, #e3e8f0);
    border-radius: var(--akse-radius-sm, 8px);
    font-size: 14px; font-weight: 600;
    color: var(--text-primary, #1e293b);
  }
  .draft-card i { color: var(--primary-color, #2563eb); }
  .btn {
    display: inline-flex; align-items: center; justify-content: center; gap: 7px;
    padding: 10px 16px; border: 1px solid var(--border-color, #e3e8f0);
    border-radius: var(--akse-radius-sm, 8px);
    cursor: pointer; font-family: inherit; font-size: 14px; font-weight: 600;
    background: var(--card-bg, white); color: #374151;
    transition: background 0.15s, filter 0.15s, box-shadow 0.15s, transform 0.1s;
  }
  .btn:hover { background: #f8fafc; }
  .btn:active { transform: scale(0.98); }
  .btn.primary {
    background: var(--primary-color, #2563eb); color: white; border-color: transparent;
    box-shadow: 0 2px 8px var(--akse-ring, rgba(37, 99, 235, 0.25));
  }
  .btn.primary:hover { filter: brightness(1.08); }
  .btn.big { padding: 14px; font-size: 15px; }
</style>
