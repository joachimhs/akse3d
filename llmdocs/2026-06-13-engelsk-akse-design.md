# Design: Engelsk Akse — landingsside, app-i18n og standalone-deploy

Dato: 2026-06-13
Status: Godkjent av Joachim 2026-06-13. Implementeres som to planer (landingsside først, app-i18n + deploy etterpå).

## Mål

1. En engelsk versjon av Akse-landingssiden.
2. Selve Akse-appen skal være engelsk-kapabel, med en NO/EN-veksler i UI-et.
3. Kunne deploye en standalone engelsk Akse, med domenestruktur:
   - **akse3d.no** → den norske landingssiden (`landingsside/`)
   - **akse3d.com** → den engelske landingssiden (`landingpage/`)
   - **app.akse3d.com** → selve Akse-appen (statisk build, engelsk som default)

## Beslutninger (fra brainstorming)

| Tema | Valg |
|---|---|
| i18n-mekanikk | Utvid det eksisterende `AkseTexts`-objektet (ingen nytt bibliotek) |
| Språkvalg i app | Runtime NO/EN-veksler i UI, husket i `localStorage` |
| Landingsside-struktur | Egen mappe `landingpage/` ved siden av `landingsside/` |
| App-deploy | Statisk build via `@sveltejs/adapter-static` |
| Spec-plassering | `akse/llmdocs/` (prosjektkonvensjon), **ikke** committet av LLM |

---

## Del A — Engelsk landingsside (`akse/landingpage/`)

Ny mappe parallelt med den norske `landingsside/`. Speiler strukturen:

```
landingpage/
  index.html        # oversatt kopi av landingsside/index.html
  css/style.css      # kopi (CSS er tekstfri — identisk innhold)
  js/main.js         # kopi (kun scroll-avsløring, ingen tekst)
  img/               # editor.png, plantegning.png, skisse-naerbilde.png, og-bilde.png
  og/og-bilde.html   # engelsk OG-generator
```

### Oversettelse
All brukervendt tekst i `index.html` oversettes til engelsk:
- `<html lang="en">`, engelsk `<title>` og `meta description`
- Toppmeny: «Hva er Akse?» → "What is Akse?", «Slik fungerer det» → "How it works",
  «Plantegning» → "Blueprint", «Funksjoner» → "Features", «Host selv» → "Self-host"
- Hero: «Tegn. Bygg. Print.» → "Draw. Build. Print.", ingress, hero-fakta-punkter
- Alle seksjoner (Hva er Akse, Slik fungerer det, Plantegning, Grunnfigurer, Funksjoner)
- Host selv-seksjonen: AGPL-3.0-forklaring, de tre stegene, lisens-notisen
- CTA og footer («En Skaperiet tjeneste» beholdes som merkevare; resten oversettes)

### Domene-/språklenker
- I `landingsside/index.html` (norsk): en diskret «English»-lenke i topp og/eller footer → `https://akse3d.com`
- I `landingpage/index.html` (engelsk): en «Norsk»-lenke → `https://akse3d.no`
- Knappene «Åpne Akse / Open Akse» peker på `https://app.akse3d.com` i den engelske
  versjonen (den norske beholder `https://skaperiet.no/akse`).

### Engelsk OG-bilde
`landingpage/og/og-bilde.html` er en kopi av den norske generatoren med engelsk tekst
("Draw. Build. Print.", engelsk undertekst, "Free · Open source · In your browser").
Rendres til `landingpage/img/og-bilde.png` (1200×630) med headless Chrome (samme
kommando som dokumentert i den norske generatoren). `<head>` får engelske OG/Twitter-
tagger med `og:url=https://akse3d.com/` og absolutt bilde-URL.

### Kjent avgrensning (ikke blokkerende)
`editor.png` og `plantegning.png` er skjermbilder av det **norske** UI-et. De beholdes
i første versjon av den engelske landingssiden og regenereres som engelske skjermbilder
**etter** at Del B er ferdig (da finnes en engelsk app å skjermdumpe). Skjermbildene
viser verktøyet uansett språk, så dette stopper ikke lanseringen.

---

## Del B — App-i18n (`@skaperiet/akse`)

### Utvidet `AkseTexts`
`src/lib/texts.ts` utvides fra ~12 nøkler til hele UI-settet (~120–150 strenger),
gruppert etter område for oversikt:

- `topbar*` — prosjektnavn-placeholder, knapptitler (nytt, guide, åpne, lagre, angre,
  gjør om, kopier, lim inn, klon, eksporter STL, tema), «Ta en kopi», delt-prosjekt-banner
- `shape*` — figurnavn (Kube/Box, Sylinder/Cylinder, Kule/Sphere, Kjegle/Cone,
  Pyramide/Pyramid, Kile/Wedge, Smultring/Torus) + bibliotek-faner (Tegning, Plantegning, Tekst)
- `transform*` — seksjonsoverskrifter (Posisjon, Rotasjon, Størrelse, Modus, Farge,
  Gruppe-posisjon/-størrelse), justeringsetiketter (9 stk), egendefinert farge
- `plantegning*` — verktøyetiketter (Velg, Rektangel, …, Polygon), Grupper/Avgrupper,
  trekant-/polygon-presets, justeringsknapper
- `scribble*` — tegn/visk/angre/gjør om-titler
- `modal*` — Åpne-/Lagre-modal: seksjonstitler, knapper, beskrivelser, feilmeldinger
- `guideChrome*` — guideboblens UI (lukk, vis steg, «Forstått, gå videre» osv.)
- (eksisterende `cloud*`/`disk*`/`download*` beholdes)

