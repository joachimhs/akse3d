// Copyright (C) 2026 Skaperiet (Joachim Haagen Skeie)
// SPDX-License-Identifier: AGPL-3.0-only
// @skaperiet/akse — gjør CSG-resultatet manifold før STL-eksport.
//
// three-bvh-csg etterlater T-kryss langs sømmene der to figurer kombineres: en
// lang kant på den ene siden møter to korte på den andre uten at de deler
// vertekser. Overflaten er geometrisk lukket — modellen ser riktig ut, og et
// plan-snitt gjennom den gir hele konturer — men topologisk teller de lange
// kantene som åpne. Slicere reagerer på nettopp det: PrusaSlicer kjører sin egen
// reparasjon (admesh) før slicing, og den reparasjonen kan tette hull i modellen.
//
// Her sveises sammenfallende vertekser, og trekanten på den lange siden av hvert
// T-kryss splittes, til hver kant deles av nøyaktig to trekanter.
//
// Kjøres kun ved eksport. Visningen trenger det ikke, og den interaktive
// rebuild-løkka skal ikke betale for det.
import * as THREE from 'three';

/** Vertekser nærmere hverandre enn dette regnes som samme punkt (mm). */
const WELD_TOL = 1e-5;
/** Hvor nær en kant en vertex må ligge for å regnes som et T-kryss (mm). */
const ON_EDGE_EPS = 1e-4;
/**
 * Hver runde re-triangulerer alle trekanter som har T-kryss. Nye kanter kan
 * avdekke flere, men det konvergerer raskt — taket er en sikkerhetsventil.
 */
const MAX_ROUNDS = 8;
/** Sikkerhetsventil: gi opp på patologisk input (importert STL med tusenvis av hull). */
const MAX_OPEN_EDGES = 20000;
/**
 * En kant med flere T-kryss enn dette er ikke et T-kryss — det er en sliver som
 * ligger langs en rekke andre vertekser. Å splitte den lager bare flere slivers.
 */
const MAX_INSERTS_PER_EDGE = 32;
/** Trekanter mindre enn dette (mm²) røres ikke; de er støy fra CSG-en. */
const MIN_TRIANGLE_AREA = 1e-9;
/** Vokser meshen mer enn dette, har noe gått galt — behold forrige tilstand. */
const MAX_GROWTH = 3;

type Vec3 = [number, number, number];
type Tri = [number, number, number];

export interface ManifoldResult {
  geometry: THREE.BufferGeometry;
  /** True hvis geometrien ble endret (ellers er `geometry` den samme som inn). */
  repaired: boolean;
  openEdgesBefore: number;
  openEdgesAfter: number;
  trianglesBefore: number;
  trianglesAfter: number;
}

/** Antall kanter som ikke deles av nøyaktig to trekanter. 0 = manifold. */
export function countOpenEdges(geometry: THREE.BufferGeometry): number {
  const { tris } = weld(geometry);
  return openEdges(tris).length;
}

/**
 * Returner en manifold utgave av geometrien. Input muteres ikke.
 * Klarer vi det ikke, returneres geometrien uendret — en eksport skal aldri
 * feile på grunn av dette.
 */
