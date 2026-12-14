// Copyright (C) 2026 Skaperiet (Joachim Haagen Skeie)
// SPDX-License-Identifier: AGPL-3.0-only
// src/lib/akse/csgEngine.ts

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
// three-bvh-csg's .d.ts har Brush extends Mesh fra 'three' — siden 'three' ikke har
// type-deklarasjoner i prosjektet, ender Brush opp uten Mesh-medlemmer (geometry,
// updateMatrixWorld, etc). Vi caster derfor til any der vi trenger Mesh-API-et.
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg';
import type { Shape } from '$lib/models';
import { buildGeometry, applyTransform } from './shapes';
import { buildTextGeometrySync, isFontLoaded } from './textGeometry';
import { buildScribbleGeometry, buildScribbleGeometryFromPaths, buildScribbleFilledGeometryFromPaths } from './scribbleGeometry';
import { extrudeSketch } from './plantegning/sketchExtrude';
import { buildStlGeometry } from './stlImport';

export interface CompiledMesh {
  groupId: string | null;
  mesh: THREE.Mesh | null;
  shapeIds: string[];
  /**
   * Punktet geometrien er bygget rundt, i brukerens rom. Meshen plasseres her
   * av scenen.
   *
   * Geometrien bakes relativt til dette punktet, ikke i verdenskoordinater.
   * Da endrer ikke en ren flytting formen i det hele tatt: hash-en blir den
   * samme, cachen treffer, og det eneste som skjer er at meshen settes et
   * annet sted. Før dette kostet hver flytting en full CSG-operasjon — for en
   * gruppe med tekst halvannet sekund per gang.
   */
  origin: [number, number, number];
}

/** Context-nøkkel for den delte CsgEngine-instansen (scene-visning + STL-eksport). */
export const CSG_ENGINE_CONTEXT_KEY = Symbol('akse-csg-engine');

const SOLID_MATERIAL_DEFAULTS = {
  metalness: 0.1,
  roughness: 0.7,
  flatShading: false,
};

/** Fargen hull vises i når de ennå ikke er trukket fra noe. */
const HOLE_COLOR = 0xff4444;

/**
 * Et hull som ikke er gruppert med en solid har ingenting å bli trukket fra
 * ennå, og vises derfor som en rød «ghost».
 *
 * Den bygges i tre lag, fordi ett lag ikke holder: ligger hullet inne i eller
 * bak en figur, skjuler figuren det helt — og et hull man ikke finner er
 * umulig å plassere riktig.
 *
 *   kropp    skyggelagt og dybdetestet, så den ser ut som en figur når den
 *            står fritt
 *   røntgen  samme form uten dybdetest, svakt — hullet skinner gjennom det
 *            som står foran
 *   omriss   kantene uten dybdetest, så formen er tydelig uansett vinkel
 *
 * Alle lagene merkes `isHoleGhost` slik at STL-eksporten kan se bort fra dem:
 * et hull er ikke materiale, og skal ikke bli en klump i utskriften.
 */
function makeHoleGhost(geometry: THREE.BufferGeometry): THREE.Group {
  const group = new THREE.Group();
  group.userData.isHoleGhost = true;

  const body = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({
      color: HOLE_COLOR,
      transparent: true,
      opacity: 0.4,
      ...SOLID_MATERIAL_DEFAULTS,
    }),
  );
  body.userData.isHoleGhost = true;
  group.add(body);

  const xray = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      color: HOLE_COLOR,
      transparent: true,
      opacity: 0.16,
      depthTest: false,
      depthWrite: false,
    }),
  );
  xray.renderOrder = 2;
  xray.userData.isHoleGhost = true;
  // Bare kroppen skal kunne treffes av et klikk. Røntgen-laget har samme form,
  // og omrisset er linjer som plukkes opp innenfor en terskel rundt seg —
  // begge ville bare gjort utvelgingen uforutsigbar.
  xray.raycast = () => {};
  group.add(xray);

  // 30°: tar med ekte kanter (kuber, sylinderender) og lar jevne flater være.
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(geometry, 30),
    new THREE.LineBasicMaterial({
      color: HOLE_COLOR,
      transparent: true,
      opacity: 0.85,
      depthTest: false,
    }),
  );
  edges.renderOrder = 3;
  edges.userData.isHoleGhost = true;
  edges.raycast = () => {};
  group.add(edges);

  return group;
}

