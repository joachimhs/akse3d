// Copyright (C) 2026 Skaperiet (Joachim Haagen Skeie)
// SPDX-License-Identifier: AGPL-3.0-only
// @skaperiet/akse — rotasjon av én eller flere plantegning-figurer.
//
// Én figur roterer om sitt eget anker (samme som rotasjons-feltet i
// egenskapspanelet alltid har gjort). Flere figurer roterer om midten av
// utvalget: både hver figurs egen vinkel og dens plassering rundt midten
// endres, slik at utvalget dreier som ett bilde.
import type { SketchFigure } from './sketchTypes';
import type { Point } from './scaleFigures';

/** Rund til 0,1 mm — samme lesbare oppløsning som resten av plantegningen. */
const r1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Hvor mange grader knappene på hver side av rotasjons-slideren dreier.
 * Delt av widgeten på lerretet og raden i egenskapspanelet, så de to ikke
 * kan komme i utakt.
 */
export const ROTATE_STEP_DEG = 15;

/** Vinkel inn i [0, 360). Gjør at 370° og −350° blir samme 10°. */
export function normalizeDegrees(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  const n = deg % 360;
  return n < 0 ? n + 360 : n;
}

/**
 * Patch per figur for en dreining på `deltaDeg` om `pivot`.
 *
 * Positiv vinkel er mot klokken, som `rotation`-feltet ellers i plantegningen.
 * Y peker oppover i mm-rommet, så dette er vanlig rotasjonsmatrise uten flipp.
 */
export function rotatePatches(
  figures: SketchFigure[],
  deltaDeg: number,
  pivot: Point,
): Map<string, Partial<SketchFigure>> {
  const ut = new Map<string, Partial<SketchFigure>>();
  if (!Number.isFinite(deltaDeg)) return ut;

  const rad = (deltaDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  for (const fig of figures) {
    const dx = fig.position.x - pivot.x;
    const dy = fig.position.y - pivot.y;
    ut.set(fig.id, {
      position: {
        x: r1(pivot.x + dx * cos - dy * sin),
        y: r1(pivot.y + dx * sin + dy * cos),
      },
      rotation: normalizeDegrees(fig.rotation + deltaDeg),
    });
  }
  return ut;
}
