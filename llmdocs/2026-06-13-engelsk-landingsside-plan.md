# Engelsk landingsside (Plan 1 av 2) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** En engelsk versjon av Akse-landingssiden i `akse/landingpage/`, parallelt med den norske `akse/landingsside/`, klar for å serveres på akse3d.com.

**Architecture:** Statisk HTML/CSS/JS. `landingpage/` speiler `landingsside/`: identisk CSS/JS/bilder (CSS/JS er tekstfrie), en fullstendig oversatt `index.html`, og en engelsk OG-bilde-generator som rendres til PNG med headless Chrome. App-knappene i den engelske versjonen peker på `https://app.akse3d.com`; NO↔EN-lenker binder de to språkversjonene sammen (engelsk → akse3d.no, norsk → akse3d.com).

**Tech Stack:** Ren statisk HTML/CSS/JS. Headless Chrome (`/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`) for OG-render og visuell verifisering.

**Spec:** `akse/llmdocs/2026-06-13-engelsk-akse-design.md` (Del A).

**VIKTIG — ingen commits:** Prosjektets CLAUDE.md sier at utvikleren committer selv. Ikke kjør `git add`/`git commit`. «Commit»-steg er bevisst utelatt.

**Alle stier er relative til repo-rota** `/Users/joachimhaagenskeie/Projects/Skaperiet/akse`.

---

## Oversettelses- og navnebeslutninger (gjelder hele planen)

Disse er bestemt her én gang så alle tasks er konsistente:

- **Plantegning → "Blueprint"** (verktøyet/feature-navnet på engelsk; oppdatert fra «Sketch» etter beslutning fra Joachim 2026-06-13 — den genererte HTML-en lenger ned i dette dokumentet er det opprinnelige utkastet og er erstattet i live-fila).
- **Figurnavn:** Kube→Box, Sylinder→Cylinder, Kule→Sphere, Kjegle→Cone, Pyramide→Pyramid, Kile→Wedge, Smultring→Torus.
- **Hurtigtaster (`<kbd>`):** behold de FAKTISKE tastene appen bruker i dag (K, S, U, J, P, I, M). De er ikke engelske mnemonikker, men landingssiden må stemme med appen slik den er nå. **Flagg:** hvis Plan 2 (app-i18n) remapper hurtigtaster til engelske mnemonikker, må disse `<kbd>`-verdiene oppdateres.
- **Desimaltegn:** engelsk bruker punktum (0.1 / 22.5°), ikke komma.
- **«Helt på norsk»** gir ikke mening på engelsk og erstattes med «Free to use» (hero) / «Free» (OG-chip).
- **Merkevare beholdes:** «Skaperiet», «Akse», «En Skaperiet tjeneste» → «A Skaperiet service».
- **App-knapper** (engelsk side): `https://app.akse3d.com`. **GitHub/lisens-lenker** beholdes uendret.

---

### Task 1: Skaffold `landingpage/` (kopier tekstfrie ressurser)

**Files:**
- Create (kopi): `landingpage/css/style.css`, `landingpage/js/main.js`, `landingpage/img/*`

- [ ] **Step 1: Kopier css, js og img fra den norske siden**

Kjør fra repo-rota:

```bash
mkdir -p landingpage
cp -R landingsside/css landingpage/css
cp -R landingsside/js landingpage/js
cp -R landingsside/img landingpage/img
```

CSS-en inneholder ingen tekst (kun klasser/farger), og `main.js` er kun scroll-avsløring — begge brukes uendret. Bildene kopieres som de er; `landingpage/img/og-bilde.png` blir overskrevet i Task 3.

- [ ] **Step 2: Verifiser kopien**

```bash
ls landingpage/css/style.css landingpage/js/main.js && ls landingpage/img/
```

Forventet: `style.css`, `main.js` finnes, og `img/` inneholder `editor.png`, `plantegning.png`, `skisse-naerbilde.png`, `og-bilde.png`.

---

### Task 2: Engelsk `landingpage/index.html`

**Files:**
- Create: `landingpage/index.html`