export class CsgEngine {
  private evaluator = new Evaluator();
  private cache = new Map<string, CompiledMesh>();

  compile(shapes: Shape[]): CompiledMesh[] {
    // 1. Group shapes by groupId. Ugrupperte = en gruppe per shape.
    const groups = new Map<string, Shape[]>();
    for (const s of shapes) {
      const key = s.groupId ?? `__solo_${s.id}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(s);
    }

    const result: CompiledMesh[] = [];
    const seenKeys = new Set<string>();

    for (const [key, groupShapes] of groups) {
      // Origo: posisjonen til den første figuren etter id. Et hvilket som helst
      // punkt som følger gruppa duger — poenget er at hash-en under regnes
      // relativt til det, så en ren flytting ikke ser ut som en ny form.
      const origin = groupOrigin(groupShapes);
      const hash = hashGroup(groupShapes, origin);
      seenKeys.add(hash);

      const cached = this.cache.get(hash);
      if (cached) {
        // Samme form, nytt sted: flytt den i stedet for å regne den ut igjen.
        cached.origin = origin;
        result.push(cached);
        continue;
      }

      const compiled = this.compileGroup(
        groupShapes[0].groupId,
        groupShapes,
        origin,
      );
      this.cache.set(hash, compiled);
      result.push(compiled);
    }

    // Evict cache entries we didn't use
    for (const k of [...this.cache.keys()]) {
      if (!seenKeys.has(k)) {
        const c = this.cache.get(k);
        if (c) this.disposeCompiled(c);
        this.cache.delete(k);
      }
    }

    return result;
  }

  private compileGroup(
    groupId: string | null,
    shapes: Shape[],
    origin: [number, number, number],
  ): CompiledMesh {
    const solids = shapes.filter((s) => s.mode === 'solid');
    const holes = shapes.filter((s) => s.mode === 'hole');
    const shapeIds = shapes.map((s) => s.id);

    // Ingen solider (kun hull — enkeltstående ELLER en gruppe av bare hull):
    // vis hullene som halv-transparente røde ghosts. De har ingenting å trekkes
    // fra ennå, men skal ikke bli usynlige.
    if (solids.length === 0) {
      if (holes.length === 0) return { groupId, mesh: null, shapeIds, origin };
      const ghostGroup = new THREE.Group();
      ghostGroup.userData.isHoleGhost = true;
      for (const h of holes) {
        const brush = this.makeBrush(h, origin);
        if (!brush) continue;
        ghostGroup.add(makeHoleGhost((brush as any).geometry.clone()));
        (brush as any).geometry.dispose();
      }
      if (ghostGroup.children.length === 0) return { groupId, mesh: null, shapeIds, origin };
      // Group castes til Mesh: CompiledMesh.mesh er typet Mesh, og resten av
      // koden traverserer uansett.
      return { groupId, mesh: ghostGroup as unknown as THREE.Mesh, shapeIds, origin };
    }

    const toDispose: Brush[] = [];
    try {
      const evaluated = this.evaluateNode(shapes, 0, origin, toDispose);
      if (!evaluated || evaluated.brushes.length === 0) {
        for (const b of toDispose) (b as any).geometry.dispose();
        return { groupId, mesh: null, shapeIds, origin };
      }

      // Hent farge fra første solid-shape (visning kun)
      const color = solids[0].color || '#4a90e2';
      const material = new THREE.MeshStandardMaterial({
        color,
        ...SOLID_MATERIAL_DEFAULTS,
      });

      let mesh: THREE.Mesh;
      if (evaluated.brushes.length === 1) {
        mesh = new THREE.Mesh((evaluated.brushes[0] as any).geometry.clone(), material);
      } else {
        // Flere uavhengige lukkede skall i samme gruppe: holdes adskilt i en
        // THREE.Group i stedet for å kjede three-bvh-csg ADDITION. Kjedet CSG-union
        // på kurvede/koplanare flater etterlater tusenvis av åpne T-kryss-kanter
        // som gir hull når modellen slices. Med separate lukkede skall kan
        // makeManifold() reparere hvert skall for seg, og alle slicere forener
        // overlappende lukkede skall eksakt per lag.
        const group = new THREE.Group();
        for (const b of evaluated.brushes) {
          group.add(new THREE.Mesh((b as any).geometry.clone(), material));
        }
        mesh = group as unknown as THREE.Mesh;
      }

      for (const b of toDispose) (b as any).geometry.dispose();

      return { groupId, mesh, shapeIds, origin };
    } catch (err) {
      const kindSummary = shapes.map((s) => s.kind).join('+');
      console.warn(
        `Akse CSG: evaluation failed for group ${groupId ?? '(solo)'} ` +
        `(${shapes.length} shapes: ${kindSummary}, ${solids.length} solid + ${holes.length} hole). ` +
        `Faller tilbake til å vise solidene uten boolean-kombinasjon. Feil:`,
        err,
      );
      for (const b of toDispose) (b as any).geometry.dispose();

      // FALLBACK: vis hver solid som separat mesh i en Group, så brukeren
      // ihvertfall ser figurene (uten CSG-kombinasjon, uten hull).
      const fallbackGroup = new THREE.Group();
      const color = solids[0].color || '#4a90e2';
      const material = new THREE.MeshStandardMaterial({
        color,
        ...SOLID_MATERIAL_DEFAULTS,
      });
      for (const s of solids) {
        try {
          const fbBrush = this.makeBrush(s, origin);
          if (fbBrush) {
            const mesh = new THREE.Mesh((fbBrush as any).geometry.clone(), material);
            fallbackGroup.add(mesh);
            (fbBrush as any).geometry.dispose();
          }
        } catch {
          // skip individual shape if it also fails
        }
      }
      // Wrap in a Mesh-like object: vi trenger en mesh-typed felt for CompiledMesh,
      // men kan ikke direkte returnere en Group. Bruk en dummy mesh som peker på Group-children.
      // Enklest: returner Group som om det var en mesh (CompiledMesh.mesh er typed THREE.Mesh,
      // men vi caster). SceneCanvas legger den bare til shapeRoot — fungerer for Group også.
      const fakeMesh = fallbackGroup as unknown as THREE.Mesh;
      return { groupId, mesh: fakeMesh, shapeIds, origin };
    }
  }

  /**
   * Rekursiv CSG-evaluering etter grupperingsrekkefølge (`groupPath`).
   * Undergrupper evalueres ferdig før de kombineres på ytre nivå, slik at et
   * hull i en tidligere gruppe aldri skjærer i figurer som grupperes inn senere.
   *
   * Returnerer en liste med lukkede skall i stedet for å slå sammen alle solider
   * med kjedet `ADDITION`: `(A ∪ B) \ C = (A \ C) ∪ (B \ C)`. Dermed unngår vi
   * at `three-bvh-csg` akkumulerer åpne kanter og ødelagte flater når mange
   * figurer grupperes sammen, og hull skjæres bare i de solidene de faktisk
   * overlapper.
   */
  private evaluateNode(
    shapes: Shape[],
    depth: number,
    origin: [number, number, number],
    toDispose: Brush[],
  ): { brushes: Brush[]; mode: 'solid' | 'hole' } | null {
    const directSolids: Shape[] = [];
    const directHoles: Shape[] = [];
    const subGroups = new Map<string, Shape[]>();

    for (const s of shapes) {
      const path = effectiveGroupPath(s);
      if (path.length > depth + 1) {
        const subId = path[depth + 1];
        let arr = subGroups.get(subId);
        if (!arr) {
          arr = [];
          subGroups.set(subId, arr);
        }
        arr.push(s);
      } else if (s.mode === 'hole') {
        directHoles.push(s);
      } else {
        directSolids.push(s);
      }
    }

    const solidBrushes: Brush[] = [];
    const holeBrushes: Brush[] = [];

    for (const s of directSolids) {
      const b = this.makeBrush(s, origin);
      if (b) { solidBrushes.push(b); toDispose.push(b); }
    }
    for (const h of directHoles) {
      const b = this.makeBrush(h, origin);
      if (b) { holeBrushes.push(b); toDispose.push(b); }
    }
    for (const subShapes of subGroups.values()) {
      const sub = this.evaluateNode(subShapes, depth + 1, origin, toDispose);
      if (!sub) continue;
      if (sub.mode === 'hole') holeBrushes.push(...sub.brushes);
      else solidBrushes.push(...sub.brushes);
    }

    if (solidBrushes.length === 0) {
      if (holeBrushes.length === 0) return null;
      return { brushes: holeBrushes, mode: 'hole' };
    }

    if (holeBrushes.length === 0) {
      return { brushes: solidBrushes, mode: 'solid' };
    }

    const resultSolids: Brush[] = [];
    for (const solid of solidBrushes) {
      const overlappingHoles = holeBrushes.filter((h) => brushesOverlap(solid, h));
      if (overlappingHoles.length === 0) {
        resultSolids.push(solid);
        continue;
      }

      let toSubtract = overlappingHoles;
      if (overlappingHoles.length >= 2 && !anyBrushesOverlap(overlappingHoles)) {
        const mergedHoles = mergeDisjointBrushGeometries(overlappingHoles);
        if (mergedHoles) {
          const holeBrush = makeGeometryBrush(mergedHoles);
          toDispose.push(holeBrush);
          toSubtract = [holeBrush];
        }
      }

      let cur = solid;
      for (const h of toSubtract) {
        cur = this.evaluator.evaluate(cur, h, SUBTRACTION);
        toDispose.push(cur);
      }
      if (brushHasTriangles(cur)) {
        resultSolids.push(cur);
      }
    }

    return resultSolids.length > 0 ? { brushes: resultSolids, mode: 'solid' } : null;
  }

  private makeBrush(shape: Shape, origin: [number, number, number]): Brush | null {
    const geom = buildShapeGeometry(shape);
    if (!geom) return null;
    // Hull som ligger kant-i-kant med en solid har koplanare flater. Ved skrå
    // rotasjon kan flytetalls-avrunding (1e-6 mm) få three-bvh-csg til å legge
    // igjen en papirtynn vegg. Et mikroskopisk påslag (0,004 mm per side) i
    // hullets lokale rom bryter koplanariteten på tvers av alle vinkler.
    if (shape.mode === 'hole') {
      geom.computeBoundingBox();
      const b = geom.boundingBox;
      if (b) {
        const HOLE_EPS = 0.008;
        const sx = b.max.x - b.min.x;
        const sy = b.max.y - b.min.y;
        const sz = b.max.z - b.min.z;
        geom.scale(
          sx > 1e-4 ? (sx + HOLE_EPS) / sx : 1,
          sy > 1e-4 ? (sy + HOLE_EPS) / sy : 1,
          sz > 1e-4 ? (sz + HOLE_EPS) / sz : 1,
        );
      }
    }
    const flyttet: Shape = {
      ...shape,
      position: [
        shape.position[0] - origin[0],
        shape.position[1] - origin[1],
        shape.position[2] - origin[2],
      ],
    };
    const transformed = applyTransform(geom, flyttet);
    geom.dispose();
    const brush = new (Brush as any)(transformed) as Brush;
    (brush as any).updateMatrixWorld();
    return brush;
  }

  private disposeCompiled(c: CompiledMesh): void {
    if (!c.mesh) return;
    // c.mesh kan være en Mesh, en Group av mesher (CSG-fallback) eller en
    // gruppe av grupper (hull-ghosts, som har flere lag hver). Traversering
    // tar alle nivåene; delt geometri og materiale tåler dispose() flere
    // ganger i three.js.
    c.mesh.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.geometry && !m.material) return;
      m.geometry?.dispose();
      const mat = m.material as THREE.Material | undefined;
      mat?.dispose();
    });
  }

  dispose(): void {
    for (const c of this.cache.values()) {
      this.disposeCompiled(c);
    }
    this.cache.clear();
  }
}

/**
 * Bygg utransformert (origo-sentrert) geometri for én enkelt shape, uavhengig av
 * CSG. Brukes av makeBrush og av ghost-previews (f.eks. juster/fordel-hover).
 * Returnerer null hvis geometrien ikke kan bygges ennå (font ikke lastet, tom data).
 */
export function buildShapeGeometry(shape: Shape): THREE.BufferGeometry | null {
  if (shape.kind === 'text') {
    return buildTextGeometrySync(shape.text ?? '', shape.size);  // null: font ikke lastet, eller tom tekst
  }
  if (shape.kind === 'scribble') {
    // Foretrekk paths (multi-strek), fall back til points (single-strek, gammel modell)
    if (shape.scribbleFill && shape.paths && shape.paths.length > 0) {
      // "Fyll figur" — behandler streker som lukkede polygoner
      return buildScribbleFilledGeometryFromPaths(shape.paths, shape.size);
    }
    if (shape.paths && shape.paths.length > 0) {
      return buildScribbleGeometryFromPaths(shape.paths, shape.size, shape.scribbleStroke);
    }
    return buildScribbleGeometry(shape.points ?? [], shape.size, shape.scribbleStroke);
  }
  if (shape.kind === 'sketch') {
    if (!shape.sketchData) return null;
    return extrudeSketch(shape.sketchData);
  }
  if (shape.kind === 'stl') {
    return buildStlGeometry(shape);
  }
  return buildGeometry(shape);
}

function brushBox(b: Brush): THREE.Box3 {
  const g = (b as any).geometry as THREE.BufferGeometry;
  if (!g.boundingBox) g.computeBoundingBox();
  return g.boundingBox as THREE.Box3;
}

function brushesOverlap(a: Brush, b: Brush): boolean {
  return brushBox(a).intersectsBox(brushBox(b));
}

function brushHasTriangles(b: Brush): boolean {
  const g = (b as any).geometry as THREE.BufferGeometry;
  if (!g) return false;
  const count = g.index ? g.index.count : (g.attributes.position?.count ?? 0);
  return count >= 3;
}

/**
 * True hvis minst to av brush-geometriene har overlappende bounding-bokser.
 * Berøring teller som overlapp (intersectsBox) — da skal CSG sveise sammen
 * flatene i stedet for å la to sammenfallende flater bli liggende oppå hverandre.
 */
function anyBrushesOverlap(brushes: Brush[]): boolean {
  const boxes = brushes.map(brushBox);
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      if (boxes[i].intersectsBox(boxes[j])) return true;
    }
  }
  return false;
}

/**
 * Slå sammen flere adskilte brush-geometrier til én BufferGeometry uten CSG.
 * Normaliserer til non-indexed så mergeGeometries kan kombinere geometrier med
 * ulik indeksering (bokser er indekserte, ekstrudert tekst er det ikke).
 * Returnerer null hvis sammenslåingen feiler (caller faller da tilbake til CSG).
 */
function mergeDisjointBrushGeometries(brushes: Brush[]): THREE.BufferGeometry | null {
  const temps: THREE.BufferGeometry[] = [];
  for (const b of brushes) {
    const g = (b as any).geometry as THREE.BufferGeometry;
    // toNonIndexed() returnerer self for allerede non-indexed geometri — derfor
    // clone() i det tilfellet, så temps alltid er trygge å dispose etterpå.
    temps.push(g.index ? g.toNonIndexed() : g.clone());
  }
  let merged: THREE.BufferGeometry | null = null;
  try {
    merged = mergeGeometries(temps, false);
  } catch {
    merged = null;
  }
  for (const t of temps) t.dispose();
  return merged;
}

/** Pakk en BufferGeometry inn i et three-bvh-csg Brush klart for evaluering. */
function makeGeometryBrush(geometry: THREE.BufferGeometry): Brush {
  const brush = new (Brush as any)(geometry) as Brush;
  (brush as any).updateMatrixWorld();
  return brush;
}

/**
 * Stabil hash av en gruppe-shapes basert på deres innhold.
 * Lik hash = lik output (cache hit).
 */
function groupOrigin(shapes: Shape[]): [number, number, number] {
  const første = [...shapes].sort((a, b) => a.id.localeCompare(b.id))[0];
  return [...første.position] as [number, number, number];
}

function effectiveGroupPath(s: Shape): string[] {
  if (s.groupPath && s.groupPath.length > 0) return s.groupPath;
  return s.groupId ? [s.groupId] : [];
}

function hashGroup(shapes: Shape[], origin: [number, number, number]): string {
  const rel = (p: [number, number, number]) =>
    [p[0] - origin[0], p[1] - origin[1], p[2] - origin[2]].join(',');
  const parts = [...shapes]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((s) => {
      // color og groupPath inkluderes i hash så farge- eller nøstingsendring trigger ny CSG
      const pathStr = effectiveGroupPath(s).join('/');
      const base = `${s.id}|${s.kind}|${s.mode}|${pathStr}|${s.color}|${rel(s.position)}|${s.rotation.join(',')}|${s.size.join(',')}`;
      if (s.kind === 'text') {
        return `${base}|${s.text}|${s.textHeight ?? ''}|font:${isFontLoaded() ? '1' : '0'}`;
      }
      if (s.kind === 'scribble') {
        // Hash basert på paths (eller fallback til points). Bruk total lengde + sum av første 20 tall.
        const allNums: number[] = [];
        if (s.paths) {
          for (const p of s.paths) allNums.push(...p);
        } else if (s.points) {
          allNums.push(...s.points);
        }
        const checksum = allNums.slice(0, 20).reduce((acc, n) => acc + n, 0);
        return `${base}|scr:${allNums.length}:${checksum.toFixed(2)}|fill:${s.scribbleFill ? '1' : '0'}|stroke:${s.scribbleStroke ?? ''}`;
      }
      if (s.kind === 'stl') {
        // stlData er immutabel per shape, men duplikater kan dele id-uavhengig
        // innhold — lengde holder som innholds-fingerprint sammen med id i base.
        return `${base}|stl:${s.stlData?.length ?? 0}`;
      }
      if (s.kind === 'sketch' && s.sketchData) {
        const figs = s.sketchData.figures
          .map(f => `${f.id}|${f.kind}|${f.mode}|${f.position.x},${f.position.y}|${f.rotation}|${f.width ?? ''}|${f.height ?? ''}|${f.radius ?? ''}|${f.radiusX ?? ''}|${f.radiusY ?? ''}|${f.cornerRadius ?? ''}|${f.sides ?? ''}|${f.apexX ?? ''}|${f.starMode ? '1' : '0'}|${f.innerRadius ?? ''}`)
          .join(';');
        return `${base}|${figs}|${s.sketchData.extrudeHeight}`;
      }
      return base;
    });
  return parts.join('::');
}