export function makeManifold(geometry: THREE.BufferGeometry): ManifoldResult {
  const uendret = (grunn: number, antall: number): ManifoldResult => ({
    geometry, repaired: false,
    openEdgesBefore: grunn, openEdgesAfter: grunn,
    trianglesBefore: antall, trianglesAfter: antall,
  });

  try {
    const { pts, tris } = weld(geometry);
    const trianglesBefore = tris.length;
    const før = openEdges(tris);
    if (før.length === 0) return uendret(0, trianglesBefore);
    if (før.length > MAX_OPEN_EDGES) return uendret(før.length, trianglesBefore);

    let fikset = tris;
    for (let runde = 0; runde < MAX_ROUNDS; runde++) {
      const neste = splitTJunctions(pts, fikset);
      if (!neste) break;
      fikset = neste;
      if (fikset.length >= trianglesBefore * MAX_GROWTH) break;  // budsjettet er brukt opp
    }

    const etter = openEdges(fikset);

    // Behold reparasjonen bare når den lønner seg. Et resultat som fortsatt er
    // like åpent, men tyngre, hjelper ingen: slicer-en reparerer det uansett, og
    // brukeren sitter igjen med en unødig stor fil. Da er originalen bedre.
    // (Veksten er allerede begrenset til MAX_GROWTH av budsjettet over.)
    const lønner = etter.length === 0 || etter.length * 2 < før.length;
    if (!lønner) return uendret(før.length, trianglesBefore);

    return {
      geometry: buildGeometry(pts, fikset),
      repaired: true,
      openEdgesBefore: før.length,
      openEdgesAfter: etter.length,
      trianglesBefore,
      trianglesAfter: fikset.length,
    };
  } catch (err) {
    console.warn('[akse] Kunne ikke gjøre geometrien manifold før eksport:', err);
    return uendret(-1, -1);
  }
}

// ── internt ──────────────────────────────────────────────────────────────────

/** Slå sammen sammenfallende vertekser og dropp degenererte trekanter. */
function weld(geometry: THREE.BufferGeometry): { pts: Vec3[]; tris: Tri[] } {
  const ng = geometry.index ? geometry.toNonIndexed() : geometry;
  const p = ng.attributes.position;
  const q = (n: number) => Math.round(n / WELD_TOL);
  const kart = new Map<string, number>();
  const pts: Vec3[] = [];
  const tris: Tri[] = [];

  const indeks = (i: number): number => {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = `${q(x)},${q(y)},${q(z)}`;
    let v = kart.get(k);
    if (v === undefined) {
      v = pts.length;
      pts.push([x, y, z]);
      kart.set(k, v);
    }
    return v;
  };

  for (let i = 0; i + 2 < p.count; i += 3) {
    const t: Tri = [indeks(i), indeks(i + 1), indeks(i + 2)];
    // To like hjørner = null areal etter sveising; slike trekanter bidrar ikke
    // til overflaten, men ødelegger kant-tellingen.
    if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) tris.push(t);
  }

  if (ng !== geometry) ng.dispose();
  return { pts, tris };
}

const kantNøkkel = (a: number, b: number): string => (a < b ? `${a}~${b}` : `${b}~${a}`);

function openEdges(tris: Tri[]): string[] {
  const antall = new Map<string, number>();
  for (const t of tris) {
    for (let e = 0; e < 3; e++) {
      const k = kantNøkkel(t[e], t[(e + 1) % 3]);
      antall.set(k, (antall.get(k) ?? 0) + 1);
    }
  }
  const ut: string[] = [];
  for (const [k, n] of antall) if (n !== 2) ut.push(k);
  return ut;
}

/**
 * Finn kanter som bare brukes av én trekant, og re-trianguler den trekanten med
 * alle verteksene som ligger midt på kantene dens. Returnerer den nye
 * trekantlista, eller null hvis ingenting måtte gjøres.
 *
 * Trianguleringen er en vifte fra trekantens tyngdepunkt. Et hjørne hadde vært
 * enklere, men punkter innskutt på en kant ut fra det hjørnet er kollineære med
 * det — og gir null-areal-trekanter. Tyngdepunktet ligger strengt inne i
 * trekanten, så alle vifteflikene får areal. Ingen flater flyttes, og viklingen
 * (og dermed normalretningen) bevares.
 */
