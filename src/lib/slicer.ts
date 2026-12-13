// Copyright (C) 2026 Skaperiet (Joachim Haagen Skeie)
// SPDX-License-Identifier: AGPL-3.0-only
// @skaperiet/akse — valgfri port for in-browser slicing og direkteutskrift.
//
// Holdes helt fri for tredjeparts slicer-avhengigheter (f.eks. AGPL-lisensierte
// three-slicer) slik at kjernen i @skaperiet/akse kan dual-lisensieres rent.
// Host-applikasjonen (f.eks. akse3d.no eller Skaperiet) injiserer en adapter
// mot three-slicer (WASM) og eventuelt Skaperiet-PrintManager via <Akse slicer={...} />.

/** En skriver- eller utskriftsprofil som brukeren kan velge før slicing. */
export interface AkseSlicerProfile {
  id: string;
  name: string;
  description?: string;
  /** Standardvalg i dialogen når denne profilen velges. */
  defaults?: Partial<Omit<AkseSliceOptions, 'profileId'>>;
  /** Motor-spesifikke parametere (f.eks. skriverprofil og start/slutt-G-kode). */
  params?: Record<string, unknown>;
}

/** Støttet infill-mønster i slice-dialogen. */
export interface AkseInfillPatternOption {
  id: string;
  labelNo: string;
  labelEn: string;
  hintNo: string;
  hintEn: string;
}

/** Infill-mønstre som støttes direkte av WASM-sliceren (three-slicer KERNEL_PATTERNS). */
export const AKSE_INFILL_PATTERNS: AkseInfillPatternOption[] = [
  { id: 'cubic', labelNo: 'Kubisk (Cubic)', labelEn: 'Cubic', hintNo: 'Standard — raskt med god 3D-styrke', hintEn: 'Default — fast with balanced 3D strength' },
  { id: 'honeycomb', labelNo: 'Bikube (Honeycomb)', labelEn: 'Honeycomb', hintNo: 'Sterkt og flott bikubemønster', hintEn: 'Strong honeycomb structure' },
  { id: 'grid', labelNo: 'Rutenett (Grid)', labelEn: 'Grid', hintNo: 'Raskt og stabilt til det meste', hintEn: 'Fast and sturdy for most prints' },
  { id: 'gyroid', labelNo: 'Gyroid', labelEn: 'Gyroid', hintNo: 'Sterkt i alle retninger uten kryssende linjer', hintEn: 'Strong in all directions without crossing lines' },
  { id: 'rectilinear', labelNo: 'Linjer (Rectilinear)', labelEn: 'Rectilinear', hintNo: 'Enkelt og raskt mønster', hintEn: 'Simple and fast infill pattern' },
  { id: 'triangles', labelNo: 'Triangler', labelEn: 'Triangles', hintNo: 'Ekstra stivt ved belastning', hintEn: 'Extra stiff under load' },
  { id: 'concentric', labelNo: 'Konsentrisk', labelEn: 'Concentric', hintNo: 'Følger ytterformen på figuren', hintEn: 'Follows the outer contour of the model' },
  { id: 'zigzag', labelNo: 'Sikksakk (Zigzag)', labelEn: 'Zigzag', hintNo: 'Sammenhengende raskt fyll', hintEn: 'Continuous fast infill' },
];

/** Enkle, brukervennlige innstillinger brukeren kan justere i slice-dialogen. */
export interface AkseSliceOptions {
  profileId: string;
  layerHeightMm: number;
  infillPercent: number;
  infillPattern?: string;
  primeMode?: 'line' | 'skirt';
  supports: boolean;
  supportStyle?: 'grid' | 'tree';
  brim: boolean;
  slowFirstLayer?: boolean;
  strongWalls?: boolean;
  zHop?: boolean;
}

/** Ett slicet lag til lag-for-lag-forhåndsvisning i 3D. */
export interface AkseSlicedLayer {
  z: number;
  idx: number;
  /**
   * Pakkede linjesegmenter for laget: 8 flyttall per segment
   * `[x0, y0, z0, role0, x1, y1, z1, role1]` eller kontinuerlige punkter
   * `[x, y, z, role, ...]` (samme konvensjon som three-slicer).
   */
  paths?: Float32Array;
}

/** Resultat fra én slicing-kjøring. */
export interface AkseSliceResult {
  gcode: string;
  layerCount: number;
  /** Estimert utskriftstid i sekunder. */
  estimatedTimeSec: number;
  /** Estimert filamentlengde i millimeter. */
  filamentMm: number;
  /** Estimert filamentvekt i gram (regnes ut fra filamentMm for PLA 1,75 mm hvis utelatt). */
  filamentGrams?: number;
  /** Advarsler fra sliceren (f.eks. 'over_bed_model'). */
  warnings?: string[];
  /** Lagdata for 3D lag-for-lag-forhåndsvisning (valgfritt). */
  layers?: AkseSlicedLayer[];
}

/** En fysisk 3D-skriver på lokalt nettverk (f.eks. fra Skaperiet-PrintManager). */
export interface AksePrinterTarget {
  id: string;
  name: string;
  status: 'ready' | 'printing' | 'offline';
  /** Fremdrift 0..1 når status === 'printing'. */
  progress?: number;
  currentFile?: string;
}

/**
 * PORT UT — in-browser slicing og valgfri direkteutskrift.
 * Host implementerer denne (typisk med `three-slicer` i en Web Worker, og
 * valgfritt koblet mot Skaperiet-PrintManager for profiler og direkteutskrift).
 */
