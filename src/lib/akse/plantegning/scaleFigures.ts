// Copyright (C) 2026 Skaperiet (Joachim Haagen Skeie)
// SPDX-License-Identifier: AGPL-3.0-only
// @skaperiet/akse — uniform skalering av flere plantegning-figurer samtidig.
//
// Én faktor treffer både størrelsene og avstandene mellom figurene, slik at hele
// utvalget vokser og krymper som ett bilde: aspektet bevares, og figurene holder
// sin innbyrdes plassering. Rotasjon er upåvirket — uniform skalering og
// rotasjon kommuterer.
import type { SketchFigure } from './sketchTypes';

export interface Point {
  x: number;
  y: number;
}

/** Minste tillatte mål på en figur etter skalering (mm). */
export const MIN_FIGURE_MM = 1;

/** Rund til 0,1 mm — samme lesbare oppløsning som resten av plantegningen. */
const r1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Figurens minste parametriske mål i mm. Brukes til å finne hvor langt ned
 * utvalget kan skaleres før den minste figuren forsvinner.
 */
export function smallestDimension(fig: SketchFigure): number {
  const kandidater: number[] = [];
  const legg = (v: number | undefined) => {
    if (v !== undefined && v > 0) kandidater.push(v);
  };
  switch (fig.kind) {
    case 'rectangle':
    case 'roundedRect':
      legg(fig.width); legg(fig.height);
      break;
    case 'triangle':
      legg(fig.width); legg(fig.height);
      break;
    case 'ellipse':
      legg(fig.radiusX); legg(fig.radiusY);
      break;
    case 'circle':
    case 'polygon':
      legg(fig.radius);
      break;
  }
  return kandidater.length > 0 ? Math.min(...kandidater) : MIN_FIGURE_MM;
}

/**
 * Minste faktor utvalget kan skaleres med før den minste figuren havner under
 * MIN_FIGURE_MM. Returnerer et tall > 0.
 */
export function minScaleFactor(selected: SketchFigure[]): number {
  let min = 0;
  for (const f of selected) {
    const d = smallestDimension(f);
    if (d > 0) min = Math.max(min, MIN_FIGURE_MM / d);
  }
  return min > 0 ? min : 0.01;
}

/**
 * Patch per figur for en uniform skalering om `anchor`.
 * Både figurens egne mål og dens avstand fra ankeret ganges med `factor`.
 */
export function uniformScalePatches(
  selected: SketchFigure[],
  factor: number,
  anchor: Point,
): Map<string, Partial<SketchFigure>> {
  const ut = new Map<string, Partial<SketchFigure>>();
  if (!(factor > 0)) return ut;

  for (const fig of selected) {
    const patch: Partial<SketchFigure> = {
      position: {
        x: r1(anchor.x + (fig.position.x - anchor.x) * factor),
        y: r1(anchor.y + (fig.position.y - anchor.y) * factor),
      },
    };

    // Alle lengdemål skaleres; rotasjon, sides, starMode og mode er uendret.
    const skaler = (verdi: number | undefined, felt: keyof SketchFigure) => {
      if (verdi === undefined) return;
      (patch as Record<string, unknown>)[felt] = r1(verdi * factor);
    };
    skaler(fig.width, 'width');
    skaler(fig.height, 'height');
    skaler(fig.cornerRadius, 'cornerRadius');
    skaler(fig.radius, 'radius');
    skaler(fig.radiusX, 'radiusX');
    skaler(fig.radiusY, 'radiusY');
    skaler(fig.innerRadius, 'innerRadius');
    // apexX er et fortegnet offset fra base-sentrum — skaleres som en lengde,
    // ellers mister trekanten formen.
    if (fig.apexX !== undefined) patch.apexX = r1(fig.apexX * factor);

    ut.set(fig.id, patch);
  }
  return ut;
}
