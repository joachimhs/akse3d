// Copyright (C) 2026 Skaperiet (Joachim Haagen Skeie)
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Snapping mot flatene på andre figurer når man drar.
 *
 * Å stable og stille opp figurer er det som gjøres oftest, og det er det som
 * er vanskeligst for hånd: en halv millimeter fra hverandre ser riktig ut på
 * skjermen, men gir to løse deler i utskriften.
 *
 * Her sammenlignes aksejusterte bokser, ikke ekte flater. Det holder fordi
 * geometrien allerede er bakt i verdenskoordinater (`applyTransform` legger
 * både rotasjon og posisjon inn i vertexene), så en figurs boks er dens sanne
 * utstrekning — og fordi det som stables stort sett står rett. En kraftig
 * rotert figur får en boks som er større enn figuren, og vil «sveve» litt i
 * planet; høyden stemmer uansett, og det er stabling i høyden som teller.
 *
 * Alt regnes i brukerens rom: x til høyre, y innover, z opp, millimeter.
 */

/** Aksejustert boks i mm. Indeks 0/1/2 = x/y/z i brukerens rom. */
export interface Bounds {
  min: [number, number, number];
  max: [number, number, number];
}

export type SnapAxis = 0 | 1 | 2;

/** Hva slags kant på nabofiguren treffet gjelder — styrer bare forklaringen. */
export type SnapKind = 'edge' | 'center' | 'ground';

export interface SnapTarget {
  axis: SnapAxis;
  value: number;
  kind: SnapKind;
  /** Boksen verdien kom fra. Null for arbeidsplaten. Brukes til å tegne guiden. */
  from: Bounds | null;
}

export interface SnapHit extends SnapTarget {
  /** Hvor langt figuren ble flyttet for å treffe (mm). */
  delta: number;
}

export interface SnapResult {
  /** Forskyvningen som må legges til posisjonen, per akse. */
  offset: [number, number, number];
  hits: SnapHit[];
}

/** Rund til 0,1 mm, så kontakten blir eksakt og tallet til å lese. */
const r1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Verdiene det kan snappes til: hver nabos to kanter og midtlinje per akse,
 * pluss arbeidsplaten i z = 0.
 *
 * Midtlinjene er med fordi «sett den midt oppå den andre» er det ungene
 * faktisk prøver på — og det er umulig å treffe på frihånd.
 */
export function snapTargets(others: Bounds[], includeGround = true): SnapTarget[] {
  const ut: SnapTarget[] = [];
  if (includeGround) {
    ut.push({ axis: 2, value: 0, kind: 'ground', from: null });
  }
  for (const b of others) {
    for (const akse of [0, 1, 2] as SnapAxis[]) {
      ut.push({ axis: akse, value: b.min[akse], kind: 'edge', from: b });
      ut.push({ axis: akse, value: b.max[akse], kind: 'edge', from: b });
      ut.push({ axis: akse, value: (b.min[akse] + b.max[akse]) / 2, kind: 'center', from: b });
    }
  }
  return ut;
}

/**
 * Finn forskyvningen som får `dragged` til å klikke på plass.
 *
 * Hver akse behandles for seg, så en figur kan snappe i både x og y samtidig.
 * Per akse prøves figurens egen venstre kant, høyre kant og midtlinje mot alle
 * kandidatene; den minste bevegelsen innenfor toleransen vinner.
 *
 * `axes` begrenser hvilke akser som er i spill — den vanlige dragingen i
 * scenen er låst til planet, og skal ikke kunne endre høyden.
 */
export function snapOffset(
  dragged: Bounds,
  targets: SnapTarget[],
  toleranceMm: number,
  axes: SnapAxis[] = [0, 1, 2],
): SnapResult {
  const offset: [number, number, number] = [0, 0, 0];
  const hits: SnapHit[] = [];
  if (!(toleranceMm > 0)) return { offset, hits };

  for (const akse of axes) {
    const min = dragged.min[akse];
    const max = dragged.max[akse];
    const egne = [min, max, (min + max) / 2];

    let beste: SnapHit | null = null;
    for (const t of targets) {
      if (t.axis !== akse) continue;
      for (const egen of egne) {
        const delta = t.value - egen;
        if (Math.abs(delta) > toleranceMm) continue;
        if (beste && Math.abs(delta) >= Math.abs(beste.delta)) continue;
        beste = { ...t, delta };
      }
    }
    if (beste) {
      offset[akse] = r1(beste.delta);
      hits.push({ ...beste, delta: offset[akse] });
    }
  }

  return { offset, hits };
}

/** Boksen rundt flere bokser — utvalget som dras, sett under ett. */
export function unionBounds(list: Bounds[]): Bounds | null {
  if (list.length === 0) return null;
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const b of list) {
    for (let i = 0; i < 3; i++) {
      if (b.min[i] < min[i]) min[i] = b.min[i];
      if (b.max[i] > max[i]) max[i] = b.max[i];
    }
  }
  if (!Number.isFinite(min[0])) return null;
  return { min, max };
}

/** Flytt en boks. Brukes til å prøve ut en drag-posisjon før den skrives. */
export function translateBounds(b: Bounds, d: [number, number, number]): Bounds {
  return {
    min: [b.min[0] + d[0], b.min[1] + d[1], b.min[2] + d[2]],
    max: [b.max[0] + d[0], b.max[1] + d[1], b.max[2] + d[2]],
  };
}