- [ ] **Step 1: Opprett `landingpage/index.html` med EKSAKT dette innholdet**

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Akse — 3D modelling for kids and teens</title>
  <meta name="description" content="Akse is a free 3D modelling tool for kids and teens. Build with primitive shapes, draw 2D sketches and export STL files ready for 3D printing.">

  <!-- OpenGraph / sharing -->
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Akse">
  <meta property="og:locale" content="en_US">
  <meta property="og:url" content="https://akse3d.com/">
  <meta property="og:title" content="Akse — Draw. Build. Print.">
  <meta property="og:description" content="A 3D modelling tool for kids and teens. Free, open source and right in your browser — with STL export ready for the 3D printer.">
  <meta property="og:image" content="https://akse3d.com/img/og-bilde.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="Akse — Draw. Build. Print. 3D modelling for kids and teens.">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="Akse — Draw. Build. Print.">
  <meta name="twitter:description" content="A 3D modelling tool for kids and teens. Free, open source and right in your browser — with STL export ready for the 3D printer.">
  <meta name="twitter:image" content="https://akse3d.com/img/og-bilde.png">

  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Baloo+2:wght@500;600;700;800&family=Schibsted+Grotesk:ital,wght@0,400;0,500;0,600;0,700;1,400&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="css/style.css">
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Cpath d='M32 4 60 18v28L32 60 4 46V18z' fill='%234a90e2'/%3E%3Cpath d='M32 4 60 18 32 32 4 18z' fill='%236aa9ec'/%3E%3Cpath d='M32 32v28L4 46V18z' fill='%233a7bc8'/%3E%3C/svg%3E">
</head>
<body>

  <!-- ====== Top bar ====== -->
  <header class="topbar">
    <div class="brand-gruppe">
      <a class="brand-ikon" href="#topp" aria-label="Akse — to top">
        <svg class="brand-kube" viewBox="0 0 64 64" aria-hidden="true">
          <path d="M32 4 60 18v28L32 60 4 46V18z" fill="#e3edf9"/>
          <path d="M32 4 60 18 32 32 4 18z" fill="#ffffff"/>
          <path d="M32 32v28L4 46V18z" fill="#c9dcf4"/>
        </svg>
      </a>
      <span class="brand-tekst">
        <a class="brand-navn" href="#topp">Akse</a>
        <a class="brand-tagline" href="https://github.com/joachimhs/akse3d" target="_blank" rel="noopener">A <strong>Skaperiet</strong> service</a>
      </span>
    </div>
    <nav class="topnav" aria-label="Main menu">
      <a href="#hva">What is Akse?</a>
      <a href="#slik">How it works</a>
      <a href="#plantegning">Sketch</a>
      <a href="#funksjoner">Features</a>
      <a href="#hostselv">Self-host</a>
      <a href="https://akse3d.no" rel="noopener">Norsk</a>
    </nav>
    <a class="knapp knapp--primaer knapp--liten" href="https://app.akse3d.com" target="_blank" rel="noopener">Open Akse&nbsp;→</a>
  </header>

  <!-- ====== Hero ====== -->
  <main id="topp">
    <section class="hero">
      <div class="hero-akser" aria-hidden="true">
        <div class="akse-x"></div>
        <div class="akse-y"></div>
      </div>

      <div class="hero-tekst">
        <p class="overlinje reveal">A 3D tool for the maker space</p>
        <h1 class="reveal">
          <span class="ord ord--blaa">Draw.</span>
          <span class="ord ord--oransje">Build.</span>
          <span class="ord ord--groenn">Print.</span>
        </h1>
        <p class="ingress reveal">
          Akse is a 3D modelling tool made for kids and teens.
          Combine primitive shapes, draw your own 2D sketches
          — and export the model as an STL file, ready for the 3D printer.
        </p>
        <div class="hero-knapper reveal">
          <a class="knapp knapp--primaer" href="https://app.akse3d.com" target="_blank" rel="noopener">Try Akse for free</a>
          <a class="knapp knapp--sekundaer" href="#slik">See how it works</a>
        </div>
        <ul class="hero-fakta reveal" aria-label="Key facts">
          <li><span class="hake">✓</span> Right in your browser</li>
          <li><span class="hake">✓</span> Free to use</li>
          <li><span class="hake">✓</span> STL export for 3D printing</li>
        </ul>
      </div>

      <div class="hero-bilde reveal">
        <div class="nettleser-ramme nettleser-ramme--vippet">
          <div class="nettleser-topp" aria-hidden="true">
            <span class="dott dott--roed"></span>
            <span class="dott dott--gul"></span>
            <span class="dott dott--groenn"></span>
            <span class="adresse">app.akse3d.com</span>
          </div>
          <img src="img/editor.png" alt="The Akse editor: a blue torus-shaped 3D model with a hole, surrounded by the shape library on the left and the properties panel on the right" loading="eager">
        </div>
        <span class="maal-chip maal-chip--1" aria-hidden="true">21.5</span>
        <span class="maal-chip maal-chip--2" aria-hidden="true">34.5</span>
        <span class="maal-chip maal-chip--3" aria-hidden="true">H: 10 mm</span>
        <span class="hull-sirkel" aria-hidden="true"></span>
      </div>
    </section>

    <!-- ====== What is Akse? ====== -->
    <section class="seksjon seksjon--hva" id="hva">
      <div class="seksjon-indre seksjon-indre--smal">
        <p class="seksjon-nr reveal">01 / What is Akse?</p>
        <h2 class="reveal">3D modelling <em>anyone</em> can master</h2>
        <p class="brodtekst reveal">
          Akse means <strong>axis</strong> — as in X, Y and Z. That's the whole idea:
          a tool where kids and teens learn to think in three dimensions, without
          drowning in advanced menus. You build models by placing and shaping
          primitive shapes — or by drawing your own outline — and everything is
          measured in real millimetres, so what you see on screen is what you hold
          in your hand after printing.
        </p>
        <p class="brodtekst reveal">
          Akse is made by <strong>Skaperiet</strong>, a maker space for kids and
          teens, and is used in courses and workshops where the path from idea to
          finished 3D print should be as short as possible. Everything runs right
          in the browser — nothing to install.
        </p>
        <div class="hva-kort reveal">
          <div class="kort">
            <span class="kort-ikon" aria-hidden="true">🧒</span>
            <h3>For kids and teens</h3>
            <p>Simple tools, clear words and big buttons. Designed for curious hands — on both computer and tablet.</p>
          </div>
          <div class="kort">
            <span class="kort-ikon" aria-hidden="true">📏</span>
            <h3>Real millimetres</h3>
            <p>All measurements are in mm. What the kids draw matches what comes out of the 3D printer.</p>
          </div>
          <div class="kort">
            <span class="kort-ikon" aria-hidden="true">🖨️</span>
            <h3>Ready to print</h3>
            <p>One click exports the whole project as an STL file — the format every 3D printer understands.</p>
          </div>
        </div>
      </div>
    </section>

    <!-- ====== How it works ====== -->
    <section class="seksjon seksjon--slik" id="slik">
      <div class="seksjon-indre">
        <p class="seksjon-nr reveal">02 / How it works</p>
        <h2 class="reveal">From idea to 3D print in three steps</h2>

        <ol class="steg-liste">
          <li class="steg reveal">
            <span class="steg-tall" aria-hidden="true">1</span>
            <div class="steg-figur" aria-hidden="true">
              <svg viewBox="0 0 120 90">
                <g class="steg1-kube">
                  <path d="M40 22 70 35v26L40 74 10 61V35z" fill="var(--blaa)"/>
                  <path d="M40 22 70 35 40 48 10 35z" fill="#6aa9ec"/>
                  <path d="M40 48v26L10 61V35z" fill="#3a7bc8"/>
                </g>
                <g class="steg1-sylinder">
                  <rect x="78" y="38" width="32" height="28" fill="var(--groenn)"/>
                  <ellipse cx="94" cy="66" rx="16" ry="6" fill="#1f8b4d"/>
                  <ellipse cx="94" cy="38" rx="16" ry="6" fill="#54c98a"/>
                </g>
              </svg>
            </div>
            <h3>Build with shapes</h3>
            <p>
              Choose from box, cylinder, sphere, cone, pyramid, wedge and torus
              — or draw your own outline with freehand drawing, 3D text and
              sketches. Shapes land right on the work plane.
            </p>
          </li>
          <li class="steg reveal">
            <span class="steg-tall" aria-hidden="true">2</span>
            <div class="steg-figur" aria-hidden="true">
              <svg viewBox="0 0 120 90">
                <ellipse cx="60" cy="46" rx="34" ry="24" fill="var(--blaa)"/>
                <ellipse class="steg2-hull" cx="60" cy="46" rx="13" ry="9" fill="var(--papir)" stroke="var(--oransje)" stroke-width="3" stroke-dasharray="6 5"/>
              </svg>
            </div>
            <h3>Shape and combine</h3>
            <p>
              Move, rotate and scale with millimetre precision and smart snapping.
              Set a shape to <strong>hole</strong> mode and it cuts through the
              others — perfect for screw holes, windows and secret compartments.
            </p>
          </li>
          <li class="steg reveal">
            <span class="steg-tall" aria-hidden="true">3</span>
            <div class="steg-figur" aria-hidden="true">
              <svg viewBox="0 0 120 90">
                <rect x="34" y="14" width="52" height="64" rx="6" fill="#fff" stroke="var(--blekk)" stroke-width="3"/>
                <text x="60" y="52" text-anchor="middle" font-size="16" font-weight="bold" fill="var(--blaa)" font-family="inherit">STL</text>
                <path class="steg3-pil" d="M60 58v14m0 0-7-7m7 7 7-7" stroke="var(--groenn)" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
            </div>
            <h3>Export and print</h3>
            <p>
              Press the <strong>STL</strong> button and the whole model downloads
              as a single print-ready file. You can also import STL files others
              have made and build on them.
            </p>
          </li>
        </ol>
      </div>
    </section>

    <!-- ====== Sketch ====== -->
    <section class="seksjon seksjon--plantegning" id="plantegning">
      <div class="seksjon-indre">
        <p class="seksjon-nr seksjon-nr--lys reveal">03 / The sketch tool</p>
        <h2 class="reveal">Sketch: draw in 2D, <span class="uthev">get 3D</span></h2>
        <p class="brodtekst brodtekst--lys reveal">
          The most powerful tool in Akse is <strong>Sketch</strong> — a dedicated
          drawing board where you draw the shape from above on millimetre paper,
          and lift it into a 3D model with one click.
        </p>

        <div class="plantegning-grid">
          <figure class="plantegning-bilde plantegning-bilde--stor reveal">
            <img src="img/plantegning.png" alt="The Sketch editor: a toolbar with rectangle, circle, ellipse, triangle and polygon on the left, a sketch of a circle with a hole in the middle, and a live 3D preview at the bottom right">
            <figcaption>The drawing board with tools, properties and a live 3D preview.</figcaption>
          </figure>
          <figure class="plantegning-bilde plantegning-bilde--liten reveal">
            <img src="img/skisse-naerbilde.png" alt="Close-up of a sketch: a blue circle and triangle, an orange dashed hole, and blue dimension lines showing distances in millimetres">
            <figcaption>Distances between grouped shapes are shown and edited directly in the sketch.</figcaption>
          </figure>

          <ul class="plantegning-punkter">
            <li class="reveal">
              <h3><span class="punkt-ikon" aria-hidden="true">▭</span> Seven drawing tools</h3>
              <p>Rectangle, rounded rectangle, circle, ellipse, triangle and polygon — each with its own keyboard shortcut, so your hands learn the tool.</p>
            </li>
            <li class="reveal">
              <h3><span class="punkt-ikon punkt-ikon--oransje" aria-hidden="true">◌</span> Solid or hole</h3>
              <p>Each shape can be <strong>solid</strong> (blue) or a <strong>hole</strong> (orange, dashed). Holes are cut out of the model — that's how you make a key fob in under a minute, for example.</p>
            </li>
            <li class="reveal">
              <h3><span class="punkt-ikon" aria-hidden="true">↔</span> Group with distance guides</h3>
              <p>Group shapes and the distance between them shows as editable measurements — type in exact numbers, and the shapes stay together when you move and scale them.</p>
            </li>
            <li class="reveal">
              <h3><span class="punkt-ikon punkt-ikon--groenn" aria-hidden="true">⬆</span> Make a 3D model</h3>
              <p>Choose a <strong>3D height</strong> in millimetres and press “Make 3D model”. The preview shows the result before you commit — and you can always go back and edit the sketch.</p>
            </li>
          </ul>
        </div>
      </div>
    </section>

    <!-- ====== Building blocks ====== -->
    <section class="seksjon seksjon--figurer" id="figurer">
      <div class="seksjon-indre">
        <p class="seksjon-nr reveal">04 / The building blocks</p>
        <h2 class="reveal">Seven primitive shapes. Endless possibilities.</h2>
        <p class="brodtekst reveal">
          Everything in Akse starts with simple shapes. Combine them as solid
          blocks or holes, and they grow into spaceships, jewellery, name tags and
          spare parts. Each shape has its own key on the keyboard.
        </p>

        <ul class="figur-grid">
          <li class="figur-kort reveal">
            <svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 8 54 19v22L32 52 10 41V19z" fill="var(--blaa)"/><path d="M32 8 54 19 32 30 10 19z" fill="#6aa9ec"/><path d="M32 30v22L10 41V19z" fill="#3a7bc8"/></svg>
            <h3>Box</h3><kbd>K</kbd>
          </li>
          <li class="figur-kort reveal">
            <svg viewBox="0 0 64 64" aria-hidden="true"><rect x="16" y="16" width="32" height="32" fill="var(--blaa)"/><ellipse cx="32" cy="48" rx="16" ry="7" fill="#3a7bc8"/><ellipse cx="32" cy="16" rx="16" ry="7" fill="#6aa9ec"/></svg>
            <h3>Cylinder</h3><kbd>S</kbd>
          </li>
          <li class="figur-kort reveal">
            <svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="22" fill="var(--blaa)"/><ellipse cx="25" cy="25" rx="8" ry="5" fill="#6aa9ec" transform="rotate(-30 25 25)"/></svg>
            <h3>Sphere</h3><kbd>U</kbd>
          </li>
          <li class="figur-kort reveal">
            <svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 8 50 48H14z" fill="var(--blaa)"/><ellipse cx="32" cy="48" rx="18" ry="7" fill="#3a7bc8"/></svg>
            <h3>Cone</h3><kbd>J</kbd>
          </li>
          <li class="figur-kort reveal">
            <svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 8 54 48H10z" fill="var(--blaa)"/><path d="M32 8 54 48 32 42z" fill="#3a7bc8"/></svg>
            <h3>Pyramid</h3><kbd>P</kbd>
          </li>
          <li class="figur-kort reveal">
            <svg viewBox="0 0 64 64" aria-hidden="true"><path d="M10 50V22l44 28z" fill="var(--blaa)"/><path d="M10 50h44L10 22z" fill="#3a7bc8" opacity=".45"/></svg>
            <h3>Wedge</h3><kbd>I</kbd>
          </li>
          <li class="figur-kort reveal">
            <svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="22" fill="var(--blaa)"/><circle cx="32" cy="32" r="9" fill="var(--papir)"/></svg>
            <h3>Torus</h3><kbd>M</kbd>
          </li>
          <li class="figur-kort figur-kort--pluss reveal">
            <svg viewBox="0 0 64 64" aria-hidden="true"><text x="32" y="40" text-anchor="middle" font-size="22" font-weight="bold" fill="var(--blaa)" font-family="inherit">Aa</text></svg>
            <h3>…and 3D text, freehand drawing and STL import</h3>
          </li>
        </ul>
      </div>
    </section>

    <!-- ====== Features ====== -->
    <section class="seksjon seksjon--funksjoner" id="funksjoner">
      <div class="seksjon-indre">
        <p class="seksjon-nr reveal">05 / Features</p>
        <h2 class="reveal">Small tool. Big possibilities.</h2>

        <ul class="funksjon-grid">
          <li class="funksjon reveal">
            <h3>📐 Millimetre precision</h3>
            <p>Move with snapping at 0.1 / 0.5 / 1 / 10 mm, and rotate with snapping at 1° / 22.5° / 45° / 90°. Measurements show directly on the model and can be edited with the keyboard.</p>
          </li>
          <li class="funksjon reveal">
            <h3>🕳️ Boolean holes</h3>
            <p>Any shape can be set to “hole” mode and cut out of the model. Screw holes, letter slots and peepholes — without advanced CAD.</p>
          </li>
          <li class="funksjon reveal">
            <h3>💾 Save where you like</h3>
            <p>Save projects in the cloud with a Skaperiet account, or as a file on your own machine. Projects are small JSON files that are easy to share.</p>
          </li>
          <li class="funksjon reveal">
            <h3>↩️ Safe to experiment</h3>
            <p>Full undo and redo history (Ctrl+Z / Ctrl+Shift+Z), copy and paste, and duplicate with Ctrl+D to create patterns.</p>
          </li>
          <li class="funksjon reveal">
            <h3>🎨 Colours and themes</h3>
            <p>Eight fresh colours for your shapes, and both light and dark themes in the editor — for late nights at the maker space.</p>
          </li>
          <li class="funksjon reveal">
            <h3>👆 Mouse or touch</h3>
            <p>Full mouse support with handles and shortcuts — and a simplified touch layout that works well on tablets.</p>
          </li>
        </ul>
      </div>
    </section>

    <!-- ====== Self-host ====== -->
    <section class="seksjon seksjon--hostselv" id="hostselv">
      <div class="seksjon-indre seksjon-indre--smal">
        <p class="seksjon-nr reveal">06 / Self-host</p>
        <h2 class="reveal">Open source — run Akse anywhere</h2>
        <p class="brodtekst reveal">
          Akse is free software under the <strong>AGPL-3.0</strong> licence, and the
          entire source code is openly available on
          <a href="https://github.com/joachimhs/akse3d" target="_blank" rel="noopener">GitHub</a>.
          Schools, maker spaces and the curious can run their own Akse — completely
          free. Here's how to get started:
        </p>

        <ol class="host-steg">
          <li class="reveal">
            <h3><span class="host-tall" aria-hidden="true">1</span> Get the source code</h3>
            <p>You'll need <a href="https://nodejs.org" target="_blank" rel="noopener">Node.js</a> (version 22 or newer) and git on your machine.</p>
            <pre class="kommando"><code>git clone https://github.com/joachimhs/akse3d.git
