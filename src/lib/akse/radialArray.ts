// Copyright (C) 2026 Skaperiet (Joachim Haagen Skeie)
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Rund kopiering: legg kopier av utvalget jevnt fordelt rundt et punkt.
 *
 * Det meste som er verdt å lage og som ser imponerende ut — snøkrystaller,
 * stjerner, kranser, tannhjul — er det samme elementet gjentatt rundt en
 * midte. For hånd krever det at man regner ut vinkler og posisjoner for hver
 * eneste kopi, og da blir det med den ene.
 *
 * Alt regnes i brukerens rom: x til høyre, y innover, z opp, millimeter, og
 * vinkler i grader mot klokken om den loddrette aksen.
 */
import type { Shape } from '$lib/models';

export interface Point2 {
  x: number;
  y: number;
}

/** Aksen kopiene dreier om: 0 = x, 1 = y, 2 = z (opp). */
export type RadialAxis = 0 | 1 | 2;

export interface RadialPlacement {
  /** Figuren kopien lages fra. */
  sourceId: string;
  /** Hvilken kopi i rekka, 1 og oppover. Originalen (0) er ikke med. */
  copyIndex: number;
  position: [number, number, number];
  rotation: [number, number, number];
}

/** Færre enn to er ingen kopiering; flere enn dette blir uansett grøt. */
export const MIN_RADIAL_COUNT = 2;
export const MAX_RADIAL_COUNT = 36;
export const DEFAULT_RADIAL_COUNT = 6;

/** Rund til 0,1 mm — nøyaktig nok til at figuren lukker seg, kort nok å lese. */
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Vinkel inn i [0, 360). */
const grader = (d: number) => ((d % 360) + 360) % 360;

export function normalizeRadialCount(n: number): number {
  if (!Number.isFinite(n)) return DEFAULT_RADIAL_COUNT;
  return Math.min(MAX_RADIAL_COUNT, Math.max(MIN_RADIAL_COUNT, Math.round(n)));
}

/**
 * Hvor hver kopi skal stå. `count` er totalen inkludert originalen, så seks
 * gir fem kopier med 60° mellomrom.
 *
 * Figurene dreier også om sin egen akse, ikke bare rundt punktet — ellers
 * ville en snøkrystall fått seks armer som alle peker samme vei.
 *
 * `axis` velger dreieaksen: z gir en krans som ligger flatt på platen, x og y
 * gir en ring som står på høykant. Egen-rotasjonen legges på den tilsvarende
 * Euler-komponenten; det er eksakt for figurer som ikke er rotert fra før, og
 * det er slik de er i praksis når man kopierer rundt.
 */
export function radialPlacements(
  shapes: Shape[],
  count: number,
  axis: RadialAxis,
  pivot: [number, number, number],
): RadialPlacement[] {
  // Antallet klemmes ikke her: ber kallstedet om færre enn to, har det bedt om
  // ingen kopiering, og skal få ingen. normalizeRadialCount er for feltet
  // brukeren skriver i.
  const antall = Math.round(count);
  if (!Number.isFinite(antall) || antall < MIN_RADIAL_COUNT) return [];
  if (antall > MAX_RADIAL_COUNT) return [];
  if (shapes.length === 0) return [];
  if (pivot.some((v) => !Number.isFinite(v))) return [];

  // De to aksene som ligger i dreieplanet. Rekkefølgen følger høyrehånds-
  // regelen: om x dreier y mot z, om y dreier z mot x, om z dreier x mot y.
  const [a, b]: [RadialAxis, RadialAxis] =
    axis === 0 ? [1, 2] : axis === 1 ? [2, 0] : [0, 1];

  const ut: RadialPlacement[] = [];
  const steg = 360 / antall;

  for (let i = 1; i < antall; i++) {
    const vinkel = steg * i;
    const rad = (vinkel * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    for (const s of shapes) {
      const da = s.position[a] - pivot[a];
      const db = s.position[b] - pivot[b];
      const posisjon = [...s.position] as [number, number, number];
      posisjon[a] = r1(pivot[a] + da * cos - db * sin);
      posisjon[b] = r1(pivot[b] + da * sin + db * cos);

      const rotasjon = [...s.rotation] as [number, number, number];
      rotasjon[axis] = grader(s.rotation[axis] + vinkel);

      ut.push({ sourceId: s.id, copyIndex: i, position: posisjon, rotation: rotasjon });
    }
  }
  return ut;
}
