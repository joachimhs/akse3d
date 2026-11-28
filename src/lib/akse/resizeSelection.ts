// Copyright (C) 2026 Skaperiet (Joachim Haagen Skeie)
// SPDX-License-Identifier: AGPL-3.0-only
// src/lib/akse/resizeSelection.ts

/**
 * Regnestykket bak dra-håndtakene for størrelse.
 *
 * Håndtakene sitter i hjørnene av boksen rundt det som er valgt, og i midten
 * av toppflaten. Drar man i et hjørne, står hjørnet på motsatt side stille:
 * figuren vokser der man drar, i stedet for å flytte seg samtidig. Det er
 * samme oppførsel som håndtakene i Plantegning, og den som gjør at man kan
 * sikte på en bestemt kant.
 *
 * Er flere figurer valgt — en figur med tekst preget inn i seg er to —
 * skaleres hele utvalget som ett bilde: hver figur beholder sin plass i
 * bildet, og avstandene mellom dem følger med. Derfor regnes alt som
 * faktorer per akse, ikke som nye mål for én figur.
 *
 * Alt her er ren regning på tall i brukerens rom (x til høyre, y innover,
 * z opp), uten three.js, slik at det kan testes.
 */

/**
 * Fem håndtak: ett i hvert hjørne av bunnflaten, og ett midt på toppen.
 *
 * Hjørnene står nede fordi toppflaten ligger på kant fra de fleste
 * kameravinkler — da er hjørnene der oppe vanskelige å sikte på, mens de
 * nederste står rett mot deg. `top` er det eneste som endrer høyden.
 */
export type HandleId = 'nw' | 'ne' | 'sw' | 'se' | 'top';

export type Vec3 = [number, number, number];

export interface ResizeMember {
  id: string;
  position: Vec3;
  size: Vec3;
}

export interface SelectionBox {
  min: Vec3;
  max: Vec3;
}

/** Minste mål en side av utvalget kan dras ned til. */
export const MIN_SPAN_MM = 1;
/** Ingen figur får bli helt flat — da forsvinner den fra skjermen. */
const MIN_MEMBER_MM = 0.1;

const r01 = (n: number) => Math.round(n * 10) / 10;

/** Den aksejusterte boksen rundt figurene, i brukerens rom. */
export function selectionBox(members: ResizeMember[]): SelectionBox | null {
  if (members.length === 0) return null;
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const m of members) {
    for (let a = 0; a < 3; a++) {
      min[a] = Math.min(min[a], m.position[a] - m.size[a] / 2);
      max[a] = Math.max(max[a], m.position[a] + m.size[a] / 2);
    }
  }
  return { min, max };
}

/**
 * Begrens en flytting slik at ingenting i utvalget havner under arbeidsplaten.
 *
 * Storen passer på én og én figur: en figur som kommer under platen, løftes opp
 * til den står på den. For én figur er det riktig. For flere er det feil — de
 * treffer platen hver for seg, og et navn som er 1,2 mm tykt stopper lenge
 * etter kuben det er preget inn i. Resultatet var at figurene i en gruppe gled
 * fra hverandre når man dro den nedover.
 *
 * Her stopper hele utvalget samlet, i det den laveste figuren når platen, og
 * alle flyttes nøyaktig like mye.
 */
export function groundedDelta(members: ResizeMember[], delta: Vec3): Vec3 {
  const box = selectionBox(members);
  if (!box) return delta;
  const bunn = box.min[2];
  if (bunn + delta[2] >= 0) return delta;
  // 0 − bunn, ikke −bunn: står figuren alt på platen, skal svaret bli 0 og
  // ikke −0 (de er ikke like for deepStrictEqual, og −0 ser rart ut i felt).
  return [delta[0], delta[1], 0 - bunn];
}