cd akse3d</code></pre>
          </li>
          <li class="reveal">
            <h3><span class="host-tall" aria-hidden="true">2</span> Install and run</h3>
            <pre class="kommando"><code>npm install
npm run dev</code></pre>
            <p>Open <strong>http://localhost:5173</strong> in your browser — your own Akse runs there. Projects are saved locally in the browser.</p>
          </li>
          <li class="reveal">
            <h3><span class="host-tall" aria-hidden="true">3</span> Embed in your own website</h3>
            <p>
              Akse is also a Svelte package (<code class="inline-kode">@skaperiet/akse</code>)
              that can be embedded in your own websites with your own storage
              backend through simple ports. See the
              <a href="https://github.com/joachimhs/akse3d#readme" target="_blank" rel="noopener">README on GitHub</a>
              for details.
            </p>
          </li>
        </ol>

        <p class="host-lisens reveal">
          AGPL-3.0 means Akse is free to use, modify and host — as long as your
          version also shares its source code. Want to use Akse in a closed,
          commercial solution? Skaperiet offers a
          <a href="https://github.com/joachimhs/akse3d/blob/main/LICENSE-COMMERCIAL.md" target="_blank" rel="noopener">commercial licence</a>.
        </p>
      </div>
    </section>

    <!-- ====== CTA ====== -->
    <section class="seksjon seksjon--cta">
      <div class="seksjon-indre seksjon-indre--smal cta-boks reveal">
        <h2>Ready to build something?</h2>
        <p>
          Akse is free and runs right in your browser.
          Start with a box — see where it goes.
        </p>
        <a class="knapp knapp--primaer knapp--stor" href="https://app.akse3d.com" target="_blank" rel="noopener">Open the Akse editor</a>
        <p class="cta-liten">Works in all modern browsers · No installation</p>
      </div>
    </section>
  </main>

  <!-- ====== Footer ====== -->
  <footer class="bunn">
    <div class="seksjon-indre bunn-indre">
      <div class="bunn-brand">
        <span class="brand-ikon" aria-hidden="true">
          <svg class="brand-kube" viewBox="0 0 64 64">
            <path d="M32 4 60 18v28L32 60 4 46V18z" fill="#e3edf9"/>
            <path d="M32 4 60 18 32 32 4 18z" fill="#ffffff"/>
            <path d="M32 32v28L4 46V18z" fill="#c9dcf4"/>
          </svg>
        </span>
        <span class="brand-tekst">
          <span class="bunn-navn">Akse</span>
          <a class="bunn-tagline" href="https://github.com/joachimhs/akse3d" target="_blank" rel="noopener">A <strong>Skaperiet</strong> service</a>
        </span>
      </div>
      <p>Made with maker joy by <a href="https://skaperiet.no" target="_blank" rel="noopener">Skaperiet</a> — a maker space for kids and teens.</p>
      <p class="bunn-lenker">
        <a href="https://app.akse3d.com" target="_blank" rel="noopener">Open the editor</a> ·
        <a href="https://github.com/joachimhs/akse3d" target="_blank" rel="noopener">Source code on GitHub</a> ·
        <a href="https://akse3d.no" rel="noopener">Norsk</a>
      </p>
    </div>
  </footer>

  <script src="js/main.js"></script>
