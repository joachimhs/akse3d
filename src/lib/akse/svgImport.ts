// Copyright (C) 2026 Skaperiet (Joachim Haagen Skeie)
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * SVG-import: en tegning fra Vektor (eller et hvilket som helst annet program)
 * inn i Akse som en figur som kan ekstruderes og skrives ut.
 *
 * Resultatet er det samme formatet som Tegning bruker — flate [x0,y0,x1,y1,…]
 * i mm, sentrert om origo, y opp. Det gjør at en importert SVG kan åpnes i
 * tegneverktøyet etterpå, og at hele CSG- og STL-veien allerede er dekket.
 *
 * Selve bane-tolkningen (d-attributter, buer, transform, <rect>/<circle>/…)
 * overlates til three sin SVGLoader. Det som ligger her er mm-laget: SVG måler
 * y nedover i vilkårlige enheter, Akse måler mm oppover rundt origo.
 */

import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';

/** Punkter per kurvesegment. Samme avveining som i tegneverktøyet: nok til at
 *  en bue ser rund ut, lite nok til at en gammel maskin klarer CSG-en etterpå. */
const CURVE_DIVISIONS = 12;

/** Punkter nærmere enn dette slås sammen — under det en 0,4 mm dyse kan skrive. */
const MIN_POINT_SPACING_MM = 0.4;

/** Standard største mål når SVG-en ikke sier noe om fysisk størrelse. */
export const DEFAULT_SVG_MAX_MM = 100;

/** Tak for hvor mye geometri én import får dra med seg inn i scenen. */
export const MAX_SVG_POINTS = 20_000;

export interface SvgImportResult {
  /** Strekene i mm, sentrert om origo, y opp. */
  paths: number[][];
  widthMm: number;
  heightMm: number;
  pointCount: number;
  /** True når størrelsen er gjettet (SVG-en oppga ingen fysisk bredde). */
  scaledToFit: boolean;
}

/** Lengdeenheter SVG kan oppgi width/height i, i mm. */
const UNIT_TO_MM: Record<string, number> = {
  mm: 1,
  cm: 10,
  q: 0.25,
  in: 25.4,
  pt: 25.4 / 72,
  pc: 25.4 / 6,
};

/**
 * «210mm» → 210, «8.5in» → 215.9. Null for px, prosent og rene tall: de sier
 * ingenting om hvor stor tegningen er ment å være i virkeligheten.
 */
export function parseLengthMm(value: string | null | undefined): number | null {
  if (!value) return null;
  const m = /^\s*([0-9]*\.?[0-9]+)\s*([a-z%]*)\s*$/i.exec(value);
  if (!m) return null;
  const n = Number(m[1]);
  if (!Number.isFinite(n) || n <= 0) return null;
  const unit = m[2].toLowerCase();
  if (!unit) return null;
  const faktor = UNIT_TO_MM[unit];
  return faktor ? n * faktor : null;
}

/**
 * Hvor mange mm én brukerenhet i SVG-en er — eller null når filen ikke sier det.
 *
 * Vektor eksporterer med fysisk bredde (f.eks. `width="210mm"`), og da skal en
 * importert tegning komme inn i Akse i akkurat den størrelsen den hadde.
 * Les attributtene fra rot-taggen med regex: funksjonen skal kunne kjøres (og
 * testes) uten DOM.
 */
export function svgScaleMmPerUnit(svgText: string): number | null {
  const root = /<svg\b[^>]*>/i.exec(svgText)?.[0];
  if (!root) return null;
  const attr = (name: string) =>
    new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, 'i').exec(root)?.[1] ?? null;

  const widthMm = parseLengthMm(attr('width'));
  if (widthMm === null) return null;

  const viewBox = attr('viewBox');
  if (!viewBox) return widthMm > 0 ? 1 : null;  // uten viewBox er enheten allerede filens egen
  const tall = viewBox.trim().split(/[\s,]+/).map(Number);
  if (tall.length < 4 || !Number.isFinite(tall[2]) || tall[2] <= 0) return null;
  return widthMm / tall[2];
}

/** Fjerner punkter som ligger nærmere hverandre enn `minSpacing`. Siste punkt beholdes. */
function thinPath(path: number[], minSpacing: number): number[] {
  if (path.length < 4) return path;
  const ut: number[] = [path[0], path[1]];
  const minSq = minSpacing * minSpacing;
  for (let i = 2; i < path.length; i += 2) {
    const dx = path[i] - ut[ut.length - 2];
    const dy = path[i + 1] - ut[ut.length - 1];
    if (dx * dx + dy * dy >= minSq) ut.push(path[i], path[i + 1]);
  }
  // Sluttpunktet bærer formen (særlig på lukkede baner) — ta det med uansett.
  const sisteX = path[path.length - 2];
  const sisteY = path[path.length - 1];
  if (ut[ut.length - 2] !== sisteX || ut[ut.length - 1] !== sisteY) ut.push(sisteX, sisteY);
  return ut;
}

