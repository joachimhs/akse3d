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
  rotation?: Vec3;
}

/**
 * Enhetsvektorene for figurens tre lokale akser ([size[0], size[1], size[2]], dvs.
 * bredde, dybde, høyde) uttrykt i brukerens rom [X, Y, Z] etter at figurens
 * Euler-rotasjon (XYZ, grader) er påført — nøyaktig samme rotasjonsmatrise
 * som `applyTransform` i shapes.ts.
 *
 * Lokalt i Three.js ligger size[0] langs threeX, size[1] langs −threeZ og
 * size[2] langs threeY (der threeY = bruker-Z og threeZ = −bruker-Y).
 */
function rotatedLocalAxes(rotation?: Vec3): [Vec3, Vec3, Vec3] {
  if (!rotation || (rotation[0] === 0 && rotation[1] === 0 && rotation[2] === 0)) {
    return [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ];
  }

  const deg = Math.PI / 180;
  const rx = rotation[0] * deg;
  const ry = rotation[1] * deg;
  const rz = rotation[2] * deg;

  const a = Math.cos(rx), b = Math.sin(rx);
  const c = Math.cos(ry), d = Math.sin(ry);
  const e = Math.cos(rz), f = Math.sin(rz);

  // Samme matrise som THREE.Matrix4.makeRotationFromEuler(new Euler(rx, ry, rz, 'XYZ'))
  const r00 = c * e;
  const r01 = -c * f;
  const r02 = d;

  const r10 = a * f + b * d * e;
  const r11 = a * e - b * d * f;
  const r12 = -b * c;

  const r20 = b * f - a * d * e;
  const r21 = b * e + a * d * f;
  const r22 = a * c;

  // Konverter hver rotert Three.js-akse (tx, ty, tz) til bruker-rom (tx, −tz, ty).
  return [
    [r00, -r20, r10],   // lokal bredde (size[0], threeX)
    [-r02, r22, -r12],  // lokal dybde  (size[1], −threeZ)
    [r01, -r21, r11],   // lokal høyde  (size[2], threeY)
  ];
}

/**
 * Halv utstrekning langs [X, Y, Z] i brukerens rom etter at figurens
 * Euler-rotasjon (XYZ, grader) er påført — nøyaktig samme rotasjonsmatrise
 * som `applyTransform` i shapes.ts.
 *
 * For en urotért figur ([0, 0, 0]) gir dette [size[0]/2, size[1]/2, size[2]/2].
 */
export function rotatedHalfExtents(size: Vec3, rotation?: Vec3): Vec3 {
  const [e0, e1, e2] = rotatedLocalAxes(rotation);
  const h0 = size[0] / 2;
  const h1 = size[1] / 2;
  const h2 = size[2] / 2;

  return [
    Math.abs(e0[0]) * h0 + Math.abs(e1[0]) * h1 + Math.abs(e2[0]) * h2,
    Math.abs(e0[1]) * h0 + Math.abs(e1[1]) * h1 + Math.abs(e2[1]) * h2,
    Math.abs(e0[2]) * h0 + Math.abs(e1[2]) * h1 + Math.abs(e2[2]) * h2,
  ];
}

/**
 * Hvor mye hver av figurens lokale akser (`size[0..2]`) skal skaleres når
 * verdensrommet strekkes med `faktor` langs brukerens [X, Y, Z].
 *
 * En figur kan bare lagre lokal størrelse + rotasjon (ingen skjæring). Ved
 * 90°-rotasjoner treffer dette nøyaktig riktig lokal akse (f.eks. bredde ↔
 * dybde ved 90° rundt Y, eller høyde ↔ dybde ved 90° rundt X). Ved skrå vinkler
 * gir lengden av den skalerte enhetsvektoren en jevn, proporsjonal skalering
 * uten plutselige hopp.
 */