</body>
</html>
```

- [ ] **Step 2: Verifiser at ingen norsk tekst gjenstår i den engelske fila**

```bash
grep -nE 'Tegn\.|Bygg\.|Hva er Akse|Funksjoner|Slik fungerer|kjegle|Kube|Smultring|Helt på norsk|Klar til|skaperverksted' landingpage/index.html
```

Forventet: **ingen treff** (exit 1). Treff betyr glemt oversettelse — fiks før du går videre. (Merkevaren «Skaperiet» og fil-/URL-strenger som `skaperiet.no` er greit og fanges ikke av dette mønsteret.)

---

### Task 3: Engelsk OG-bilde

**Files:**
- Create: `landingpage/og/og-bilde.html`
- Create (rendret): `landingpage/img/og-bilde.png` (overskriver kopien fra Task 1)

- [ ] **Step 1: Opprett `landingpage/og/og-bilde.html` med EKSAKT dette innholdet**

```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<!--
  Generator for the landing page OpenGraph image (1200x630).
  Regenerate with:
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless \
    --window-size=1200,630 --screenshot=../img/og-bilde.png og-bilde.html
-->
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Baloo+2:wght@600;700;800&family=Schibsted+Grotesk:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
  :root {
    --blaa: #4a90e2;
    --blekk: #2c3e50;
    --blekk-lys: #5d6d7e;
    --oransje: #e67e22;
    --groenn: #27ae60;
    --papir: #f7f9fc;
    --rutenett-fin: rgba(74, 144, 226, 0.07);
    --rutenett-grov: rgba(74, 144, 226, 0.16);
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1200px;
    height: 630px;
    overflow: hidden;
    font-family: "Schibsted Grotesk", sans-serif;
    color: var(--blekk);
    background-color: var(--papir);
    background-image:
      linear-gradient(var(--rutenett-grov) 1px, transparent 1px),
      linear-gradient(90deg, var(--rutenett-grov) 1px, transparent 1px),
      linear-gradient(var(--rutenett-fin) 1px, transparent 1px),
      linear-gradient(90deg, var(--rutenett-fin) 1px, transparent 1px);
    background-size: 60px 60px, 60px 60px, 12px 12px, 12px 12px;
    position: relative;
    display: flex;
    flex-direction: column;
    justify-content: center;
    padding: 0 90px;
  }

  /* X/Y axes, like on the landing page */
  .akse-x, .akse-y { position: absolute; background: rgba(74, 144, 226, 0.35); }
  .akse-x { left: 0; right: 0; bottom: 84px; height: 2px; }
  .akse-y { top: 0; bottom: 0; left: 84px; width: 2px; }

  .brand { display: flex; align-items: center; gap: 18px; margin-bottom: 38px; }
  .brand-ikon {
    display: grid; place-items: center;
    width: 86px; height: 86px;
    background: var(--blaa);
    border-radius: 22px;
    box-shadow: 0 14px 36px rgba(74, 144, 226, 0.40);
  }
  .brand-ikon svg { width: 54px; height: 54px; }
  .brand-tekst { display: flex; flex-direction: column; line-height: 1.12; }
  .brand-navn { font-family: "Baloo 2", sans-serif; font-weight: 800; font-size: 52px; }
  .brand-tagline { font-size: 22px; color: var(--blekk-lys); font-weight: 500; }
  .brand-tagline strong { color: var(--blekk); font-weight: 700; }

  h1 {
    font-family: "Baloo 2", sans-serif;
    font-weight: 800;
    font-size: 100px;
    line-height: 1.02;
    letter-spacing: -1px;
    display: flex;
    gap: 26px;
  }
  .ord--blaa { color: var(--blaa); }
  .ord--oransje { color: var(--oransje); }
  .ord--groenn { color: var(--groenn); }

  .under {
    margin-top: 26px;
    font-size: 30px;
    font-weight: 500;
    color: var(--blekk-lys);
    max-width: 760px;
    line-height: 1.35;
  }
  .under strong { color: var(--blekk); }

  .chips { display: flex; gap: 14px; margin-top: 34px; }
  .chip {
    font-size: 21px;
    font-weight: 600;
    padding: 9px 20px;
    border-radius: 999px;
    background: #fff;
    border: 1.5px solid rgba(44, 62, 80, 0.14);
    box-shadow: 0 6px 18px rgba(44, 62, 80, 0.08);
  }
  .chip .hake { color: var(--groenn); margin-right: 6px; }

  /* Measurement chips and hole circle as decoration, from the hero */
  .maal-chip {
    position: absolute;
    font-family: "Baloo 2", sans-serif;
    font-weight: 700;
    font-size: 24px;
    color: #fff;
    background: var(--oransje);
    padding: 6px 16px;
    border-radius: 10px;
    box-shadow: 0 10px 24px rgba(230, 126, 34, 0.45);
    transform: rotate(6deg);
  }
  .maal-chip--1 { top: 84px; right: 90px; }
  .maal-chip--2 { bottom: 105px; right: 215px; background: var(--groenn); box-shadow: 0 10px 24px rgba(39, 174, 96, 0.45); transform: rotate(-5deg); }
  .hull-sirkel {
    position: absolute;
    top: 165px; right: 85px;
    width: 130px; height: 130px;
    border: 4px dashed var(--oransje);
    border-radius: 50%;
    opacity: 0.85;
  }

  /* Large decorative cube on the right */
  .deko-kube { position: absolute; right: 48px; top: 330px; width: 180px; height: 180px; filter: drop-shadow(0 24px 40px rgba(44, 62, 80, 0.25)); }
