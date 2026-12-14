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
  { id: 'adaptivecubic', labelNo: 'Adaptiv kubisk (anbefalt)', labelEn: 'Adaptive Cubic (recommended)', hintNo: 'Tett nær vegger og topp, grovere i midten — sparer tid og plast', hintEn: 'Dense near walls and top, sparser inside — saves time and filament' },
  { id: 'supportcubic', labelNo: 'Støttekubisk (Support Cubic)', labelEn: 'Support Cubic', hintNo: 'Ekstra lett — tett kun rett under toppflater', hintEn: 'Extra light — dense only right beneath top surfaces' },
  { id: 'cubic', labelNo: 'Kubisk (Cubic)', labelEn: 'Cubic', hintNo: 'Jevn 3D-styrke i hele figuren', hintEn: 'Uniform 3D strength throughout the model' },
  { id: 'crosshatch', labelNo: 'Kryssskravering (Crosshatch)', labelEn: 'Crosshatch', hintNo: 'Sterkt og stillegående uten kryssende linjer', hintEn: 'Strong and quiet without crossing lines' },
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
  /** Variabel/adaptiv laghøyde: 0,28 mm på rette partier, 0,20 mm på buer og detaljer. */
  adaptiveLayerHeight?: boolean;
  infillPercent: number;
  infillPattern?: string;
  primeMode?: 'line' | 'skirt';
  supports: boolean;
  supportStyle?: 'grid' | 'tree';
  brim: boolean;
  slowFirstLayer?: boolean;
  strongWalls?: boolean;
  zHop?: boolean;
  /** Stryking av toppflater (ironing) for ekstra glatt finish. */
  ironing?: boolean;
  /** Vasemodus (kontinuerlig spiral, én yttervegg, uten fyll og topp). */
  vaseMode?: boolean;
  /** 1-baserte lagnumre der det skal legges inn pause for fargeskift (Klipper PAUSE). */
  colorChangeLayers?: number[];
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

/** Beregnede mål for ett valgt lag i forhåndsvisningen. */
export interface AkseLayerMetrics {
  /** Laghøyde for dette laget i mm (f.eks. 0,28 eller 0,20). */
  layerHeightMm: number;
  /** Estimert fyllgrad (0–100 %) på dette laget. */
  infillPercent: number;
  /** Type fyll på laget: 'solid' (topp/bunn), 'infill' (fyll), 'mixed' eller 'none' (kun vegger). */
  fillKind: 'solid' | 'infill' | 'mixed' | 'none';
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
  /** Valgfritt: returnerer false når direkteutskrift er skrudd av (f.eks. ikke innlogget). */
  canDirectPrint?(): boolean;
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

/**
 * Beregner variabel laghøyde langs Z-aksen fra en binær STL (Z-opp) i formatet
 * `[fraZ_0, høyde_0, fraZ_1, høyde_1, ...]` som `three-slicer` tar i `variable_layer_heights`.
 *
 * Rette, vertikale vegger får `maxHeightMm` (0,28 mm) for rask utskrift, mens
 * skråflater, buer og horisontale detaljoverganger (trinn, tekst, topper) får
 * ned mot `minHeightMm` (0,20 mm) for penere overflate.
 */
export function computeAdaptiveLayerHeights(
  stlBuffer: ArrayBuffer,
  opts?: { minHeightMm?: number; maxHeightMm?: number; stepMm?: number },
): number[] {
  const minH = opts?.minHeightMm ?? 0.2;
  const maxH = opts?.maxHeightMm ?? 0.28;
  const step = opts?.stepMm ?? 0.02;
  if (stlBuffer.byteLength < 84 || minH >= maxH) return [];

  const dv = new DataView(stlBuffer);
  const count = dv.getUint32(80, true);
  if (count === 0 || 84 + count * 50 > stlBuffer.byteLength) return [];

  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < count; i++) {
    const base = 84 + i * 50;
    for (let v = 0; v < 3; v++) {
      const z = dv.getFloat32(base + 12 + v * 12 + 8, true);
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
  }
  const height = maxZ - minZ;
  if (!Number.isFinite(height) || height < 1.6) {
    return [0, minH];
  }

  const binSize = Math.max(0.5, height / 400);
  const numBins = Math.max(2, Math.ceil(height / binSize));
  const raw = new Float32Array(numBins);
  raw.fill(maxH);

  for (let i = 0; i < count; i++) {
    const base = 84 + i * 50;
    const ax = dv.getFloat32(base + 12, true);
    const ay = dv.getFloat32(base + 16, true);
    const az = dv.getFloat32(base + 20, true);
    const bx = dv.getFloat32(base + 24, true);
    const by = dv.getFloat32(base + 28, true);
    const bz = dv.getFloat32(base + 32, true);
    const cx = dv.getFloat32(base + 36, true);
    const cy = dv.getFloat32(base + 40, true);
    const cz = dv.getFloat32(base + 44, true);

    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-7) continue;
    const absNz = Math.abs(nz) / len;

    // Rent vertikale vegger trenger ikke lav laghøyde.
    if (absNz < 0.08) continue;

    const zLo = Math.min(az, bz, cz) - minZ;
    const zHi = Math.max(az, bz, cz) - minZ;

    if (absNz > 0.985) {
      // Horisontal flate: ignorer byggeplate-bunnen (z ≈ 0), men gi en tynn fin-sone
      // rundt horisontale trinn, tekst-overganger og topper.
      if (zHi < 0.3) continue;
      const b0 = Math.max(0, Math.floor((zLo - 0.6) / binSize));
      const b1 = Math.min(numBins - 1, Math.floor((zHi + 0.6) / binSize));
      for (let b = b0; b <= b1; b++) {
        if (minH < raw[b]) raw[b] = minH;
      }
      continue;
    }

    // Skråflate / bue: interpoler mellom maxH (bratt, ~0.08) og minH (slak, >= 0.45).
    const t = Math.min(1, Math.max(0, (absNz - 0.08) / (0.45 - 0.08)));
    const target = maxH - t * (maxH - minH);
    const b0 = Math.max(0, Math.floor(zLo / binSize));
    const b1 = Math.min(numBins - 1, Math.floor(zHi / binSize));
    for (let b = b0; b <= b1; b++) {
      if (target < raw[b]) raw[b] = target;
    }
  }

