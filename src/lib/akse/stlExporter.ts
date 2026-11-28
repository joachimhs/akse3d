// Copyright (C) 2026 Skaperiet (Joachim Haagen Skeie)
// SPDX-License-Identifier: AGPL-3.0-only
// src/lib/akse/stlExporter.ts

import * as THREE from 'three';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import type { CompiledMesh } from './csgEngine';
import { makeManifold } from './manifold';

export interface ExportValidation {
  ok: boolean;
  warning?: string;
  outOfBounds?: boolean;
}

export interface ExportResult {
  buffer: ArrayBuffer;
  triangleCount: number;
  bounds: { min: [number, number, number]; max: [number, number, number] };
}

/**
 * Alle mesher i en kompilert gruppe. `CompiledMesh.mesh` kan være en ekte Mesh
 * ELLER en Group (hull-ghosts og CSG-fallbacken pakker flere mesher), så vi må
 * traversere — ellers er `.geometry` undefined.
 */
interface ExportPart {
  mesh: THREE.Mesh;
  /** Hvor gruppa står, i three-rom. Geometrien er bygget relativt til dette. */
  offset: THREE.Vector3;
}

function collectMeshes(compiled: CompiledMesh[]): ExportPart[] {
  const ut: ExportPart[] = [];
  for (const c of compiled) {
    // Geometrien er bygget rundt gruppas origo. Forskyvningen leses her, fra
    // CompiledMesh, og ikke fra mesh.position: eksporten skal ikke være
    // avhengig av at en scene har plassert meshene først.
    const offset = new THREE.Vector3(c.origin[0], c.origin[2], -c.origin[1]);
    c.mesh?.traverse((o) => {
      // Hull som ikke er trukket fra noe vises som røde ghosts i scenen. De er
      // ikke materiale, og skal ikke bli en klump i utskriften — da ville et
      // hull man glemte å gruppere kommet ut som en solid kloss.
      if (o.userData?.isHoleGhost) return;
      if ((o as THREE.Mesh).isMesh) ut.push({ mesh: o as THREE.Mesh, offset });
    });
  }
  return ut;
}

/**
 * Validér før eksport. Caller kan vise advarsler, og avgjøre om eksport skal fortsette.
 */
export function validateForExport(
  compiled: CompiledMesh[],
  workplaneSize: [number, number, number],
): ExportValidation {
  const meshes = collectMeshes(compiled);
  if (meshes.length === 0) {
    return { ok: false, warning: 'Prosjektet er tomt eller består bare av hull — ingenting å printe.' };
  }

  const overall = new THREE.Box3();
  for (const { mesh, offset } of meshes) {
    mesh.geometry.computeBoundingBox();
    overall.union(mesh.geometry.boundingBox!.clone().translate(offset));
  }
  const [w, d, h] = workplaneSize;
  const min = overall.min;
  const max = overall.max;
  // I Three.js: X=bredde, Y=høyde (z bruker), Z=dybde (y bruker). Printplaten er ved Y=0.
  const EPS = 0.1;  // mm toleranse for "ligger på platen"

  // Noe stikker under printplaten?
  if (min.y < -EPS) {
    return {
      ok: false,
      warning: 'Noe ligger under printplaten. Flytt figurene opp slik at de står på eller over platen (bunnen på z = 0).',
    };
  }
  // Alt svever over platen — ingenting hviler på den?
  if (min.y > EPS) {
    return {
      ok: false,
      warning: 'Ingen figurer ligger på printplaten — modellen svever i lufta. Senk figurene ned til platen før du printer.',
    };
  }

  // Utenfor printområdet (horisontalt eller for høyt) — myk advarsel, kan eksporteres likevel.
  if (
    min.x < -w / 2 || max.x > w / 2 ||
    min.z < -d / 2 || max.z > d / 2 ||
    max.y > h
  ) {
    return {
      ok: true,
      outOfBounds: true,
      warning: `Modellen går utenfor printområdet (${w}×${d}×${h}mm). Vil du eksportere likevel?`,
    };
  }
  return { ok: true };
}

export function exportProjectToSTL(compiled: CompiledMesh[]): ExportResult {
  const meshes = collectMeshes(compiled);
  if (meshes.length === 0) {
    throw new Error('Cannot export an empty project. Call validateForExport first.');
  }

  // Boolske operasjoner (gruppe-union og hull-subtraksjon) etterlater T-kryss
  // langs sømmene. Overflaten er lukket, men topologisk teller kantene som
  // åpne, og slicere reparerer slike modeller på egen hånd før de slicer —
  // en reparasjon som kan tette hull. Rydd opp her, i eksporten, så den
  // interaktive visningen slipper kostnaden.
  const scene = new THREE.Scene();
  // Klonene beholder meshens posisjon (gruppas origo), og STLExporter baker
  // matrixWorld inn i verteksene — så de havner riktig i filen.
  const eksporterte: THREE.Mesh[] = [];
  for (const { mesh, offset } of meshes) {
    const klone = mesh.clone();
    klone.geometry = makeManifold(mesh.geometry).geometry;
    // Legg til, ikke overskriv: en mesh inne i en gruppe kan ha sin egen
    // lokale posisjon.
    klone.position.add(offset);
    eksporterte.push(klone);
    scene.add(klone);
  }
  // Three.js-scenen er Y-opp; STL/slicer-rom (og brukerens koordinatsystem) er
  // Z-opp. Roter +90° om X slik at brukerens Z-akse (høyde) blir slicerens Z-akse.
  // Uten dette havner modellen på høykant i slicer-programmet. Rotasjonen settes
  // på scene-noden, ikke på geometrien, så den delte (cachede) geometrien ikke
  // muteres — STLExporter baker matrixWorld inn i de eksporterte verteksene.
  scene.rotation.x = Math.PI / 2;
  scene.updateMatrixWorld(true);
  const exporter = new STLExporter();
  // STLExporter.parse(binary) typer returverdien som DataView i nyere @types/three;
  // bufferet er en ekte ArrayBuffer i runtime. Cast via unknown for streng TS.
  const buffer = exporter.parse(scene, { binary: true }) as unknown as ArrayBuffer;

  // Tell på det som faktisk ble skrevet — T-kryss-oppryddingen over kan ha
  // splittet trekanter.
  let triangleCount = 0;
  const overall = new THREE.Box3();
  for (const m of eksporterte) {
    const g = m.geometry;
    const idx = g.index;
    const pos = g.attributes.position;
    triangleCount += (idx ? idx.count : pos.count) / 3;
    g.computeBoundingBox();
    overall.union(g.boundingBox!.clone().translate(m.position));
  }

  // Swap Three.js (X, Y=opp, Z) → bruker-rom (X, Y, Z=opp) for utgående bounds.
  return {
    buffer,
    triangleCount,
    bounds: {
      min: [overall.min.x, overall.min.z, overall.min.y],
      max: [overall.max.x, overall.max.z, overall.max.y],
    },
  };
}
