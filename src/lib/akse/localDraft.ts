// Copyright (C) 2026 Skaperiet (Joachim Haagen Skeie)
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Lokal sikkerhetskopi av prosjektet.
 *
 * Prosjektet lever bare i minnet og i skyen. Auto-lagring til skyen skjer bare
 * for prosjekter som alt er lagret, av innloggede brukere — så en fane som
 * lukkes, en krasj eller en maskin som sovner tar med seg alt en ulagret bruker
 * har gjort. På verkstedets eldste maskiner er det en reell risiko hver time.
 *
 * Her lagres siste tilstand i `localStorage` ved hver endring, debounced, og
 * tilbys tilbake neste gang samme prosjekt åpnes.
 *
 * Samme mønster som `vektorLocalDraft.ts` i skaperiet-ny-front, med to bevisste
 * forskjeller: kladdene holdes i 30 dager (ikke et år) fordi et Akse-prosjekt
 * er hele modellen og kan være megabyte-stort på en delt klasseromsmaskin, og
 * alderen returneres som tall slik at teksten kan oversettes (Akse er tospråklig).
 */

import type { AkseProject } from '$lib/models';

const PREFIX = 'akse.draft.';
/** 30 dager. Lenge nok til å overleve en ferie, kort nok til at delte maskiner ikke fylles. */
const MAX_AGE_MS = 1000 * 60 * 60 * 24 * 30;
const SAVE_DEBOUNCE_MS = 1500;
/**
 * localStorage har typisk ~5 MB i alt. Et prosjekt med importert STL kan alene
 * være større enn det — da hoppes kladden over i stedet for å sprenge lageret.
 */
const MAX_DRAFT_CHARS = 2_500_000;

export interface AkseDraft {
  projectId: string;
  /** Navnet prosjektet hadde da kladden ble skrevet (til visning i spørsmålet). */
  projectName: string;
  /** Hele prosjektet som JSON. Streng, ikke objekt: enkel å sammenligne og trygg å parse. */
  project: string;
  /** Antall figurer da kladden ble skrevet — vises i spørsmålet. */
  shapeCount: number;
  savedAt: number;
  /** Om prosjektet allerede var lagret i skyen da kladden ble skrevet. */
  inCloud?: boolean;
}

/** Det et kladde-oppslag trenger uten å dra med seg hele prosjektet. */
export interface AkseDraftSummary {
  projectId: string;
  projectName: string;
  shapeCount: number;
  savedAt: number;
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let pendingCollect: (() => AkseDraft | null) | null = null;
let savesSuspended = false;

function key(projectId: string): string {
  return PREFIX + projectId;
}

function hasStorage(): boolean {
  try {
    return typeof localStorage !== 'undefined';
  } catch {
    // Safari med blokkerte cookies kaster allerede på oppslaget.
    return false;
  }
}

/**
 * Lagrer etter en kort pause, så en serie raske endringer bare gir én skriving.
 * `collect` kalles først når det faktisk skal lagres — da slipper vi å
 * serialisere prosjektet for endringer som blir overskrevet likevel.
 */
export function scheduleDraftSave(collect: () => AkseDraft | null): void {
  if (savesSuspended) return;
  if (saveTimer) clearTimeout(saveTimer);
  pendingCollect = collect;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    pendingCollect = null;
    try {
      const draft = collect();
      if (draft) saveDraft(draft);
    } catch {
      // En sikkerhetskopi som feiler skal aldri forstyrre modelleringen.
    }
  }, SAVE_DEBOUNCE_MS);
}

/**
 * Skriver en ventende lagring med én gang.
 *
 * `collect` leser prosjektet slik det er når den kalles, så et kallsted som er
 * i ferd med å bytte prosjekt må tømme køen først — ellers havner det nye (eller
 * tomme) prosjektet i kladden til det forrige.
 */
export function flushDraftSave(): void {
  const collect = pendingCollect;
  cancelDraftSave();
  if (!collect) return;
  try {
    const draft = collect();
    if (draft) saveDraft(draft);
  } catch {
    // Som over.
  }
}

export function cancelDraftSave(): void {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  pendingCollect = null;
}

/**
 * Stanser all skriving, og dropper en eventuell ventende lagring.
 *
 * Trengs mens brukeren blir spurt om en kladd skal hentes tilbake: uten dette
 * rekker den debouncede lagringen å skrive prosjektet som ligger i scenen nå
 * (typisk tomt) over kladden brukeren ennå ikke har svart på. Husk
 * `resumeDraftSaves()` i en `finally`.
 */
export function suspendDraftSaves(): void {
  savesSuspended = true;
  cancelDraftSave();
}

export function resumeDraftSaves(): void {
  savesSuspended = false;
}

export function saveDraft(draft: AkseDraft): void {
  if (savesSuspended) return;
  if (!draft.projectId || !hasStorage()) return;

  let payload: string;
  try {
    payload = JSON.stringify({ ...draft, savedAt: Date.now() });
  } catch {
    return;
  }
  if (payload.length > MAX_DRAFT_CHARS) return;
  pruneOldDrafts();

  // Lageret kan gå fullt. Da må noe vike, og det skal ikke være prosjektet
  // brukeren holder på med nå: vi kaster den eldste kladden og prøver igjen,
  // til det er plass eller ingen andre er igjen.
  while (!tryWrite(key(draft.projectId), payload)) {
    if (!dropOldestDraft(draft.projectId)) return;
  }
}

