# Design: Autolagre-dialog ved nytt prosjekt

**Dato:** 2026-08-06
**Status:** Godkjent design, klar for implementasjonsplan

## Mål

Når en innlogget bruker starter et nytt prosjekt, skal Akse spørre om prosjektet
skal autolagres til skyen. Brukeren må da oppgi prosjektnavn, slik at prosjektet
kan lagres (create) umiddelbart. Etter første lagring tar den **eksisterende**
autolagringsmekanismen i `Akse.svelte` over (30-sekunders debounced auto-save som
kun virker når `store.isInCloud` er true).

Ingen ny autolagringsmotor bygges — dialogens jobb er utelukkende å få prosjektet
inn i skyen (navngitt + create), slik at eksisterende auto-save slår inn.

## Utløsere

Dialogen vises i to situasjoner:

1. **«Nytt prosjekt»-knappen i TopBar** — erstatter dagens `confirm()`
   (`handleNewProject` i `TopBar.svelte`).
2. **App-start med blankt prosjekt** — når Akse monteres uten `initialProject`,
   uten `loadError`, og brukeren er innlogget. Vises maks én gang per økt
   (per mount av `Akse.svelte`).

## Synlighetsbetingelser

Dialogen vises kun når sky-lagring er mulig og skrivbar:

```
config.capabilities.cloud.available && config.capabilities.cloud.canWrite
```

(dvs. `storage`-port finnes og `session.authenticated` er true).

Ellers beholdes dagens oppførsel nøyaktig:
- «Nytt prosjekt» → vanlig `confirm()` som i dag.
- App-start → ingenting.

## Komponent: `AkseNewProjectModal.svelte`

Ny modal i `src/lib/components/`, samme visuelle mønster som
`AkseSaveProjectModal.svelte` (backdrop, blur, animasjoner, `.btn`-stiler,
`selectAllOnFocus`).

### Props

- `mode: 'new-project' | 'app-start'` — styrer semantikken (se under).
- `onClose: () => void`

### Innhold

- Tittel: «Vil du autolagre dette prosjektet i skyen?» (tekstnøkkel).
- Kort forklaringstekst.
- Navnefelt, forhåndsutfylt med standard prosjektnavn («Nytt prosjekt» /
  «New project»), select-all ved fokus.
- **Primærknapp:** «Start med autolagring» — deaktivert til navnefeltet er
  ikke-tomt (trimmet).
- **Sekundærknapp:** «Fortsett uten autolagring».
- Lukkekryss + backdrop-klikk.

### Oppførsel per modus

**`mode: 'new-project'`** (fra TopBar):
- Primærknapp: nullstill prosjektet (dagens `handleNewProject`-logikk: ny id,
  tomme shapes, behold bruker), sett navnet fra feltet, kjør `store.save()`
  (create). Ved suksess: lukk. Ved feil: vis feilmelding i modalen, ikke lukk.
- Sekundærknapp: nullstill prosjektet som i dag (uten lagring), lukk.
- X / backdrop: avbryt helt — ikke noe nytt prosjekt startes.

**`mode: 'app-start'`** (fra Akse.svelte):
- Prosjektet er allerede initiert blankt av `$effect`-en; dialogen nullstiller
  ingenting.
- Primærknapp: sett navn, kjør `store.save()` (create). Feilhåndtering som over.
- Sekundærknapp / X / backdrop: lukk — fortsett uten autolagring (som i dag).

### Feilhåndtering

Samme mønster som `AkseSaveProjectModal`: `saving`-spinner på knappen,
feilmelding i `.error-msg`-boks ved exception fra `store.save()`, modal forblir
åpen så brukeren kan prøve igjen eller velge «uten autolagring».

## Endringer i eksisterende filer

### `TopBar.svelte`
- `handleNewProject`: hvis `cloud.available && cloud.canWrite` → åpne
  `AkseNewProjectModal` (mode `new-project`) i stedet for `confirm()`.
  Ellers: dagens flyt uendret.

### `Akse.svelte`
- Ny state: `showAutosavePrompt` — settes true én gang ved mount når
  betingelsene holder (ingen `initialProject`, ingen `loadError`,
  cloud tilgjengelig + skrivbar). Rendrer `AkseNewProjectModal`
  (mode `app-start`).
- Auto-save-`$effect`-en (linje ~140) endres **ikke**.

### `texts.ts`
Nye nøkler (både `no` og `en`):
- `newProjectModalTitle`
- `newProjectModalIntro`
- `newProjectModalNameLabel`
- `newProjectModalWithAutosave`
- `newProjectModalWithoutAutosave`
- `newProjectModalSaveError`

Eksisterende `texts.test.ts` fanger nøkkelparitet mellom språkene.

## Ute av scope

- Kloning («Klon»-knappen) berøres ikke.
- Ingen «ikke spør igjen»-preferanse.
- Ingen endring i autolagringsintervall eller -logikk.
- Delte/read-only-prosjekter berøres ikke.

## Testing / verifisering

- `npm test` (texts-paritet).
- Manuell verifisering i Chrome via eksisterende screenshot-oppsett
  (`scripts/testIChrome.sh`, dev-server på :5173 med `?cloud`):
  1. Innlogget + Nytt prosjekt → modal, navn, autolagring → create + dirty-dot
     forsvinner; endring i scenen → auto-save etter 30 s.
  2. Innlogget + app-start uten prosjekt-id → modal vises én gang.
  3. Utlogget → dagens confirm(), ingen app-start-modal.
  4. Lagringsfeil → feilmelding i modal, modal forblir åpen.