</style>
</head>
<body>
  <div class="akse-x"></div>
  <div class="akse-y"></div>

  <div class="brand">
    <span class="brand-ikon">
      <svg viewBox="0 0 64 64">
        <path d="M32 4 60 18v28L32 60 4 46V18z" fill="#e3edf9"/>
        <path d="M32 4 60 18 32 32 4 18z" fill="#ffffff"/>
        <path d="M32 32v28L4 46V18z" fill="#c9dcf4"/>
      </svg>
    </span>
    <span class="brand-tekst">
      <span class="brand-navn">Akse</span>
      <span class="brand-tagline">A <strong>Skaperiet</strong> service</span>
    </span>
  </div>

  <h1>
    <span class="ord--blaa">Draw.</span>
    <span class="ord--oransje">Build.</span>
    <span class="ord--groenn">Print.</span>
  </h1>

  <p class="under">
    3D modelling for kids and teens — right in your browser,
    with <strong>STL export</strong> ready for the 3D printer.
  </p>

  <div class="chips">
    <span class="chip"><span class="hake">✓</span>Free</span>
    <span class="chip"><span class="hake">✓</span>Open source</span>
    <span class="chip"><span class="hake">✓</span>In your browser</span>
  </div>

  <svg class="deko-kube" viewBox="0 0 64 64">
    <path d="M32 4 60 18v28L32 60 4 46V18z" fill="#4a90e2"/>
    <path d="M32 4 60 18 32 32 4 18z" fill="#6aa9ec"/>
    <path d="M32 32v28L4 46V18z" fill="#3a7bc8"/>
  </svg>
  <span class="maal-chip maal-chip--1">21.5</span>
  <span class="maal-chip maal-chip--2">H: 10 mm</span>
  <span class="hull-sirkel"></span>
