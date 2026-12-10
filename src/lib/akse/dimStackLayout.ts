// Copyright (C) 2026 Skaperiet (Joachim Haagen Skeie)
// SPDX-License-Identifier: AGPL-3.0-only
// src/lib/akse/dimStackLayout.ts

/**
 * Skjermplassering for det flytende verktøy- og målpanelet ved siden av valgt figur.
 *
 * Panelet foretrekker venstre side av figuren (slik at det ikke dekker over
 * selve modellen), men på skjermer med lav oppløsning eller når man zoomer inn
 * havner venstresiden fort utenfor lerretet og klippes av `overflow: hidden`.
 *
 * Regelen her:
 *  1. Prøv venstre side av figuren hvis hele panelet får plass innenfor trygg sone.
 *  2. Ellers: flipp til høyre side av figuren hvis det får plass der.
 *  3. Hvis ingen av sidene har full plass (smal skjerm / kraftig zoom): velg den
 *     siden med mest plass og klem panelet helt inn i den trygge sonen.
 *  4. Vertikalt sentreres panelet på figurens anker, klemt mellom toppkontrollene
 *     og bunnmarginen.
 *
 * Ren tallregning uten DOM/Three.js slik at oppførselen kan testes direkte.
 */

export type DimStackSide = 'left' | 'right';

export interface ScreenPoint {
  x: number;
  y: number;
}

export interface DimStackViewport {
  width: number;
  height: number;
  leftInset: number;
  rightInset: number;
  topInset: number;
  bottomInset: number;
}

export interface DimStackSize {
  width: number;
  height: number;
}

export interface DimStackPlacement {
  x: number;
  y: number;
  side: DimStackSide;
}

/** Avstand i piksler mellom figurens projiserte kant og panelet. */
export const DIM_STACK_GAP_PX = 8;
/** Liten hysterese (px) så panelet ikke flimrer frem og tilbake akkurat på grensa. */
const FLIP_HYSTERESIS_PX = 12;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function placeDimStack(
  anchorLeft: ScreenPoint | null,
  anchorRight: ScreenPoint | null,
  panel: DimStackSize,
  viewport: DimStackViewport,
  previousSide: DimStackSide = 'left',
): DimStackPlacement {
  const minX = viewport.leftInset;
  const maxX = Math.max(minX, viewport.width - viewport.rightInset - panel.width);
  const minY = viewport.topInset;
  const maxY = Math.max(minY, viewport.height - viewport.bottomInset - panel.height);

  // Figuren er helt bak kameraet: legg panelet synlig øverst til venstre i trygg sone.
  if (!anchorLeft || !anchorRight) {
    return { x: minX, y: minY, side: 'right' };
  }

  const leftX = anchorLeft.x - DIM_STACK_GAP_PX - panel.width;
  const rightX = anchorRight.x + DIM_STACK_GAP_PX;

  // Hvis vi allerede står på høyre side, krev litt ekstra margin før vi hopper tilbake
  // til venstre, så det ikke flimrer ved små kamerabevegelser langs kanten.
  const leftThreshold = previousSide === 'right' ? minX + FLIP_HYSTERESIS_PX : minX;
  const fitsLeft = leftX >= leftThreshold;
  const fitsRight = rightX <= maxX;

  let side: DimStackSide;
  let rawX: number;
  let anchorY: number;

  if (fitsLeft) {
    side = 'left';
    rawX = leftX;
    anchorY = anchorLeft.y;
  } else if (fitsRight) {
    side = 'right';
    rawX = rightX;
    anchorY = anchorRight.y;
  } else {
    // Ingen av sidene har full plass: velg siden med mest tilgjengelig rom,
    // og klem panelet helt inn i synlig område.
    const leftRoom = anchorLeft.x - DIM_STACK_GAP_PX - minX;
    const rightRoom = (viewport.width - viewport.rightInset) - rightX;
    if (rightRoom > leftRoom) {
      side = 'right';
      rawX = rightX;
      anchorY = anchorRight.y;
    } else {
      side = 'left';
      rawX = leftX;
      anchorY = anchorLeft.y;
    }
  }

  const x = Math.round(clamp(rawX, minX, maxX));
  const y = Math.round(clamp(anchorY - panel.height / 2, minY, maxY));

  return { x, y, side };
}