  // Myk overgang mellom bånd for å unngå brå skillelinjer på ytterveggen.
  const smoothed = new Float64Array(numBins);
  for (let b = 0; b < numBins; b++) {
    const prev = raw[Math.max(0, b - 1)];
    const cur = raw[b];
    const next = raw[Math.min(numBins - 1, b + 1)];
    const avg = 0.25 * prev + 0.5 * cur + 0.25 * next;
    // Bevar detaljer (ikke la glatting gjøre et detaljområde mye grovere).
    const blended = Math.min(avg, cur + step);
    const q = Math.round(blended / step) * step;
    smoothed[b] = Math.round(Math.max(minH, Math.min(maxH, q)) * 100) / 100;
  }

  // Slå sammen sammenhengende bånd med lik høyde til [fraZ, høyde, ...].
  const bands: number[] = [];
  let lastH = -1;
  for (let b = 0; b < numBins; b++) {
    const h = smoothed[b];
    if (h !== lastH) {
      const fromZ = Math.round(b * binSize * 100) / 100;
      bands.push(fromZ, h);
      lastH = h;
    }
  }
  return bands;
}

/**
 * Setter inn pause-kommando for fargeskift (standard `PAUSE` for Klipper / Neptune 4)
 * rett før de angitte 1-baserte lagnumrene i ferdig G-kode.
 * Idempotent: eventuelle tidligere fargeskift-blokker fra Akse fjernes først.
 */