export interface AkseSlicerPort {
  /** Tilgjengelige profiler (kan være lokale eller hentet fra PrintManager). */
  getProfiles(): Promise<AkseSlicerProfile[]> | AkseSlicerProfile[];
  /** Slice en binær STL (X/Y-sentrert rundt origo, bunn på Z=0) til G-kode. */
  slice(
    stl: ArrayBuffer,
    options: AkseSliceOptions,
    callbacks?: { onProgress?: (done: number, total: number) => void },
  ): Promise<AkseSliceResult>;
  /** Avbryt en pågående slicing (valgfritt). */
  cancel?(): void;
  /** Valgfritt: hent skrivere som er tilgjengelige på lokalt nettverk. */
  getPrinters?(): Promise<AksePrinterTarget[]>;
  /** Valgfritt: send ferdig G-kode (og STL for gjenbruk) direkte til en skriver. */
  sendToPrinter?(job: {
    printerId: string;
    filename: string;
    gcode: string;
    stl: ArrayBuffer;
    profileId: string;
  }): Promise<{ ok: boolean; message?: string }>;
}

/** Standard PLA-estimat (1,75 mm diameter, 1,24 g/cm³) når sliceren ikke oppgir gram. */
export function estimateFilamentGrams(
  filamentMm: number,
  diameterMm = 1.75,
  densityGCm3 = 1.24,
): number {
  if (!Number.isFinite(filamentMm) || filamentMm <= 0) return 0;
  const radiusMm = diameterMm / 2;
  const volumeCm3 = (filamentMm * Math.PI * radiusMm * radiusMm) / 1000;
  return Math.round(volumeCm3 * densityGCm3 * 10) / 10;
}

/** Formater sekunder til kort lesbar utskriftstid (f.eks. "1 t 25 min" eller "18 min"). */
export function formatPrintTime(seconds: number, locale: 'no' | 'en' = 'no'): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return locale === 'en' ? '< 1 min' : '< 1 min';
  const totalMin = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hours === 0) return `${mins} min`;
  const hUnit = locale === 'en' ? 'h' : 't';
  return mins === 0 ? `${hours} ${hUnit}` : `${hours} ${hUnit} ${mins} min`;
}

/**
 * Klipper bort alt under `cutHeightMm` fra bunnen av en binær STL (Z-opp)
 * og flytter kuttflaten til Z = 0, slik at utskriften starter fra ønsket lag.
 */
export function clipBinaryStlBelowZ(stlBuffer: ArrayBuffer, cutHeightMm: number): ArrayBuffer {
  if (!Number.isFinite(cutHeightMm) || cutHeightMm <= 0.01 || stlBuffer.byteLength < 84) {
    return stlBuffer.slice(0);
  }
  const dv = new DataView(stlBuffer);
  const count = dv.getUint32(80, true);
  if (count === 0 || 84 + count * 50 > stlBuffer.byteLength) return stlBuffer.slice(0);

  let minZ = Infinity;
  for (let i = 0; i < count; i++) {
    const base = 84 + i * 50;
    for (let v = 0; v < 3; v++) {
      const z = dv.getFloat32(base + 12 + v * 12 + 8, true);
      if (z < minZ) minZ = z;
    }
  }
  const planeZ = minZ + cutHeightMm;
  const outTris: Array<[[number, number, number], [number, number, number], [number, number, number]]> = [];
  const lerp = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];

  for (let i = 0; i < count; i++) {
    const base = 84 + i * 50;
    const pts: [[number, number, number], [number, number, number], [number, number, number]] = [
      [dv.getFloat32(base + 12, true), dv.getFloat32(base + 16, true), dv.getFloat32(base + 20, true)],
      [dv.getFloat32(base + 24, true), dv.getFloat32(base + 28, true), dv.getFloat32(base + 32, true)],
      [dv.getFloat32(base + 36, true), dv.getFloat32(base + 40, true), dv.getFloat32(base + 44, true)],
    ];
    const nAbove = (pts[0][2] >= planeZ ? 1 : 0) + (pts[1][2] >= planeZ ? 1 : 0) + (pts[2][2] >= planeZ ? 1 : 0);
    if (nAbove === 0) continue;
    if (nAbove === 3) {
      outTris.push([pts[0], pts[1], pts[2]]);
      continue;
    }
    const poly: Array<[number, number, number]> = [];
    for (let k = 0; k < 3; k++) {
      const a = pts[k];
      const b = pts[(k + 1) % 3];
      const aIn = a[2] >= planeZ;
      const bIn = b[2] >= planeZ;
      if (aIn) poly.push(a);
      if (aIn !== bIn) {
        const t = (planeZ - a[2]) / (b[2] - a[2]);
        poly.push(lerp(a, b, t));
      }
    }
    if (poly.length >= 3) outTris.push([poly[0], poly[1], poly[2]]);
    if (poly.length === 4) outTris.push([poly[0], poly[2], poly[3]]);
  }

  if (outTris.length === 0) return stlBuffer.slice(0);

  const out = new ArrayBuffer(84 + outTris.length * 50);
  const odv = new DataView(out);
  odv.setUint32(80, outTris.length, true);
  for (let i = 0; i < outTris.length; i++) {
    const [a, b, c] = outTris[i];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    const base = 84 + i * 50;
    odv.setFloat32(base, nx, true);
    odv.setFloat32(base + 4, ny, true);
    odv.setFloat32(base + 8, nz, true);
    for (let v = 0; v < 3; v++) {
      const p = outTris[i][v];
      const o = base + 12 + v * 12;
      odv.setFloat32(o, p[0], true);
      odv.setFloat32(o + 4, p[1], true);
      odv.setFloat32(o + 8, p[2] - planeZ, true);
    }
  }
  return out;
}