export function localScaleFactors(faktor: Vec3, rotation?: Vec3): Vec3 {
  const [e0, e1, e2] = rotatedLocalAxes(rotation);
  return [
    Math.hypot(faktor[0] * e0[0], faktor[1] * e0[1], faktor[2] * e0[2]),
    Math.hypot(faktor[0] * e1[0], faktor[1] * e1[1], faktor[2] * e1[2]),
    Math.hypot(faktor[0] * e2[0], faktor[1] * e2[1], faktor[2] * e2[2]),
  ];
}

export function shapeHalfExtents(shape: { size: Vec3; rotation?: Vec3 }): Vec3 {
  return rotatedHalfExtents(shape.size, shape.rotation);
}

export interface SelectionBox {
  min: Vec3;
  max: Vec3;
}

/** Minste mål en side av utvalget kan dras ned til. */
export const MIN_SPAN_MM = 1;
/** Ingen figur får bli helt flat — da forsvinner den fra skjermen. */
const MIN_MEMBER_MM = 0.1;

const r01 = (n: number) => {
  const v = Math.round(n * 10) / 10;
  return Object.is(v, -0) ? 0 : v;
};

/** Den aksejusterte boksen rundt figurene, i brukerens rom. */
export function selectionBox(members: ResizeMember[]): SelectionBox | null {
  if (members.length === 0) return null;
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const m of members) {
    const half = rotatedHalfExtents(m.size, m.rotation);
    for (let a = 0; a < 3; a++) {
      min[a] = Math.min(min[a], m.position[a] - half[a]);
      max[a] = Math.max(max[a], m.position[a] + half[a]);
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
  return groundedDeltaForBox(selectionBox(members), delta);
}

/** Samme bakke-stopp, men for en ferdig beregnet boks (f.eks. kompilert CSG-gruppe med hull). */
export function groundedDeltaForBox(box: SelectionBox | null, delta: Vec3): Vec3 {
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
  const activeAxes = axesFor(handle);

  const result = start.map((m) => {
    const position = [...m.position] as Vec3;
    const size = [...m.size] as Vec3;
    const localFaktor = localScaleFactors(faktor, m.rotation);

    for (let i = 0; i < 3; i++) {
      // Ikke avrund akser som ikke berøres av draget.
      if (Math.abs(localFaktor[i] - 1) < 1e-9) continue;
      size[i] = Math.max(MIN_MEMBER_MM, r01(m.size[i] * localFaktor[i]));
    }

    if (start.length === 1) {
      // For én figur holder vi ankerhjørnet (og bunnflaten ved skrå rotasjon)
      // nøyaktig på plass ut fra figurens faktiske roterte utstrekning.
      const oldHalf = rotatedHalfExtents(m.size, m.rotation);
      const newHalf = rotatedHalfExtents(size, m.rotation);
      for (const a of activeAxes) {
        const sign = (m.position[a] >= anchor[a] ? 1 : -1) * (faktor[a] >= 0 ? 1 : -1);
        position[a] = r01(anchor[a] + sign * newHalf[a]);
      }
      if (!activeAxes.includes(2) && Math.abs(newHalf[2] - oldHalf[2]) > 1e-9) {
        position[2] = r01(box.min[2] + newHalf[2]);
      }
    } else {
      for (const a of activeAxes) {
        position[a] = r01(anchor[a] + (m.position[a] - anchor[a]) * faktor[a]);
      }
    }

    return { id: m.id, position, size };
  });

  // For flere figurer som inneholder skråstilte medlemmer: sørg for at hele
  // utvalgets bunn blir liggende i samme høyde (box.min[2]) som før draget.
  if (result.length > 1) {
    let minZ = Infinity;
    for (let idx = 0; idx < result.length; idx++) {
      const half = rotatedHalfExtents(result[idx].size, start[idx].rotation);
      minZ = Math.min(minZ, result[idx].position[2] - half[2]);
    }
    const dz = box.min[2] - minZ;
    if (Number.isFinite(dz) && Math.abs(dz) > 1e-6) {
      for (const r of result) {
        r.position[2] = r01(r.position[2] + dz);
      }
    }
  }

  return result;
}