</body>
</html>
```

- [ ] **Step 2: Render OG-bildet til PNG**

Kjør fra `landingpage/og/`:

```bash
cd landingpage/og && "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --disable-gpu --window-size=1200,630 --virtual-time-budget=6000 --screenshot=../img/og-bilde.png "file://$PWD/og-bilde.html"; cd ../..
```

- [ ] **Step 3: Verifiser at bildet ble laget med riktig størrelse**

```bash
sips -g pixelWidth -g pixelHeight landingpage/img/og-bilde.png
```

Forventet: `pixelWidth: 1200`, `pixelHeight: 630`.

- [ ] **Step 4: Inspiser OG-bildet visuelt**

Les `landingpage/img/og-bilde.png` (Read-verktøyet). Forventet: «Draw. Build. Print.» i blå/oransje/grønn, logo-lockup med «A Skaperiet service», undertekst om STL-eksport, tre chips «Free / Open source / In your browser», og den dekorative kuben med måle-chips. Ingen tekst skal være avkuttet.

---

### Task 4: NO↔EN-kryss-lenke på den norske siden

**Files:**
- Modify: `landingsside/index.html` (topnav ca. linje 48–54, og footer bunn-lenker ca. linje 414–417)

- [ ] **Step 1: Legg til «English»-lenke i den norske toppmenyen**

I `landingsside/index.html`, i `<nav class="topnav" ...>`, etter linjen `<a href="#hostselv">Host selv</a>`, legg til:

```html
<a href="https://akse3d.com" rel="noopener">English</a>
```

- [ ] **Step 2: Legg til «English»-lenke i den norske footeren**

I `landingsside/index.html`, i `<p class="bunn-lenker">`, etter GitHub-lenken (linjen som slutter med `Kildekoden på GitHub</a>`), endre slik at det blir en lenke til:

Bytt:
```html
        <a href="https://github.com/joachimhs/akse3d" target="_blank" rel="noopener">Kildekoden på GitHub</a>
      </p>