export function injectColorChangePauses(
  gcode: string,
  layers: number[],
  command = 'PAUSE',
): string {
  if (!gcode) return gcode;
  // Fjern eventuelle eksisterende blokker så funksjonen kan kalles på nytt uten duplikater.
  const cleaned = gcode.replace(
    /; AKSE_COLOR_CHANGE_START[^\n]*\n[\s\S]*?; AKSE_COLOR_CHANGE_END\n?/g,
    '',
  );
  const uniqueLayers = [...new Set(layers.map((n) => Math.round(n)).filter((n) => Number.isFinite(n) && n >= 2))]
    .sort((a, b) => a - b);
  if (uniqueLayers.length === 0) return cleaned;

  const targetZeroBased = new Set(uniqueLayers.map((n) => n - 1));
  const lines = cleaned.split('\n');
  const out: string[] = [];
  let layerChangeCounter = -1;

  for (const line of lines) {
    const trimmed = line.trim();
    let matchedIdx: number | null = null;
    // three-slicer format: "; LAYER 14 Z3.080" eller ";LAYER:14"
    const m = /^;\s*LAYER(?:\s+|:)(\d+)\b/i.exec(trimmed);
    if (m) {
      matchedIdx = Number(m[1]);
    } else if (/^;\s*LAYER_CHANGE\b/i.test(trimmed)) {
      layerChangeCounter += 1;
      matchedIdx = layerChangeCounter;
    }

    if (matchedIdx !== null && targetZeroBased.has(matchedIdx)) {
      const oneBased = matchedIdx + 1;
      out.push(`; AKSE_COLOR_CHANGE_START lag ${oneBased}`);
      out.push(`M117 Fargeskift (lag ${oneBased})`);
      out.push(`${command} ; Fargeskift / Color change at layer ${oneBased}`);
      out.push('; AKSE_COLOR_CHANGE_END');
    }
    out.push(line);
  }

  return out.join('\n');
}

function pointInPolygon2D(px: number, py: number, poly: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1];
    const xj = poly[j][0], yj = poly[j][1];
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Regner ut faktisk laghøyde (mm) og estimert fyllgrad (%) for et gitt 0-basert lag
 * ut fra `layers[index].z` og `layers[index].paths` (three-slicer rolle-koding:
 * 1 = vegger, 2 = infill, 3 = topp/bunn).
 */