/** Der håndtakene står: de fire hjørnene av bunnflaten, pluss midt på toppen. */
export function handlePositions(box: SelectionBox): Array<{ id: HandleId; p: Vec3 }> {
  const bunn = box.min[2];
  return [
    { id: 'nw', p: [box.min[0], box.max[1], bunn] },
    { id: 'ne', p: [box.max[0], box.max[1], bunn] },
    { id: 'sw', p: [box.min[0], box.min[1], bunn] },
    { id: 'se', p: [box.max[0], box.min[1], bunn] },
    { id: 'top', p: [(box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2, box.max[2]] },
  ];
}

/**
 * Punktet som står stille under draget: hjørnet tvers over.
 *
 * Z-en er alltid bunnen — figuren skal bli stående på arbeidsplaten mens den
 * vokser, ikke sveve.
 */
export function anchorFor(handle: HandleId, box: SelectionBox): Vec3 {
  if (handle === 'top') {
    return [(box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2, box.min[2]];
  }
  return [
    handle.includes('e') ? box.min[0] : box.max[0],
    handle.includes('n') ? box.min[1] : box.max[1],
    box.min[2],
  ];
}

/** Punktet man faktisk har tak i. */
export function draggedCorner(handle: HandleId, box: SelectionBox): Vec3 {
  if (handle === 'top') {
    return [(box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2, box.max[2]];
  }
  return [
    handle.includes('e') ? box.max[0] : box.min[0],
    handle.includes('n') ? box.max[1] : box.min[1],
    box.min[2],
  ];
}

/** Aksene et håndtak endrer: hjørnene bredde og dybde, toppen høyde. */
export function axesFor(handle: HandleId): (0 | 1 | 2)[] {
  return handle === 'top' ? [2] : [0, 1];
}

/**
 * Hvor mye utvalget strekkes per akse når håndtaket er dratt til `point`.
 * 1 betyr uendret — det står det på aksene håndtaket ikke rører.
 *
 * Skilt ut fordi scenen bruker de samme tallene til å strekke de ferdige
 * meshene mens man drar, i stedet for å bygge geometrien om for hvert bilde.
 */
export function resizeFactors(box: SelectionBox, handle: HandleId, point: Vec3): Vec3 {
  const anchor = anchorFor(handle, box);
  const corner = draggedCorner(handle, box);

  const faktor: Vec3 = [1, 1, 1];
  for (const a of axesFor(handle)) {
    const start0 = corner[a] - anchor[a];
    if (Math.abs(start0) < 1e-6) continue;  // null bredde kan ikke skaleres
    let span = r01(point[a] - anchor[a]);
    // Høyden kan ikke vrenges: drar man toppen under bunnen, stopper den der.
    if (handle === 'top') span = Math.max(MIN_SPAN_MM, span);
    else if (Math.abs(span) < MIN_SPAN_MM) span = MIN_SPAN_MM * (span < 0 ? -1 : 1);
    faktor[a] = span / start0;
  }
  return faktor;
}

/**
 * Hva figurene skal bli når håndtaket er dratt til `point`.
 *
 * `box` og `start` er slik utvalget så ut da draget begynte — ikke slik det
 * ser ut nå. Ellers ville hver musebevegelse regnet videre på sitt eget
 * resultat, og den minste avrundingen ville vokst for hvert bilde.
 */
export function resizeSelection(
  start: ResizeMember[],
  box: SelectionBox,
  handle: HandleId,
  point: Vec3,
): Array<{ id: string; position: Vec3; size: Vec3 }> {
  const anchor = anchorFor(handle, box);
  const faktor = resizeFactors(box, handle, point);

  return start.map((m) => {
    const position = [...m.position] as Vec3;
    const size = [...m.size] as Vec3;
    for (const a of axesFor(handle)) {
      position[a] = r01(anchor[a] + (m.position[a] - anchor[a]) * faktor[a]);
      size[a] = Math.max(MIN_MEMBER_MM, r01(Math.abs(m.size[a] * faktor[a])));
    }
    return { id: m.id, position, size };
  });
}