```
til:
```html
        <a href="https://github.com/joachimhs/akse3d" target="_blank" rel="noopener">Kildekoden på GitHub</a> ·
        <a href="https://akse3d.com" rel="noopener">English</a>
      </p>
```

- [ ] **Step 3: Verifiser begge lenkene**

```bash
grep -c 'href="https://akse3d.com"' landingsside/index.html
```

Forventet: `2` (én i topnav, én i footer).

---

### Task 5: Sluttverifisering (headless Chrome + lenkesjekk)

**Files:** Ingen endringer — kun verifisering.

- [ ] **Step 1: Lenkesjekk på den engelske siden**

```bash
echo "app-knapper (forvent 4):" && grep -c 'href="https://app.akse3d.com"' landingpage/index.html
echo "Norsk-lenker (forvent 2):" && grep -c 'href="https://akse3d.no"' landingpage/index.html
echo "ingen skaperiet.no/akse-app-knapper (forvent 0):" && grep -c 'skaperiet.no/akse' landingpage/index.html
```

Forventet: 4 app-knapper (header, hero, CTA, footer), 2 Norsk-lenker (topnav + footer), 0 `skaperiet.no/akse` (den engelske siden bruker app.akse3d.com).

- [ ] **Step 2: Ta helsides skjermbilde av den engelske siden**

`.reveal`-elementer er skjult til de scrolles inn (IntersectionObserver i `main.js`), og avsløringen respekterer `prefers-reduced-motion`. For å få ALT innhold synlig i ett skjermbilde, tving redusert bevegelse og bruk en høy viewport:

```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --disable-gpu --force-prefers-reduced-motion --window-size=1400,7600 --virtual-time-budget=6000 --screenshot=/tmp/en-landing-full.png "file://$PWD/landingpage/index.html"
```

- [ ] **Step 3: Inspiser skjermbildet**

Les `/tmp/en-landing-full.png` (Read-verktøyet). Sjekk:
1. Toppmeny: «What is Akse?», «How it works», «Sketch», «Features», «Self-host», «Norsk», og «Open Akse →»-knapp.
2. Hero: «Draw. Build. Print.», engelsk ingress, nettleser-adresse «app.akse3d.com».
3. Alle seksjoner på engelsk (01–06), figurnavn Box/Cylinder/Sphere/Cone/Pyramid/Wedge/Torus.
4. Footer: «A Skaperiet service», «Open the editor · Source code on GitHub · Norsk».

(Hvis siden er for høy for ett bilde, kropp den med Python/PIL i utsnitt slik:
`python3 -c "from PIL import Image; im=Image.open('/tmp/en-landing-full.png'); w,h=im.size; im.crop((0,0,w,h//3)).save('/tmp/en-top.png')"` og les utsnittene.)

- [ ] **Step 4: Verifiser at den norske siden fortsatt rendrer med English-lenken**

```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --disable-gpu --force-prefers-reduced-motion --window-size=1400,900 --virtual-time-budget=6000 --screenshot=/tmp/no-landing-top.png "file://$PWD/landingsside/index.html"
```

Les `/tmp/no-landing-top.png`. Forventet: toppmenyen viser nå «English» som siste lenke, ellers uendret norsk innhold.

---

## Self-review-notater (for kontrolløren)

- **Spec-dekning (Del A):** ny mappe `landingpage/` (Task 1) ✓; oversatt index.html (Task 2) ✓; engelsk OG-bilde generert med headless Chrome (Task 3) ✓; NO↔EN-lenker (Task 2 har Norsk-lenker, Task 4 har English-lenker) ✓; app-knapper → app.akse3d.com (Task 2 + Task 5-sjekk) ✓; visuell verifisering (Task 5) ✓.
- **Kjent avgrensning videreført fra spec:** `editor.png`/`plantegning.png`/`skisse-naerbilde.png` viser fortsatt norsk UI; regenereres som engelske skjermbilder etter Plan 2. Ikke blokkerende.
- **Flagg:** `<kbd>`-tastene (K/S/U/J/P/I/M) speiler appen slik den er i dag; må oppdateres hvis Plan 2 remapper hurtigtaster.