function tryWrite(storageKey: string, payload: string): boolean {
  try {
    localStorage.setItem(storageKey, payload);
    return true;
  } catch {
    return false;
  }
}

/** Fjerner den eldste kladden som ikke er `keepId`. Usann når det ikke er flere. */
function dropOldestDraft(keepId: string): boolean {
  try {
    // listDrafts sorterer nyeste først, så den siste er den eldste.
    const others = listDrafts().filter((d) => d.projectId !== keepId);
    const oldest = others[others.length - 1];
    if (!oldest) return false;
    localStorage.removeItem(key(oldest.projectId));
    return true;
  } catch {
    return false;
  }
}

export function loadDraft(projectId: string): AkseDraft | null {
  if (!projectId || !hasStorage()) return null;
  try {
    const raw = localStorage.getItem(key(projectId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AkseDraft;
    if (!parsed?.project || typeof parsed.project !== 'string') return null;
    if (Date.now() - (parsed.savedAt ?? 0) > MAX_AGE_MS) {
      localStorage.removeItem(key(projectId));
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearDraft(projectId: string): void {
  if (!projectId || !hasStorage()) return;
  try {
    localStorage.removeItem(key(projectId));
  } catch {
    // Ingenting å gjøre.
  }
}

/**
 * Alle kladder i nettleseren, nyeste først.
 *
 * Uten denne er en kladd bare tilgjengelig for den som kommer tilbake med
 * samme prosjekt-id. Starter en elev i stedet et helt blankt Akse, bruker vi
 * den nyeste kladden til å spørre om det forrige arbeidet skal hentes tilbake.
 */
export function listDrafts(): AkseDraftSummary[] {
  if (!hasStorage()) return [];
  const drafts: AkseDraftSummary[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const storageKey = localStorage.key(i);
      if (!storageKey || !storageKey.startsWith(PREFIX)) continue;
      try {
        const parsed = JSON.parse(localStorage.getItem(storageKey) ?? '{}') as AkseDraft;
        if (!parsed?.project || typeof parsed.project !== 'string') continue;
        if (Date.now() - (parsed.savedAt ?? 0) > MAX_AGE_MS) continue;
        drafts.push({
          projectId: parsed.projectId || storageKey.slice(PREFIX.length),
          projectName: parsed.projectName ?? '',
          shapeCount: parsed.shapeCount ?? 0,
          savedAt: parsed.savedAt ?? 0,
        });
      } catch {
        // Ødelagt oppføring — pruneOldDrafts rydder den bort ved neste skriving.
      }
    }
  } catch {
    return [];
  }
  return drafts.sort((a, b) => b.savedAt - a.savedAt);
}

/** Rydder bort kladder som er for gamle, så lageret ikke vokser i det uendelige. */
function pruneOldDrafts(): void {
  try {
    const stale: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const storageKey = localStorage.key(i);
      if (!storageKey || !storageKey.startsWith(PREFIX)) continue;
      try {
        const parsed = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
        if (Date.now() - (parsed?.savedAt ?? 0) > MAX_AGE_MS) stale.push(storageKey);
      } catch {
        stale.push(storageKey);
      }
    }
    for (const storageKey of stale) localStorage.removeItem(storageKey);
  } catch {
    // Ingenting å gjøre.
  }
}

/** Bygg en kladd av prosjektet slik det er nå. Null når det ikke er noe å ta vare på. */
export function draftFromProject(project: AkseProject, inCloud?: boolean): AkseDraft | null {
  if (!project?.id) return null;
  const shapes = Array.isArray(project.shapes) ? project.shapes : [];
  // Et tomt prosjekt er ingenting å gjenopprette — og en tom kladd ville
  // dessuten overskrevet en ekte kladd for samme id.
  if (shapes.length === 0) return null;
  let serialized: string;
  try {
    serialized = JSON.stringify(project);
  } catch {
    return null;
  }
  return {
    projectId: project.id,
    projectName: project.name ?? '',
    project: serialized,
    shapeCount: shapes.length,
    savedAt: Date.now(),
    ...(inCloud !== undefined ? { inCloud } : {}),
  };
}

/** Prosjektet i en kladd, eller null hvis innholdet ikke er brukbart. */
export function projectFromDraft(draft: AkseDraft): AkseProject | null {
  try {
    const parsed = JSON.parse(draft.project) as AkseProject;
    if (!parsed || typeof parsed !== 'object') return null;
    if (!Array.isArray(parsed.shapes)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export type DraftAgeUnit = 'now' | 'minutes' | 'hours' | 'days';

/**
 * Alderen på en kladd som tall + enhet, så kallstedet kan sette inn riktig
 * tekst på riktig språk (Vektor formaterer på norsk her; Akse er tospråklig).
 */
export function draftAge(savedAt: number, now = Date.now()): { unit: DraftAgeUnit; value: number } {
  const minutes = Math.round((now - savedAt) / 60000);
  if (minutes < 1) return { unit: 'now', value: 0 };
  if (minutes < 60) return { unit: 'minutes', value: minutes };
  const hours = Math.round(minutes / 60);
  if (hours < 24) return { unit: 'hours', value: hours };
  return { unit: 'days', value: Math.round(hours / 24) };
}
