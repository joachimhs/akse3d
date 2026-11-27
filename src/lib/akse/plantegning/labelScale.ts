// Copyright (C) 2026 Skaperiet (Joachim Haagen Skeie)
// SPDX-License-Identifier: AGPL-3.0-only
// @skaperiet/akse — lesbare mål-etiketter i plantegningen uansett lerretstørrelse.
//
// Plantegningens SVG har viewBox i millimeter, og etikettene er satt i samme
// enhet. Det betyr at de krymper med vinduet: på en liten eller lavoppløst skjerm
// blir 2,8 mm til under 6 px, og teksten er ikke til å lese. Vi regner derfor ut
// hvor mange piksler én mm faktisk blir, og skalerer etiketten opp hvis den
// ellers ville havnet under MIN_LABEL_PX. Er det plass nok, er faktoren 1 og
// visningen uendret.

/** Minste lesbare etikett-tekst, i skjermpiksler. */
export const MIN_LABEL_PX = 10;

/**
 * Faktor å gange etikettens mm-mål med. `baseMm` er skriftstørrelsen etiketten
 * er tegnet for (2,8 for mål-etikettene, 2,2 for gruppe-guidene).
 * Returnerer alltid ≥ 1 — vi krymper aldri, bare løfter.
 */
export function labelScaleFor(baseMm: number, pxPerMm: number): number {
  if (!(pxPerMm > 0) || !(baseMm > 0)) return 1;
  return Math.max(1, MIN_LABEL_PX / (baseMm * pxPerMm));
}