function splitTJunctions(pts: Vec3[], tris: Tri[]): Tri[] | null {
  const antall = new Map<string, number>();
  for (const t of tris) {
    for (let e = 0; e < 3; e++) {
      const k = kantNøkkel(t[e], t[(e + 1) % 3]);
      antall.set(k, (antall.get(k) ?? 0) + 1);
    }
  }

  // Kandidatene er endepunktene på de åpne kantene: det er dem som mangler en
  // motpart, og det er dem som ligger midt på naboens lange kant.
  const kandidater: number[] = [];
  const sett = new Set<number>();
  let åpneFunnet = 0;
  for (const [k, n] of antall) {
    if (n === 2) continue;
    if (n === 1) åpneFunnet++;
    for (const v of k.split('~')) {
      const i = Number(v);
      if (!sett.has(i)) { sett.add(i); kandidater.push(i); }
    }
  }
  if (åpneFunnet === 0) return null;

  /** Kandidater som ligger strengt inne på kanten a→b, sortert langs den. */
  function påKanten(ia: number, ib: number, ic: number): number[] {
    const a = pts[ia], b = pts[ib];
    const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
    const lengde2 = abx * abx + aby * aby + abz * abz;
    if (lengde2 === 0) return [];
    const treff: Array<{ i: number; s: number }> = [];
    for (const ip of kandidater) {
      if (ip === ia || ip === ib || ip === ic) continue;
      const p = pts[ip];
      const apx = p[0] - a[0], apy = p[1] - a[1], apz = p[2] - a[2];
      const s = (apx * abx + apy * aby + apz * abz) / lengde2;
      if (s <= 0 || s >= 1) continue;
      const dx = apx - s * abx, dy = apy - s * aby, dz = apz - s * abz;
      if (Math.hypot(dx, dy, dz) > ON_EDGE_EPS) continue;
      treff.push({ i: ip, s });
      if (treff.length > MAX_INSERTS_PER_EDGE) return [];  // patologisk — la kanten være
    }
    treff.sort((x, y) => x.s - y.s);
    return treff.map((t) => t.i);
  }

  /** Areal, til å kjenne igjen slivers som ikke tåler å bli splittet. */
  function areal(t: Tri): number {
    const a = pts[t[0]], b = pts[t[1]], c = pts[t[2]];
    const ax = b[0] - a[0], ay = b[1] - a[1], az = b[2] - a[2];
    const bx = c[0] - a[0], by = c[1] - a[1], bz = c[2] - a[2];
    return Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) / 2;
  }

  const ut: Tri[] = [];
  let bygdOm = 0;
  // Budsjett håndhevet underveis: når det er brukt opp, kopieres resten uendret
  // videre. Da beholder vi det som allerede er reparert i stedet for å kaste
  // hele runden.
  const budsjett = tris.length * MAX_GROWTH;

  for (const t of tris) {
    if (ut.length >= budsjett || areal(t) < MIN_TRIANGLE_AREA) {
      ut.push(t);
      continue;
    }
    // Randen rundt trekanten, med innskutte punkter i rekkefølge.
    const rand: number[] = [];
    let ekstra = 0;
    for (let e = 0; e < 3; e++) {
      const ia = t[e], ib = t[(e + 1) % 3], ic = t[(e + 2) % 3];
      rand.push(ia);
      // Bare kanter uten motpart kan ha T-kryss; hopp over resten (billigere,
      // og unngår å splitte en kant som allerede er korrekt paret).
      if (antall.get(kantNøkkel(ia, ib)) === 2) continue;
      const midt = påKanten(ia, ib, ic);
      rand.push(...midt);
      ekstra += midt.length;
    }

    if (ekstra === 0) {
      ut.push(t);
      continue;
    }
    const a = pts[t[0]], b = pts[t[1]], c = pts[t[2]];
    const senter = pts.length;
    pts.push([(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3]);
    for (let i = 0; i < rand.length; i++) {
      ut.push([senter, rand[i], rand[(i + 1) % rand.length]]);
    }
    bygdOm++;
  }

  return bygdOm === 0 ? null : ut;
}

function buildGeometry(pts: Vec3[], tris: Tri[]): THREE.BufferGeometry {
  const pos = new Float32Array(tris.length * 9);
  for (let i = 0; i < tris.length; i++) {
    for (let v = 0; v < 3; v++) {
      const p = pts[tris[i][v]];
      pos[i * 9 + v * 3] = p[0];
      pos[i * 9 + v * 3 + 1] = p[1];
      pos[i * 9 + v * 3 + 2] = p[2];
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  // Uindeksert geometri gir flate fasettnormaler — det er det STL-formatet vil ha.
  g.computeVertexNormals();
  return g;
}