To komplette ordbøker eksporteres: `NB_TEXTS` (norsk; dagens `DEFAULT_TEXTS` omdøpt/utvidet)
og `EN_TEXTS` (engelsk). En `type AkseLocale = 'no' | 'en'`.

### Reaktivt språk
Dagens `setAkseConfig({ texts: resolvedTexts })` settes **én gang** og er ikke reaktiv.
Endres til en reaktiv modell:

- En `$state`-holder for aktiv `locale` lever i Akse-config/context.
- `texts` eksponeres som en getter / `$derived` som velger ordbok ut fra `locale` og
  fletter host-overstyringer over: `resolveTexts(locale, overrides)`.
- Når `locale` endres, re-renderes alle komponenter som leser `config.texts.*`.

Konkret kontrakt (detaljer avklares i planen):
```ts
type AkseLocale = 'no' | 'en';
function resolveTexts(locale: AkseLocale, overrides?: Partial<AkseTexts>): AkseTexts;
// AkseConfig får: locale (reaktiv), setLocale(l), og texts som derived getter.
```

### `<Akse>`-prop + persistens
- Ny prop `locale?: AkseLocale` — **initiell** default (standalone .com setter `"en"`).
- Veksleren skriver valget til `localStorage['akse-locale']`.
- Ved oppstart: `localStorage` vinner over prop-default hvis satt; ellers brukes prop;
  ellers `'no'`. (localStorage leses kun i browser — appen er `ssr=false`.)
- Host-overstyringer (`texts`-prop, `Partial<AkseTexts>`) flettes over den aktive ordboken.

### Språkveksler i UI
En NO/EN-knapp i `TopBar.svelte` (f.eks. ved tema-knappen) som kaller `config.setLocale(...)`.

### Komponentrefaktorering
De ~18 komponentene under `src/lib/components/` får hardkodede norske strenger erstattet
med `config.texts.*`-oppslag. Filer berørt (fra kartlegging): `TopBar`, `Akse`,
`ShapeLibrary`, `TransformPanel`, modalene, `ScribbleEditor`, `PlantegningToolbar`,
`PlantegningPropertyPanel`, `AkseGuideRunner` m.fl.

### Guider (sekundært)
Demo-guidene i `src/routes/+page.svelte` har hardkodet norsk markdown. For den engelske
standalone-appen leverer standalone-ruten **engelske** guide-definisjoner når `locale==='en'`.
Guide-*innhold* er host-data (ikke pakke-kjerne), så dette lever i ruten, ikke i `texts.ts`.
Lav prioritet — UI-chrome (Del B over) oversettes uansett.

---

## Del C — Standalone statisk deploy (app.akse3d.com)

### Adapter
- Installer `@sveltejs/adapter-static` (kun `adapter-auto` finnes i dag).
- `svelte.config.js`: bytt til `adapter-static`. Siden `+layout.js` har `ssr = false`,
  brukes **SPA-fallback-modus**: `adapter({ fallback: 'index.html' })`, og `prerender`
  forblir `false`. Appen er klient-only og lagrer i `localStorage` → ingen server trengs.
- Biblioteks-pakking (`npm run package` via `svelte-package`) påvirkes **ikke** av
  adapter-byttet — adapteren styrer bare `vite build` (app-bygget).

### Standalone-default
`src/routes/+page.svelte` (eller en dedikert variant for .com) setter `<Akse locale="en">`
som default for app.akse3d.com. Brukeren kan fortsatt bytte via veksleren.

### Bygg og hosting
- `npm run build` → statiske filer i `build/`.
- Hostes på vilkårlig statisk host (CDN / S3 / Nginx). Subdomenet `app.akse3d.com`
  peker dit.
- Landingssidene er allerede statiske: `akse3d.no` → `landingsside/`,
  `akse3d.com` → `landingpage/`.

### Deploy-guide
Kort guide i `akse/llmdocs/` som dokumenterer domene-kartet, byggekommandoene og et
Nginx/statisk-host-eksempel. DNS-oppsett og serverprovisjonering er Joachims ansvar
(utenfor kodebasen).

---

## Implementasjonsrekkefølge

1. **Plan 1 — Engelsk landingsside (Del A).** Rask, selvstendig, avhenger ikke av appen.
2. **Plan 2 — App-i18n + statisk deploy (Del B + C).** Den store jobben.
   Etter at denne er ferdig: regenerer engelske skjermbilder til landingssiden (Del A-flagget).

Hver plan får sin egen `writing-plans`-syklus.

## Testing

- **Landingsside:** headless-Chrome skjermbilde av engelsk side (topp + Host selv + footer),
  lenkesjekk (NO↔EN, app-knapper), og at OG-bildet rendrer.
- **App-i18n:** `npm run build` grønt; veksleren bytter **alle** synlige strenger;
  `localStorage` husker valget over reload; host-overstyring fungerer fortsatt;
  hver berørt komponent stikkprøves i EN.
- **Deploy:** `npm run build` produserer `build/` med `index.html`-fallback; appen laster
  og fungerer servert som statiske filer (lokal `npx serve build` e.l.).

## Avgrensninger / flagg

- Engelske skjermbilder til landingssiden lages **etter** Del B.
- Guide-innhold på engelsk er sekundært (UI-chrome oversettes uansett).
- DNS/serveroppsett for domenene er utenfor kodebasen (dokumenteres i deploy-guiden).
- LLM committer ikke til git (prosjektkonvensjon) — Joachim committer selv.