export function getLayerMetrics(
  layers: AkseSlicedLayer[] | undefined,
  index: number,
  lineWidthMm = 0.45,
): AkseLayerMetrics | null {
  if (!layers || index < 0 || index >= layers.length) return null;
  const layer = layers[index];
  const prevZ = index > 0 ? layers[index - 1].z : 0;
  const rawDz = layer.z - prevZ;
  const layerHeightMm = Number.isFinite(rawDz) && rawDz > 0.001
    ? Math.round(rawDz * 100) / 100
    : 0;

  const paths = layer.paths;
  if (!paths || paths.length < 8) {
    return { layerHeightMm, infillPercent: 0, fillKind: 'none' };
  }

  let infillLen = 0;
  let solidLen = 0;
  let fillMinX = Infinity, fillMaxX = -Infinity, fillMinY = Infinity, fillMaxY = -Infinity;

  // Samle lukkede veggløkker (role === 1) for å finne faktisk innvendig areal.
  const wallLoops: Array<Array<[number, number]>> = [];
  let curLoop: Array<[number, number]> = [];
  const flushLoop = () => {
    if (curLoop.length >= 4) wallLoops.push(curLoop);
    curLoop = [];
  };

  for (let i = 0; i + 7 < paths.length; i += 8) {
    const role = Math.floor(paths[i + 3]) & 15;
    const x0 = paths[i], y0 = paths[i + 1];
    const x1 = paths[i + 4], y1 = paths[i + 5];
    const d = Math.hypot(x1 - x0, y1 - y0);

    if (role === 1) {
      if (curLoop.length === 0) {
        curLoop.push([x0, y0], [x1, y1]);
      } else {
        const last = curLoop[curLoop.length - 1];
        if (Math.hypot(last[0] - x0, last[1] - y0) < 0.08) {
          curLoop.push([x1, y1]);
        } else {
          flushLoop();
          curLoop.push([x0, y0], [x1, y1]);
        }
      }
      continue;
    }

    if (curLoop.length > 0) flushLoop();
    if (role === 2) {
      infillLen += d;
      if (x0 < fillMinX) fillMinX = x0;
      if (x1 < fillMinX) fillMinX = x1;
      if (x0 > fillMaxX) fillMaxX = x0;
      if (x1 > fillMaxX) fillMaxX = x1;
      if (y0 < fillMinY) fillMinY = y0;
      if (y1 < fillMinY) fillMinY = y1;
      if (y0 > fillMaxY) fillMaxY = y0;
      if (y1 > fillMaxY) fillMaxY = y1;
    } else if (role === 3) {
      solidLen += d;
      if (x0 < fillMinX) fillMinX = x0;
      if (x1 < fillMinX) fillMinX = x1;
      if (x0 > fillMaxX) fillMaxX = x0;
      if (x1 > fillMaxX) fillMaxX = x1;
      if (y0 < fillMinY) fillMinY = y0;
      if (y1 < fillMinY) fillMinY = y1;
      if (y0 > fillMaxY) fillMaxY = y0;
      if (y1 > fillMaxY) fillMaxY = y1;
    }
  }
  if (curLoop.length > 0) flushLoop();

  if (infillLen <= 0.01 && solidLen <= 0.01) {
    return { layerHeightMm, infillPercent: 0, fillKind: 'none' };
  }
  if (infillLen <= 0.01 && solidLen > 0.01) {
    return { layerHeightMm, infillPercent: 100, fillKind: 'solid' };
  }

  // Regn ut areal + omkrets for hver lukket veggløkke og finn innvendig areal
  // (hver øys innerste veggløkke minus eventuelle hulls ytterste veggløkke).
  const polyInfo = wallLoops
    .map((pts) => {
      let area2 = 0;
      let perim = 0;
      for (let k = 0; k < pts.length - 1; k++) {
        area2 += pts[k][0] * pts[k + 1][1] - pts[k + 1][0] * pts[k][1];
        perim += Math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1]);
      }
      return { pts, area: Math.abs(area2) / 2, perim };
    })
    .filter((p) => p.area > 0.5 && p.perim > 1)
    .sort((a, b) => b.area - a.area);

  let interiorArea = 0;
  if (polyInfo.length > 0) {
    // Finn nærmeste forelder-løkke for hver løkke og skill konsentriske vegger fra hull.
    const parent = new Array<number>(polyInfo.length).fill(-1);
    const isConcentricChild = new Array<boolean>(polyInfo.length).fill(false);
    const hasConcentricChild = new Array<boolean>(polyInfo.length).fill(false);

    for (let i = 1; i < polyInfo.length; i++) {
      const pt = polyInfo[i].pts[0];
      for (let j = i - 1; j >= 0; j--) {
        if (pointInPolygon2D(pt[0], pt[1], polyInfo[j].pts)) {
          parent[i] = j;
          // To konsentriske vegger skiller seg med ~lineWidth i bredde: dA ≈ perim * lineWidth
          const deltaA = polyInfo[j].area - polyInfo[i].area;
          const approxGap = deltaA / Math.max(1, (polyInfo[j].perim + polyInfo[i].perim) / 2);
          if (approxGap <= lineWidthMm * 2.2) {
            isConcentricChild[i] = true;
            hasConcentricChild[j] = true;
          }
          break;
        }
      }
    }

    // Dybde i "kontur-hierarki" (teller bare steg som IKKE er konsentriske vegger):
    // partall (0, 2, ...) = øy (legg til innerste vegg), oddetall (1, 3, ...) = hull (trekk fra ytterste vegg).
    const contourDepth = new Array<number>(polyInfo.length).fill(0);
    for (let i = 0; i < polyInfo.length; i++) {
      if (parent[i] === -1) {
        contourDepth[i] = 0;
      } else {
        contourDepth[i] = contourDepth[parent[i]] + (isConcentricChild[i] ? 0 : 1);
      }
    }

    for (let i = 0; i < polyInfo.length; i++) {
      if (contourDepth[i] % 2 === 0) {
        if (!hasConcentricChild[i]) interiorArea += polyInfo[i].area;
      } else {
        if (!isConcentricChild[i]) interiorArea -= polyInfo[i].area;
      }
    }
  }

  if (interiorArea <= 1 && Number.isFinite(fillMinX)) {
    interiorArea = Math.max(1, (fillMaxX - fillMinX) * (fillMaxY - fillMinY));
  }

  const fillArea = (infillLen + solidLen) * lineWidthMm;
  const infillPercent = interiorArea > 0
    ? Math.max(1, Math.min(100, Math.round((fillArea / interiorArea) * 100)))
    : 0;
  const fillKind: AkseLayerMetrics['fillKind'] = solidLen > 0.01 ? 'mixed' : 'infill';

  return { layerHeightMm, infillPercent, fillKind };
}
