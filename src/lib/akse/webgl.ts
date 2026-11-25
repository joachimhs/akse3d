// Copyright (C) 2026 Skaperiet (Joachim Haagen Skeie)
// SPDX-License-Identifier: AGPL-3.0-only
// @skaperiet/akse — WebGL-deteksjon og robust oppretting av THREE.WebGLRenderer.
//
// Bakgrunn: three.js fjernet WebGL 1-støtten i r163. Fra og med den versjonen ber
// WebGLRenderer kun om en «webgl2»-kontekst, og på en maskin som bare har WebGL 1
// feiler den med «THREE.WebGLRenderer: A WebGL context could not be created».
// Det rammer bl.a. Chrome 116 på macOS 10.13 (siste Chrome-versjon på det OS-et),
// der WebGL 2 ofte ikke er tilgjengelig. Akse er derfor låst til three 0.162.x —
// siste serie som faller tilbake til WebGL 1 — og all renderer-oppretting går
// gjennom createRenderer() her, slik at en maskin helt uten WebGL får en
// forklaring i stedet for en svart flate.
import * as THREE from 'three';

export type WebGLTier =
  | 'webgl2'  // moderne nettleser — full ytelse
  | 'webgl1'  // gammel maskin/driver — three 0.162 tegner fortsatt
  | 'none';   // ingen 3D mulig

export interface WebGLSupport {
  tier: WebGLTier;
  /** Nettleserens egen forklaring (statusMessage fra webglcontextcreationerror). */
  reason?: string;
}

/** Pikselforhold-tak på WebGL 1-maskiner (gamle Retina-Mac-er). */
const LEGACY_MAX_PIXEL_RATIO = 2;

let cached: WebGLSupport | null = null;

/**
 * Hvilket WebGL-nivå nettleseren faktisk gir oss. Konstant per økt — resultatet
 * caches, og probe-konteksten frigjøres med én gang (den teller mot nettleserens
 * tak på samtidige kontekster, 16 i Chrome, til GC rydder den).
 */
export function detectWebGL(): WebGLSupport {
  if (cached) return cached;
  if (typeof document === 'undefined') {
    return { tier: 'none', reason: 'ingen DOM (server-rendering)' };
  }

  const canvas = document.createElement('canvas');
  let reason: string | undefined;
  const onError = (ev: Event) => {
    const msg = (ev as { statusMessage?: string }).statusMessage;
    if (msg) reason = String(msg).trim();
  };
  canvas.addEventListener('webglcontextcreationerror', onError);

  let tier: WebGLTier = 'none';
  let ctx: WebGLRenderingContext | WebGL2RenderingContext | null = null;
  try {
    ctx = canvas.getContext('webgl2');
    if (ctx) {
      tier = 'webgl2';
    } else {
      ctx = (canvas.getContext('webgl') ??
        canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null;
      if (ctx) tier = 'webgl1';
    }
  } catch (err) {
    reason ??= err instanceof Error ? err.message : String(err);
  }

  canvas.removeEventListener('webglcontextcreationerror', onError);
  (ctx?.getExtension('WEBGL_lose_context') as { loseContext?: () => void } | null)?.loseContext?.();

  cached = tier === 'webgl2' ? { tier } : { tier, reason };
  return cached;
}

/**
 * Pikselforhold for renderere. På WebGL 1 (typisk en gammel Retina-Mac) koster
 * full devicePixelRatio 4× så mange piksler på en GPU som allerede er svak —
 * taket på 2 er visuelt nesten umerkelig og gir en brukbar bildefrekvens.
 */
export function rendererPixelRatio(): number {
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  return detectWebGL().tier === 'webgl1' ? Math.min(dpr, LEGACY_MAX_PIXEL_RATIO) : dpr;
}

/**
 * Opprett en WebGLRenderer uten å kaste. Returnerer null hvis maskinen ikke kan
 * gi oss en kontekst i det hele tatt — kalleren viser da en forklaring til
 * brukeren i stedet for et tomt lerret.
 *
 * Andre forsøk dropper antialias: på gamle drivere er det MSAA-bufferet som ryker
 * først, ikke selve konteksten, og et bilde uten kantutjevning er bedre enn ingen.
 */
export function createRenderer(options: { antialias?: boolean } = {}): THREE.WebGLRenderer | null {
  const attempts: THREE.WebGLRendererParameters[] =
    options.antialias === false
      ? [{ antialias: false }]
      : [{ antialias: true }, { antialias: false, powerPreference: 'default' }];

  let lastReason: string | undefined;

  for (const attrs of attempts) {
    // Nytt lerret per forsøk: et lerret som allerede har fått (eller mislyktes
    // med) en kontekst kan ikke be om en ny med andre attributter.
    const canvas = document.createElement('canvas');
    let reason: string | undefined;
    const onError = (ev: Event) => {
      const msg = (ev as { statusMessage?: string }).statusMessage;
      if (msg) reason = String(msg).trim();
    };
    canvas.addEventListener('webglcontextcreationerror', onError);
    try {
      const renderer = new THREE.WebGLRenderer({ ...attrs, canvas });
      renderer.setPixelRatio(rendererPixelRatio());
      return renderer;
    } catch (err) {
      lastReason = reason ?? (err instanceof Error ? err.message : String(err));
    } finally {
      canvas.removeEventListener('webglcontextcreationerror', onError);
    }
  }

  console.warn('[akse] Fikk ikke opprettet WebGL-kontekst:', lastReason ?? 'ukjent årsak');
  return null;
}

/** Nettleserens forklaring på hvorfor 3D ikke er tilgjengelig, hvis vi har en. */
export function webglFailureReason(): string | undefined {
  return detectWebGL().reason;
}