/**
 * Fra SVG-koordinater til Akse-mm: snu y, skaler, sentrer om origo og tynn ut.
 *
 * Skilt fra SVGLoader med vilje — dette er regnestykket som kan gå galt, og det
 * kan testes uten nettleser.
 */
export function normalizeSvgPolylines(
  polylines: number[][],
  opts: { mmPerUnit?: number | null; maxMm?: number } = {},
): SvgImportResult {
  const maxMm = opts.maxMm ?? DEFAULT_SVG_MAX_MM;
  const mmPerUnit = opts.mmPerUnit ?? null;

  // 1) y snus (SVG måler nedover), og filens egen enhet gjøres om til mm.
  const skala = mmPerUnit ?? 1;
  let vendt = polylines
    .filter((p) => p.length >= 4)
    .map((p) => {
      const ut = new Array<number>(p.length);
      for (let i = 0; i < p.length; i += 2) {
        ut[i] = p[i] * skala;
        ut[i + 1] = -p[i + 1] * skala;
      }
      return ut;
    });
  if (vendt.length === 0) {
    return { paths: [], widthMm: 0, heightMm: 0, pointCount: 0, scaledToFit: false };
  }

  // 2) Mål tegningen.
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of vendt) {
    for (let i = 0; i < p.length; i += 2) {
      if (p[i] < minX) minX = p[i];
      if (p[i] > maxX) maxX = p[i];
      if (p[i + 1] < minY) minY = p[i + 1];
      if (p[i + 1] > maxY) maxY = p[i + 1];
    }
  }
  let bredde = maxX - minX;
  let høyde = maxY - minY;

  // 3) Uten fysisk størrelse i filen er enheten ukjent — da legger vi tegningen
  //    på en håndterlig størrelse. Er den oppgitt, beholdes den, men en tegning
  //    som er større enn arbeidsplaten krympes likevel så den er til å jobbe med.
  const størst = Math.max(bredde, høyde);
  const måTilpasses = mmPerUnit === null || størst > maxMm;
  if (måTilpasses && størst > 0) {
    const f = maxMm / størst;
    vendt = vendt.map((p) => p.map((v) => v * f));
    minX *= f; maxX *= f; minY *= f; maxY *= f;
    bredde *= f; høyde *= f;
  }

  // 4) Sentrer om origo, slik tegneverktøyet lagrer sine streker.
  const senterX = (minX + maxX) / 2;
  const senterY = (minY + maxY) / 2;
  const paths: number[][] = [];
  let pointCount = 0;
  for (const p of vendt) {
    const flyttet = new Array<number>(p.length);
    for (let i = 0; i < p.length; i += 2) {
      flyttet[i] = p[i] - senterX;
      flyttet[i + 1] = p[i + 1] - senterY;
    }
    // 5) Tynn ut til slutt, når avstandene er i mm.
    const tynnet = thinPath(flyttet, MIN_POINT_SPACING_MM);
    if (tynnet.length >= 4) {
      paths.push(tynnet);
      pointCount += tynnet.length / 2;
    }
  }

  return {
    paths,
    widthMm: bredde,
    heightMm: høyde,
    pointCount,
    scaledToFit: måTilpasses,
  };
}

/**
 * Les en SVG-fil og gi strekene i mm.
 *
 * Kaster hvis filen ikke lar seg tolke som SVG. Tom liste (pointCount 0) betyr
 * at filen var gyldig, men ikke inneholdt noen baner — typisk en SVG der all
 * tekst fortsatt er tekst og ikke gjort om til kurver.
 */
export function parseSvg(svgText: string, maxMm = DEFAULT_SVG_MAX_MM): SvgImportResult {
  const data = new SVGLoader().parse(svgText);
  const polylines: number[][] = [];
  for (const path of data.paths) {
    for (const subPath of path.subPaths) {
      const points = subPath.getPoints(CURVE_DIVISIONS);
      if (points.length < 2) continue;
      const flat: number[] = [];
      for (const pt of points) flat.push(pt.x, pt.y);
      polylines.push(flat);
    }
  }
  return normalizeSvgPolylines(polylines, { mmPerUnit: svgScaleMmPerUnit(svgText), maxMm });
}
