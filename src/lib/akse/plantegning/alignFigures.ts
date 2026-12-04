// Copyright (C) 2026 Skaperiet (Joachim Haagen Skeie)
// SPDX-License-Identifier: AGPL-3.0-only
// @skaperiet/akse — justering (venstre/høyre/topp/bunn/sentrer) av flere plantegning-figurer.
//
// Justeringen måler hver figurs faktiske ytterkanter (bounding-box av polygonet),
// ikke senterpunktet `position`. Det første valgte objektet (først i `figures`)
// er ankeret og står stille; øvrige objekter justeres mot det. Grupperte figurer
// med samme `groupId` flyttes samlet som én enhet.
import type { SketchFigure } from './sketchTypes';

export type AlignMode = 'left' | 'right' | 'top' | 'bottom' | 'centerH' | 'centerV';

const r2 = (n: number) => Math.round(n * 100) / 100;

interface Box2D {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  midX: number;
  midY: number;
}

function boxOfUnit(
  unit: SketchFigure[],
  ringOf: (fig: SketchFigure) => Array<[number, number]>,
): Box2D | null {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  let any = false;
  for (const fig of unit) {
    for (const [x, y] of ringOf(fig)) {
      any = true;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (!any) return null;
  return {
    minX,
    maxX,
    minY,
    maxY,
    midX: (minX + maxX) / 2,
    midY: (minY + maxY) / 2,
  };
}

/**
 * Beregn posisjons-patch per figur for å justere `figures` etter `mode`,
 * i forhold til det første valgte objektet (`figures[0]`, eller dets gruppe).
 * `ringOf` leverer figurens ytterkontur i mm-rommet (typisk `f => polygonize(f).ring`).
 */
export function alignPatches(
  figures: SketchFigure[],
  mode: AlignMode,
  ringOf: (fig: SketchFigure) => Array<[number, number]>,
): Map<string, Partial<SketchFigure>> {
  const ut = new Map<string, Partial<SketchFigure>>();
  if (figures.length < 2) return ut;

  // Grupper til enheter i utvalgsrekkefølge (grupperte figurer flyttes samlet)
  const units: SketchFigure[][] = [];
  const groupUnit = new Map<string, SketchFigure[]>();
  for (const fig of figures) {
    if (fig.groupId) {
      let u = groupUnit.get(fig.groupId);
      if (!u) {
        u = [];
        groupUnit.set(fig.groupId, u);
        units.push(u);
      }
      u.push(fig);
    } else {
      units.push([fig]);
    }
  }
  if (units.length < 2) return ut;

  const anchor = boxOfUnit(units[0], ringOf);
  if (!anchor) return ut;

  const isX = mode === 'left' || mode === 'right' || mode === 'centerH';
  const pick = (b: Box2D) =>
    mode === 'left' ? b.minX :
    mode === 'right' ? b.maxX :
    mode === 'centerH' ? b.midX :
    mode === 'top' ? b.maxY :
    mode === 'bottom' ? b.minY :
    b.midY;

  const target = pick(anchor);

  for (let i = 1; i < units.length; i++) {
    const unit = units[i];
    const box = boxOfUnit(unit, ringOf);
    if (!box) continue;
    const delta = target - pick(box);
    if (Math.abs(delta) <= 1e-6) continue;
    for (const fig of unit) {
      ut.set(fig.id, {
        position: isX
          ? { x: r2(fig.position.x + delta), y: fig.position.y }
          : { x: fig.position.x, y: r2(fig.position.y + delta) },
      });
    }
  }

  return ut;
}
