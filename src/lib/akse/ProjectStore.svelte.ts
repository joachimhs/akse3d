// Copyright (C) 2026 Skaperiet (Joachim Haagen Skeie)
// SPDX-License-Identifier: AGPL-3.0-only
// @skaperiet/akse — ProjectStore

import type { AkseProject, Shape, ShapeKind } from '$lib/models';
import { blankProject, DEFAULT_COLORS, DEFAULT_WORKPLANE } from '$lib/models';
import { defaultsForKind } from './shapes';
import { shapeHalfExtents } from './resizeSelection';
import type { SketchData } from './plantegning/sketchTypes';
import { DEFAULT_EXTRUDE_HEIGHT_MM } from './plantegning/sketchTypes';
import { computeSketchBbox } from './plantegning/sketchExtrude';
import { normalizeScribbleStroke } from './scribbleGeometry';
import { radialPlacements, type RadialAxis } from './radialArray';
import { generateUuidIsh } from '$lib/util/uuid';
import type { AkseStoragePort } from '$lib/config';

/** Hvor dypt et navn preges inn i eller står opp fra en flate (mm). */
export const TEXT_RELIEF_MM = 1.2;

export type InputMode = 'pointer' | 'touch';
export type SceneTheme = 'dark' | 'light';

export class ProjectStore {
  project = $state<AkseProject>(blankProject('anonymous'));
  selectedIds = $state<Set<string>>(new Set());
  inputMode = $state<InputMode>('pointer');
  // Bakgrunns-tema for 3D-scenen. Per-sesjon UX-preferanse (som inputMode) —
  // bevisst IKKE en del av prosjekt-state, og bevares på tvers av init().
  sceneTheme = $state<SceneTheme>('light');
  // Rotasjons-snap i grader (1/22.5/45/90). Per-sesjon UX-preferanse delt mellom
  // scene-verktøylinjen og rotasjons-sliderne i Egenskaper-panelet.
  rotateSnapDeg = $state<number>(22.5);
  // True mens en tung CSG-kompilering pågår (f.eks. gruppering av tekst). Settes
  // av groupSelected() og nullstilles av SceneCanvas når rebuild er ferdig —
  // brukes til å vise en spinner.
  isCompiling = $state(false);
  currentUser = $state<string>('anonymous');
  readOnly = $state<boolean>(false);
  pendingShapeKind = $state<ShapeKind | null>(null);

  // ID til sketch-shape som skal re-redigeres. ShapeLibrary observerer dette
  // og åpner PlantegningEditor med shape.sketchData.
  editingSketchId = $state<string | null>(null);

  // Samme mekanikk for tegninger: ShapeLibrary åpner ScribbleEditor med
  // figurens egne streker.
  editingScribbleId = $state<string | null>(null);

  // Live speil av skissen som er åpen i Plantegning-editoren (null når lukket).
  // Settes av PlantegningEditor; brukes av guide-validatorene så steg kan få
  // grønn hake mens brukeren fortsatt tegner. Ikke en del av prosjekt-state.
  activeSketchData = $state<SketchData | null>(null);

  // True mens en editor-modal (Plantegning/Tegning) er åpen. Settes av
  // ShapeLibrary; guideboblen flytter seg til venstre side så den ikke
  // dekker modalens «Lag 3D-modell»-knapp nede til høyre.
  editorModalOpen = $state(false);

  // Hurtigtast-panelet. Åpnes fra knappen i scenen og av ?-tasten; ligger her
  // fordi knappen står i SceneCanvas mens modalen rendres av Akse.svelte.
  shortcutsOpen = $state(false);

  // Sann bounding-boks i bruker-rom for kompilerte CSG-grupper (særlig viktig
  // når et hull kutter bort bunnen av en figur — da er den virkelige bunnen
  // høyere enn de rå medlemsboksene). Oppdateres av SceneCanvas etter CSG-bygg;
  // ikke en del av prosjekt-state eller angre-historikk.
  compiledGroupBounds = $state<Map<string, { min: [number, number, number]; max: [number, number, number] }>>(new Map());

  setCompiledGroupBounds(
    bounds: Map<string, { min: [number, number, number]; max: [number, number, number] }>,
  ): void {
    this.compiledGroupBounds = bounds;
  }

  /**
   * Samlet bounding-boks for `shapes` i bruker-rom. For grupper som har en
   * kompilert CSG-boks (f.eks. figur der et hull har kuttet bort bunnen) brukes
   * den sanne boksen i stedet for rå medlemsbokser.
   */
  selectionBounds(
    shapes: Shape[],
  ): { min: [number, number, number]; max: [number, number, number] } | null {
    if (shapes.length === 0) return null;
    const min: [number, number, number] = [Infinity, Infinity, Infinity];
    const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
    const seenGroups = new Set<string>();
    for (const s of shapes) {
      if (s.groupId) {
        const gb = this.compiledGroupBounds.get(s.groupId);
        if (gb) {
          if (!seenGroups.has(s.groupId)) {
            seenGroups.add(s.groupId);
            for (let a = 0; a < 3; a++) {
              min[a] = Math.min(min[a], gb.min[a]);
              max[a] = Math.max(max[a], gb.max[a]);
            }
          }
          continue;
        }
      }
      const half = shapeHalfExtents(s);
      for (let a = 0; a < 3; a++) {
        min[a] = Math.min(min[a], s.position[a] - half[a]);
        max[a] = Math.max(max[a], s.position[a] + half[a]);
      }
    }
    if (!Number.isFinite(min[0])) return null;
    return { min, max };
  }

  // Persistens-porten host injiserer. ProjectStore kjenner ingen konkret backend.
  private storage?: AkseStoragePort;
  private onCloudSave?: (projectId: string) => void;

  constructor(storage?: AkseStoragePort, onCloudSave?: (projectId: string) => void) {
    this.storage = storage;
    this.onCloudSave = onCloudSave;
  }

  /** Be ShapeLibrary åpne PlantegningEditor for en eksisterende sketch-shape. */
  requestEditSketch(id: string): void {
    if (this.readOnly) return;
    const shape = this.project.shapes.find(s => s.id === id);
    if (!shape || shape.kind !== 'sketch') return;
    this.editingSketchId = id;
  }

  /** Be ShapeLibrary åpne ScribbleEditor for en eksisterende tegning. */
  requestEditScribble(id: string): void {
    if (this.readOnly) return;
    const shape = this.project.shapes.find(s => s.id === id);
    if (!shape || shape.kind !== 'scribble') return;
    this.editingScribbleId = id;
  }

  // Fargerotasjon for nye shapes. Bevisst IKKE $state: aldri lest fra UI,
  // og er ikke en del av undo/redo-historikken (resetter ved init).
  private nextColorIndex = 0;

  // Sporer om dette prosjektet er lagret til cloud minst én gang.
  // $state slik at hasUnsavedChanges() er reaktivt i komponenter.
  private savedToCloud = $state(false);
  // Teller alle endringer som bør lagres (figurer, navn, beskrivelse, angre/gjør om,
  // og gjenopprettet kladd). Sammenlignes med savedVersion for å unngå både at
  // gjenopprettede kladder ser «rene» ut og at endringer mens save() pågår mistes.
  private mutationVersion = $state(0);
  private savedVersion = $state(0);

  // $state-arrays så canUndo/canRedo blir reaktivt og knappene i TopBar viser riktig state
  private undoStack = $state<Shape[][]>([]);
  private redoStack = $state<Shape[][]>([]);
  private readonly MAX_HISTORY = 50;

  canUndo = $derived(this.undoStack.length > 0);
  canRedo = $derived(this.redoStack.length > 0);

  /** True hvis prosjektet finnes i cloud (har vært lagret minst én gang). */
  isInCloud = $derived(this.savedToCloud);

  init(
    project: AkseProject,
    user: string,
    readOnly = false,
    isFromCloud = true,
    hasUnsavedChanges = !isFromCloud,
  ): void {
    // inputMode er med vilje BEVART — det er en per-sesjon UX-preferanse, ikke prosjekt-state.
    // Defensiv: sikre at shapes/workplaneSize er gyldige arrays selv om innkommende data er ufullstendig.
    const safeProject: AkseProject = {
      ...project,
      shapes: Array.isArray(project.shapes) ? project.shapes : [],
      workplaneSize: Array.isArray(project.workplaneSize) ? project.workplaneSize : DEFAULT_WORKPLANE,
    };
    this.project = safeProject;
    this.currentUser = user;
    this.readOnly = readOnly;
    this.selectedIds = new Set();
    this.nextColorIndex = safeProject.shapes.length;
    this.undoStack = [];
    this.redoStack = [];
    this.savedToCloud = isFromCloud;
    this.mutationVersion = hasUnsavedChanges ? 1 : 0;
    this.savedVersion = 0;
  }

  /**
   * Oppdater gjeldende bruker (f.eks. når session autentiseres asynkront etter
   * mount) uten å nullstille prosjektet eller angre-historikken.
   */
  syncUser(user: string, readOnly: boolean): void {
    this.currentUser = user;
    this.readOnly = readOnly;
    if (!this.savedToCloud && user !== 'anonymous' && this.project.user !== user) {
      this.project = { ...this.project, user };
    }
  }

  /**
   * Legg til en ny shape. Returnerer den nye shape-en (med ny uuid).
   * MERK: Dette er den ENESTE mutasjons-metoden som THROWER på readOnly —
   * andre metoder returnerer void/no-op stille. Årsak: callers forventer
   * et returverdi-objekt, og en silent no-op ville gitt `.id`-crash nedstrøms.
   * Caller bør sjekke `store.readOnly` selv før kall.
   */
  addShape(kind: ShapeKind, positionOverride?: [number, number, number]): Shape {
    if (this.readOnly) throw new Error('read-only');
    this.snapshot();
    const { size, position: defaultPos } = defaultsForKind(kind);
    // Hvis posisjon overstyres (f.eks. fra click-to-place), behold default Z (size[2]/2)
    // for å sørge for at figuren lander på arbeidsflaten.
    const position: [number, number, number] = positionOverride
      ? [positionOverride[0], positionOverride[1], defaultPos[2]]
      : defaultPos;
    const shape: Shape = {
      id: crypto.randomUUID(),
      kind,
      position,
      rotation: [0, 0, 0],
      size,
      color: DEFAULT_COLORS[this.nextColorIndex % DEFAULT_COLORS.length],
      mode: 'solid',
      groupId: null,
      ...(kind === 'text' ? { text: 'Tekst', textHeight: 5 } : {}),
    };
    this.nextColorIndex++;
    this.project = {
      ...this.project,
      shapes: [...this.project.shapes, shape],
    };
    this.selectedIds = new Set([shape.id]);
    this.pendingShapeKind = null;  // avslutt place-mode etter plassering
    return shape;
  }

  /**
   * Sett en figur-type som "pending" — neste klikk på arbeidsflaten plasserer den.
   * Sett til null for å avbryte.
   */
  setPendingShape(kind: ShapeKind | null): void {
    if (this.readOnly) return;
    this.pendingShapeKind = kind;
  }

  /**
   * Spesialisert variant av addShape for 'scribble' — krever et punktarray.
   * Punktene er flat [x0,y0,x1,y1,...] i mm sentrert om origo.
   */
  addScribbleShape(paths: number[][], fill = false, strokeMm?: number): Shape {
    if (this.readOnly) throw new Error('read-only');
    this.snapshot();

    const stroke = normalizeScribbleStroke(strokeMm);
    const { width: drawnW, depth: drawnD } = scribbleFootprint(paths, stroke, fill);
    const defaults = defaultsForKind('scribble');
    const size: [number, number, number] = [drawnW, drawnD, defaults.size[2]];
    const position: [number, number, number] = [0, 0, defaults.size[2] / 2];

    const shape: Shape = {
      id: crypto.randomUUID(),
      kind: 'scribble',
      position,
      rotation: [0, 0, 0],
      size,
      color: DEFAULT_COLORS[this.nextColorIndex % DEFAULT_COLORS.length],
      mode: 'solid',
      groupId: null,
      paths,
      scribbleFill: fill,
      // Må lagres her også, ikke bare i updateScribbleShape: uten den falt en
      // nytegnet strek tilbake til standardtykkelsen med én gang den ble bygget.
      scribbleStroke: stroke,
    };
    this.nextColorIndex++;
    this.project = {
      ...this.project,
      shapes: [...this.project.shapes, shape],
    };
    this.selectedIds = new Set([shape.id]);
    return shape;
  }

  /**
   * Spesialisert variant av addShape for 'sketch' — krever SketchData (figurer + dimensjoner).
   * Bbox av sketchen overskriver default size.
   */
  addSketchShape(data: SketchData): Shape {
    if (this.readOnly) throw new Error('read-only');
    this.snapshot();
    const bbox = computeSketchBbox(data);
    const r2 = (v: number) => Math.round(v * 100) / 100;
    const drawnW = Math.max(0.1, r2(bbox.width));
    const drawnD = Math.max(0.1, r2(bbox.height));
    const extrudeHeight = data.extrudeHeight || DEFAULT_EXTRUDE_HEIGHT_MM;
    const size: [number, number, number] = [drawnW, drawnD, extrudeHeight];
    const position: [number, number, number] = [0, 0, extrudeHeight / 2];

    const shape: Shape = {
      id: crypto.randomUUID(),
      kind: 'sketch',
      position,
      rotation: [0, 0, 0],
      size,
      color: DEFAULT_COLORS[this.nextColorIndex % DEFAULT_COLORS.length],
      mode: 'solid',
      groupId: null,
      sketchData: data,
    };
    this.nextColorIndex++;
    this.project = {
      ...this.project,
      shapes: [...this.project.shapes, shape],
    };
    this.selectedIds = new Set([shape.id]);
    return shape;
  }

  /**
   * Oppdater strekene på en eksisterende tegning. Bredde og dybde regnes på
   * nytt fra den nye tegningen (samme regel som addScribbleShape), mens høyden
   * og posisjonen beholdes — brukeren kan ha justert dem i egenskapspanelet.
   */
  updateScribbleShape(id: string, paths: number[][], fill: boolean, strokeMm?: number): void {
    if (this.readOnly) return;
    this.snapshot();
    const stroke = normalizeScribbleStroke(strokeMm);
    const { width, depth } = scribbleFootprint(paths, stroke, fill);
    this.project = {
      ...this.project,
      shapes: this.project.shapes.map((s) => {
        if (s.id !== id) return s;
        return {
          ...s,
          paths: paths.map((p) => [...p]),
          scribbleFill: fill,
          scribbleStroke: stroke,
          size: [width, depth, s.size[2]] as [number, number, number],
        };
      }),
    };
  }

  /**
   * Spesialisert variant av addShape for 'stl' — krever parsede STL-data
   * (fra parseStl i stlImport.ts). Modeller større enn arbeidsplaten skaleres
   * uniformt ned så de passer; ellers beholdes faktisk mm-størrelse fra filen.
   */
  addStlShape(parsed: { data: string; size: [number, number, number] }, name?: string): Shape {
    if (this.readOnly) throw new Error('read-only');
    this.snapshot();

    const [pw, pd, ph] = parsed.size;
    const [wpW, wpD, wpH] = this.project.workplaneSize;
    const fit = Math.min(1, wpW / pw, wpD / pd, wpH / ph);
    const r1 = (n: number) => Math.max(0.1, Math.round(n * 10) / 10);
    const size: [number, number, number] = [r1(pw * fit), r1(pd * fit), r1(ph * fit)];
    const position: [number, number, number] = [0, 0, size[2] / 2];

    const shape: Shape = {
      id: crypto.randomUUID(),
      kind: 'stl',
      position,
      rotation: [0, 0, 0],
      size,
      color: DEFAULT_COLORS[this.nextColorIndex % DEFAULT_COLORS.length],
      mode: 'solid',
      groupId: null,
      stlData: parsed.data,
      ...(name ? { stlName: name } : {}),
    };
    this.nextColorIndex++;
    this.project = {
      ...this.project,
      shapes: [...this.project.shapes, shape],
    };
    this.selectedIds = new Set([shape.id]);
    return shape;
  }

  /**
   * Oppdater sketchData på en eksisterende sketch-shape, og rekompute bbox-baserte
   * size[0] og size[2] (size[1] = høyde styres separat).
   */
  updateSketchShape(id: string, data: SketchData): void {
    if (this.readOnly) return;
    this.snapshot();
    const bbox = computeSketchBbox(data);
    const r2 = (v: number) => Math.round(v * 100) / 100;
    const drawnW = Math.max(0.1, r2(bbox.width));
    const drawnD = Math.max(0.1, r2(bbox.height));
    this.project = {
      ...this.project,
      shapes: this.project.shapes.map((s) => {
        if (s.id !== id) return s;
        // size[0]=width, size[1]=depth, size[2]=height (samme konvensjon som scribble)
        const newSize: [number, number, number] = [drawnW, drawnD, data.extrudeHeight];
        // position[2] er SENTER, så en ny høyde (eller dybde for en rotert figur)
        // må flytte senteret — ellers blir figuren stående og sveve eller gå under platen.
        // Vi holder bunnen der den var; står den på platen, blir den stående på platen.
        const bunn = s.position[2] - shapeHalfExtents(s)[2];
        const updated = { ...s, sketchData: data, size: newSize };
        const newPosition: [number, number, number] = [
          s.position[0],
          s.position[1],
          bunn + shapeHalfExtents(updated)[2],
        ];
        return clampToGround({ ...updated, position: newPosition });
      }),
    };
  }

  updateShape(id: string, patch: Partial<Shape>): void {
    if (this.readOnly) return;
    this.snapshot();
    const all = this.project.shapes;
    this.project = {
      ...this.project,
      shapes: all.map((s) =>
        s.id === id ? applyShapePatch(s, patch, all) : s,
      ),
    };
  }

  updateShapes(ids: string[], patch: Partial<Shape>): void {
    if (this.readOnly) return;
    this.snapshot();
    const idSet = new Set(ids);
    const all = this.project.shapes;
    this.project = {
      ...this.project,
      shapes: all.map((s) =>
        idSet.has(s.id) ? applyShapePatch(s, patch, all) : s,
      ),
    };
  }

  /**
   * Oppdater posisjon (og eventuelt rotasjon) på flere figurer samtidig som ett
   * samlet angre-steg, uten at enkeltfigurer i en gruppe klampes hver for seg
   * og glir fra hverandre. Grupper uten hull klampes samlet mot Z ≥ 0; grupper
   * med hull kan ha medlemmer under Z = 0 slik at det utskårne resultatet kan
   * hvile på platen.
   */
  applyRigidTransforms(
    updates: Map<string, { position: [number, number, number]; rotation?: [number, number, number] }>,
  ): void {
    if (this.readOnly || updates.size === 0) return;
    this.snapshot();
    const nextShapes = this.project.shapes.map((s) => {
      const u = updates.get(s.id);
      if (!u) return s;
      return {
        ...s,
        position: u.position,
        ...(u.rotation ? { rotation: u.rotation } : {}),
      };
    });

    // Klamp ugrupperte figurer enkeltvis og grupper uten hull samlet.
    const groupLift = new Map<string, number>();
    const groupHasHole = new Set<string>();
    for (const s of nextShapes) {
      if (s.groupId && s.mode === 'hole') groupHasHole.add(s.groupId);
    }
    for (const s of nextShapes) {
      if (!updates.has(s.id)) continue;
      if (s.groupId) {
        if (groupHasHole.has(s.groupId)) continue;
        const bottom = s.position[2] - shapeHalfExtents(s)[2];
        if (bottom < 0) {
          groupLift.set(s.groupId, Math.max(groupLift.get(s.groupId) ?? 0, -bottom));
        }
      }
    }

    const clamped = nextShapes.map((s) => {
      if (!updates.has(s.id)) return s;
      if (s.groupId) {
        const lift = groupLift.get(s.groupId);
        if (lift) {
          return { ...s, position: [s.position[0], s.position[1], s.position[2] + lift] as [number, number, number] };
        }
        return s;
      }
      return clampToGround(s);
    });

    this.project = { ...this.project, shapes: clamped };
  }

  deleteShapes(ids: string[]): void {
    if (this.readOnly) return;
    this.snapshot();
    const idSet = new Set(ids);
    this.project = {
      ...this.project,
      shapes: this.project.shapes.filter((s) => !idSet.has(s.id)),
    };
    this.selectedIds = new Set();
  }

  // «Klon og gjenta»: husk forrige klon (ids, posisjon ved kloning, steg-vektor).
  // Klones samme utvalg igjen etter at brukeren har flyttet det, gjentas flyttingen —
  // slik bygger man rekker/mønstre med gjentatte kloninger (Tinkercad-style Ctrl+D).
  private lastDup: {
    ids: Set<string>;
    spawn: Map<string, [number, number, number]>;
    step: [number, number, number];
  } | null = null;

  duplicateSelected(): void {
    if (this.readOnly) return;
    const selected = this.project.shapes.filter((s) => this.selectedIds.has(s.id));
    if (selected.length === 0) return;
    this.snapshot();

    // Steg: standard +10/+10. Men er utvalget forrige klon, blir steget
    // forrige steg + det brukeren har flyttet klonen siden den ble laget.
    let step: [number, number, number] = [10, 10, 0];
    const ld = this.lastDup;
    if (
      ld &&
      ld.ids.size === this.selectedIds.size &&
      [...this.selectedIds].every((id) => ld.ids.has(id))
    ) {
      const ref = selected[0];
      const spawn = ld.spawn.get(ref.id);
      if (spawn) {
        step = [
          ld.step[0] + (ref.position[0] - spawn[0]),
          ld.step[1] + (ref.position[1] - spawn[1]),
          ld.step[2] + (ref.position[2] - spawn[2]),
        ];
      }
    }

    const newShapes = selected.map((s) => clampToGround({
      ...s,
      id: crypto.randomUUID(),
      position: [
        s.position[0] + step[0],
        s.position[1] + step[1],
        s.position[2] + step[2],
      ] as [number, number, number],
      groupId: null,  // duplikater er alltid ugrupperte
      groupPath: undefined,
    }));
    this.project = {
      ...this.project,
      shapes: [...this.project.shapes, ...newShapes],
    };
    this.selectedIds = new Set(newShapes.map((s) => s.id));
    this.lastDup = {
      ids: new Set(newShapes.map((s) => s.id)),
      spawn: new Map(newShapes.map((s) => [s.id, [...s.position] as [number, number, number]])),
      step,
    };
  }

  // --- Utklippstavle (kopier/lim inn, intern per økt) ---

  private clipboard = $state<Shape[] | null>(null);
  private pasteCount = 0;

  canPaste = $derived(this.clipboard !== null && this.clipboard.length > 0);

  /**
   * Kopier utvalget jevnt rundt et punkt — standard midten av arbeidsplaten.
   *
   * Midten av platen og ikke midten av utvalget: det man lager på denne måten
   * er snøkrystaller, stjerner og kranser, der ett element skal gjentas rundt
   * en felles midte. Legger man armen med innerenden mot midten av platen,
   * blir resultatet det man ser for seg.
   *
   * `axis` velger hvilken vei ringen går: z (standard) legger den flatt på
   * platen, x og y stiller den på høykant.
   */
  radialCopySelected(count: number, axis: RadialAxis = 2): void {
    if (this.readOnly) return;
    const selected = this.project.shapes.filter((s) => this.selectedIds.has(s.id));
    if (selected.length === 0) return;

    // Aksen går gjennom midten av platen, i høyden til det som er valgt.
    // For z betyr det den loddrette linja gjennom midten; for x og y en
    // vannrett linje i samme høyde som figuren, så ringen ikke havner
    // halvveis under platen.
    let minZ = Infinity, maxZ = -Infinity;
    for (const s of selected) {
      const halfZ = shapeHalfExtents(s)[2];
      minZ = Math.min(minZ, s.position[2] - halfZ);
      maxZ = Math.max(maxZ, s.position[2] + halfZ);
    }
    const pivot: [number, number, number] = [0, 0, (minZ + maxZ) / 2];

    const placements = radialPlacements(selected, count, axis, pivot);
    if (placements.length === 0) return;

    this.snapshot();
    const kilde = new Map(selected.map((s) => [s.id, s]));
    // Hver kopi får sine egne gruppe-id-er, så en kopiert gruppe blir én enhet
    // for seg og ikke smelter sammen med originalen.
    const gruppeForKopi = new Map<string, string>();
    const nye: Shape[] = [];

    for (const p of placements) {
      const src = kilde.get(p.sourceId);
      if (!src) continue;
      const srcPath = effectiveGroupPath(src);
      let groupId: string | null = null;
      let groupPath: string[] | undefined = undefined;
      if (srcPath.length > 0) {
        groupPath = srcPath.map((gid) => {
          const nøkkel = `${p.copyIndex}:${gid}`;
          if (!gruppeForKopi.has(nøkkel)) gruppeForKopi.set(nøkkel, crypto.randomUUID());
          return gruppeForKopi.get(nøkkel)!;
        });
        groupId = groupPath[0];
      }
      nye.push({
        ...src,
        id: crypto.randomUUID(),
        position: p.position,
        rotation: p.rotation,
        groupId,
        groupPath,
      });
    }
    if (nye.length === 0) return;

    this.project = { ...this.project, shapes: [...this.project.shapes, ...nye] };
    this.selectedIds = new Set([...selected.map((s) => s.id), ...nye.map((s) => s.id)]);
    if (nye.some((s) => s.kind === 'text' || s.kind === 'sketch' || s.kind === 'scribble' || s.kind === 'stl')) {
      this.isCompiling = true;
    }
  }

  /**
   * Legg tekst på toppflaten av en figur, hevet eller gravert, og grupper de to.
   *
   * Tekst finnes som figur fra før, men å få den til å ligge *på* en flate
   * krever at man senker den nøyaktig halvveis ned i figuren og grupperer —
   * for mange steg til at et navn blir med på julepynten. Her er det ett valg:
   * skrive navnet, og velge om det skal stå opp eller graves inn.
   */
  addTextOnFace(targetId: string, text: string, relief: 'raised' | 'engraved'): Shape | null {
    if (this.readOnly) return null;
    const trimmet = text.trim();
    if (!trimmet) return null;
    const target = this.project.shapes.find((s) => s.id === targetId);
    if (!target) return null;

    this.snapshot();

    const toppZ = target.position[2] + shapeHalfExtents(target)[2];
    // Litt smalere enn figuren, så det alltid er gods igjen rundt teksten.
    const bredde = Math.max(8, Math.round(target.size[0] * 0.8));
    // Grovt anslag på høyden. Den brukes bare til etikettene — selve geometrien
    // skaleres etter bredden i buildTextGeometrySync.
    const høyde = Math.max(4, Math.round((bredde * 1.4) / Math.max(1, trimmet.length)));
    const dybde = TEXT_RELIEF_MM;

    const gravert = relief === 'engraved';
    const nyGruppe = crypto.randomUUID();
    const targetGroupId = target.groupId;
    const shape: Shape = {
      id: crypto.randomUUID(),
      kind: 'text',
      // Gravert tekst ligger nede i flaten, hevet tekst står oppå den.
      position: [
        target.position[0],
        target.position[1],
        gravert ? toppZ - dybde / 2 : toppZ + dybde / 2,
      ],
      // Følger figurens dreining om den loddrette aksen, så teksten står rett
      // vei på en pynt som er snudd.
      rotation: [0, 0, target.rotation[2]],
      size: [bredde, høyde, dybde],
      color: target.color,
      mode: gravert ? 'hole' : 'solid',
      groupId: nyGruppe,
      groupPath: [nyGruppe],
      text: trimmet,
      textHeight: høyde,
    };

    const berørteIds: string[] = [shape.id];
    this.project = {
      ...this.project,
      shapes: [
        ...this.project.shapes.map((s) => {
          const tilhørerTarget = s.id === targetId || (targetGroupId !== null && s.groupId === targetGroupId);
          if (!tilhørerTarget) return s;
          berørteIds.push(s.id);
          return { ...s, groupId: nyGruppe, groupPath: [nyGruppe, ...effectiveGroupPath(s)] };
        }),
        shape,
      ],
    };
    this.selectedIds = new Set(berørteIds);
    // Tekst-CSG tar tid på eldre maskiner — vis spinneren mens den går.
    this.isCompiling = true;
    return shape;
  }

  copySelected(): void {
    const sel = this.selectedShapes();
    if (sel.length === 0) return;
    this.clipboard = $state.snapshot(sel) as Shape[];
    this.pasteCount = 0;
  }

  paste(): void {
    if (this.readOnly || !this.clipboard || this.clipboard.length === 0) return;
    this.snapshot();
    // Kumulativ forskyvning så gjentatte lim-inn ikke lander oppå hverandre
    this.pasteCount++;
    const offset = 10 * this.pasteCount;
    // Behold gruppering (inkludert nøsting) innad i det limte: remap gamle groupId-er til nye
    const groupMap = new Map<string, string>();
    const newShapes = this.clipboard.map((s) => {
      const srcPath = effectiveGroupPath(s);
      let groupId: string | null = null;
      let groupPath: string[] | undefined = undefined;
      if (srcPath.length > 0) {
        groupPath = srcPath.map((gid) => {
          if (!groupMap.has(gid)) groupMap.set(gid, crypto.randomUUID());
          return groupMap.get(gid)!;
        });
        groupId = groupPath[0];
      }
      return clampToGround({
        ...s,
        id: crypto.randomUUID(),
        groupId,
        groupPath,
        position: [s.position[0] + offset, s.position[1] + offset, s.position[2]] as [number, number, number],
      });
    });
    this.project = {
      ...this.project,
      shapes: [...this.project.shapes, ...newShapes],
    };
    this.selectedIds = new Set(newShapes.map((s) => s.id));
  }

  groupSelected(): void {
    if (this.readOnly) return;
    const selected = this.selectedShapes();
    if (selected.length < 2) return;

    // Utvid til hele medlemsmassen av eventuelle valgte grupper, og krev minst
    // to distinkte enheter på toppnivå (ikke pakk én eksisterende gruppe inn i seg selv).
    const selectedGroups = new Set(selected.map((s) => s.groupId).filter(Boolean) as string[]);
    const members = this.project.shapes.filter(
      (s) => this.selectedIds.has(s.id) || (s.groupId !== null && selectedGroups.has(s.groupId)),
    );
    const topUnits = new Set(members.map((s) => s.groupId ?? s.id));
    if (topUnits.size < 2) return;

    this.snapshot();
    const newGroupId = crypto.randomUUID();
    const memberIdSet = new Set(members.map((s) => s.id));
    this.project = {
      ...this.project,
      shapes: this.project.shapes.map((s) => {
        if (!memberIdSet.has(s.id)) return s;
        return {
          ...s,
          groupId: newGroupId,
          groupPath: [newGroupId, ...effectiveGroupPath(s)],
        };
      }),
    };
    this.selectedIds = memberIdSet;

    // Tung geometri (tekst/plantegning/scribble) i gruppen betyr at CSG-
    // kompileringen kan ta tid — vis spinner. Enkle primitiver kompileres raskt
    // nok til at en spinner bare ville blinket. SceneCanvas nullstiller flagget
    // når den påfølgende rebuild-en er ferdig.
    if (members.some((s) => s.kind === 'text' || s.kind === 'sketch' || s.kind === 'scribble' || s.kind === 'stl')) {
      this.isCompiling = true;
    }
  }

  ungroupSelected(): void {
    if (this.readOnly) return;
    if (this.selectedIds.size === 0) return;
    // Plukk alle ytterste grupper som er valgt og skrell av ett nivå (beholder
    // eventuelle indre grupper — f.eks. figur-med-hull — intakte).
    const affectedGroups = new Set(
      this.project.shapes
        .filter((s) => this.selectedIds.has(s.id) && s.groupId)
        .map((s) => s.groupId!),
    );
    if (affectedGroups.size === 0) return;
    this.snapshot();
    this.project = {
      ...this.project,
      shapes: this.project.shapes.map((s) => {
        if (!s.groupId || !affectedGroups.has(s.groupId)) return s;
        const rest = effectiveGroupPath(s).slice(1);
        return {
          ...s,
          groupId: rest[0] ?? null,
          groupPath: rest.length > 0 ? rest : undefined,
        };
      }),
    };
  }

  // --- Juster/fordel ---

  // Hover-preview: id → posisjonen figuren ville fått. SceneCanvas tegner
  // skygge-figurer fra denne; TransformPanel setter/nullstiller den på hover.
  alignPreview = $state<Map<string, [number, number, number]> | null>(null);

  /**
   * Juster valgte figurer langs en akse mot utvalgets felles bounding-boks.
   * edge: 'min' = venstre/foran/bunn, 'mid' = midt, 'max' = høyre/bak/topp.
   * Bbox per figur = position ± size/2 (samme tilnærming som groupBox i panelet).
   */
  alignSelected(axis: 0 | 1 | 2, edge: 'min' | 'mid' | 'max'): void {
    if (this.readOnly) return;
    this.applyMoves(computeAlignedPositions(this.selectedShapesInOrder(), axis, edge));
  }

  /**
   * Fordel valgte figurer jevnt langs en akse (krever 3+). Ytterste to figurer
   * ligger fast; de mellom flyttes så luften (kant-til-kant) blir lik. Hvis
   * figurene overlapper (negativ luft), fordeles sentrene jevnt i stedet.
   */
  distributeSelected(axis: 0 | 1 | 2): void {
    if (this.readOnly) return;
    this.applyMoves(computeDistributedPositions(this.selectedShapes(), axis));
  }

  /**
   * Juster valgte figurer i begge plan-aksene samtidig (3×3-rutenettet i panelet,
   * sett ovenfra): xEdge = venstre/midt/høyre, yEdge = foran(bunn)/senter/bak(topp).
   */
  alignSelectedXY(xEdge: 'min' | 'mid' | 'max', yEdge: 'min' | 'mid' | 'max'): void {
    if (this.readOnly) return;
    this.applyMoves(computeAlignedPositionsXY(this.selectedShapesInOrder(), xEdge, yEdge));
  }

  /** Vis skygge-preview av alignSelected uten å endre noe. */
  previewAlign(axis: 0 | 1 | 2, edge: 'min' | 'mid' | 'max'): void {
    const moves = computeAlignedPositions(this.selectedShapesInOrder(), axis, edge);
    this.alignPreview = moves.size > 0 ? moves : null;
  }

  /** Vis skygge-preview av alignSelectedXY uten å endre noe. */
  previewAlignXY(xEdge: 'min' | 'mid' | 'max', yEdge: 'min' | 'mid' | 'max'): void {
    const moves = computeAlignedPositionsXY(this.selectedShapesInOrder(), xEdge, yEdge);
    this.alignPreview = moves.size > 0 ? moves : null;
  }

  /** Vis skygge-preview av distributeSelected uten å endre noe. */
  previewDistribute(axis: 0 | 1 | 2): void {
    const moves = computeDistributedPositions(this.selectedShapes(), axis);
    this.alignPreview = moves.size > 0 ? moves : null;
  }

  clearAlignPreview(): void {
    this.alignPreview = null;
  }

  private applyMoves(moves: Map<string, [number, number, number]>): void {
    this.alignPreview = null;
    if (moves.size === 0) return;
    this.snapshot();
    this.project = {
      ...this.project,
      shapes: this.project.shapes.map((s) => {
        const p = moves.get(s.id);
        return p ? { ...s, position: p } : s;
      }),
    };
  }

  selectOne(id: string): void {
    this.selectedIds = new Set([id]);
  }

  toggleSelect(id: string): void {
    const next = new Set(this.selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    this.selectedIds = next;
  }

  deselectAll(): void {
    this.selectedIds = new Set();
  }

  selectAll(): void {
    this.selectedIds = new Set(this.project.shapes.map((s) => s.id));
  }

  setName(name: string): void {
    if (this.readOnly) return;
    if (this.project.name === name) return;
    this.project = { ...this.project, name };
    this.mutationVersion++;
  }

  setDescription(description: string): void {
    if (this.readOnly) return;
    if ((this.project.description ?? '') === description) return;
    this.project = { ...this.project, description };
    this.mutationVersion++;
  }

  setInputMode(mode: InputMode): void {
    this.inputMode = mode;
  }

  /** Veksle 3D-scenens bakgrunn mellom mørk og lys. */
  toggleSceneTheme(): void {
    this.sceneTheme = this.sceneTheme === 'dark' ? 'light' : 'dark';
  }

  /**
   * Lagre prosjektet via storage-porten.
   * create() første gang (savedToCloud=false), update() ellers.
   * Backend-spesifikke detaljer (f.eks. JSON.stringify av shapes for SequelAPI)
   * er host-adapterens ansvar — porten ser rene AkseProject-objekter.
   */
  async save(): Promise<void> {
    if (this.readOnly) throw new Error('read-only');
    if (!this.storage) throw new Error('Sky-lagring er ikke tilgjengelig');
    const versionAtSaveStart = this.mutationVersion;
    const now = new Date().toISOString();
    const owner =
      !this.savedToCloud && this.currentUser !== 'anonymous'
        ? this.currentUser
        : this.project.user;
    const projectToSave: AkseProject = { ...this.project, user: owner, lastUsedDate: now };
    if (this.savedToCloud) {
      await this.storage.update(projectToSave.id, projectToSave);
    } else {
      try {
        await this.storage.create(projectToSave);
      } catch (createErr) {
        // Hvis prosjektet allerede finnes i skyen for denne brukeren (f.eks. etter
        // gjenoppretting av kladd før session var klar), fall tilbake til update.
        const existing = await this.storage.load(projectToSave.id).catch(() => null);
        if (existing && existing.user === owner) {
          await this.storage.update(projectToSave.id, projectToSave);
        } else {
          throw createErr;
        }
      }
      this.savedToCloud = true;
    }
    this.savedVersion = versionAtSaveStart;
    // Behold eventuelle endringer som ble gjort mens lagringen var underveis.
    this.project = { ...this.project, user: owner, lastUsedDate: now };
    if (this.mutationVersion === versionAtSaveStart) {
      this.onCloudSave?.(projectToSave.id);
    }
  }

  /**
   * Last et prosjekt via storage-porten og initier storen.
   */
  async load(id: string): Promise<void> {
    if (!this.storage) throw new Error('Sky-lagring er ikke tilgjengelig');
    const project = await this.storage.load(id);
    if (!project) throw new Error('Prosjekt ikke funnet');
    this.init(project, this.currentUser, project.user !== this.currentUser);
  }

  /**
   * Klon et prosjekt (ev. eid av annen bruker) inn som nytt fresh prosjekt
   * med gjeldende bruker som eier. Brukes til "kopier fra annet prosjekt" i Åpne-modalen.
   */
  async cloneFromCloud(id: string): Promise<void> {
    if (!this.storage) throw new Error('Sky-lagring er ikke tilgjengelig');
    const project = await this.storage.load(id);
    if (!project) throw new Error('Prosjekt ikke funnet');
    this.init(
      {
        ...project,
        id: generateUuidIsh(),
        user: this.currentUser,
        name: `${project.name} (kopi)`,
      },
      this.currentUser,
      false,
      false,
    );
  }

  /**
   * Eksporter prosjektet som JSON (lokal fil-nedlasting). Caller bruker file-saver.
   */
  /** Prosjektet som pen JSON-streng (delt av nedlasting og direkte fil-lagring). */
  exportLocalJSONText(): string {
    return JSON.stringify(this.project, null, 2);
  }

  exportLocalJSON(): Blob {
    return new Blob([this.exportLocalJSONText()], { type: 'application/json' });
  }

  /**
   * Importer et prosjekt fra lokal JSON-fil. Tildeler ny id og setter currentUser
   * som eier — derfor er ikke readOnly relevant her (importen er en fresh start
   * uavhengig av om forrige prosjekt var read-only).
   */
  importLocalJSON(text: string): void {
    const parsed = JSON.parse(text) as AkseProject;
    if (
      !parsed ||
      !Array.isArray(parsed.shapes) ||
      typeof parsed.name !== 'string' ||
      !Array.isArray(parsed.workplaneSize)
    ) {
      throw new Error('Ugyldig prosjekt-fil');
    }
    this.init(
      { ...parsed, id: generateUuidIsh(), user: this.currentUser } as AkseProject,
      this.currentUser,
      false,  // import gir alltid en eid kopi
      false,  // importert prosjekt finnes ikke i cloud ennå
    );
  }

  // Når true, dropper snapshot() for å gruppere drag-bevegelser til én undo-step.
  // Settes av beginTransaction()/endTransaction().
  private snapshotSuspended = false;

  private snapshot(): void {
    this.mutationVersion++;
    if (this.snapshotSuspended) return;
    const current = $state.snapshot(this.project.shapes) as Shape[];
    const last = this.undoStack[this.undoStack.length - 1];
    if (last && JSON.stringify(last) === JSON.stringify(current)) return;
    this.undoStack.push(current);
    if (this.undoStack.length > this.MAX_HISTORY) this.undoStack.shift();
    this.redoStack = [];
  }

  /** Start en batch-operasjon (f.eks. drag eller rotasjon).
   *  Tar én snapshot, og hopper over påfølgende snapshots til endTransaction() kalles. */
  beginTransaction(): void {
    if (this.readOnly) return;
    if (this.snapshotSuspended) return;  // allerede i en transaksjon
    this.snapshot();
    this.snapshotSuspended = true;
  }

  /** Avslutt batch-operasjonen. */
  endTransaction(): void {
    this.snapshotSuspended = false;
  }

  undo(): void {
    if (this.readOnly) return;
    const prev = this.undoStack.pop();
    if (!prev) return;
    this.redoStack.push($state.snapshot(this.project.shapes) as Shape[]);
    this.project = { ...this.project, shapes: prev };
    this.mutationVersion++;
  }

  redo(): void {
    if (this.readOnly) return;
    const next = this.redoStack.pop();
    if (!next) return;
    this.undoStack.push($state.snapshot(this.project.shapes) as Shape[]);
    this.project = { ...this.project, shapes: next };
    this.mutationVersion++;
  }


  /** True hvis prosjektet har endringer som ikke er lagret til cloud. */
  hasUnsavedChanges(): boolean {
    return !this.savedToCloud || this.mutationVersion !== this.savedVersion;
  }

  // Derived: hentes i komponenter med store.selectedShapes() eller via $derived
  selectedShapes(): Shape[] {
    if (!Array.isArray(this.project.shapes)) return [];
    return this.project.shapes.filter((s) => this.selectedIds.has(s.id));
  }

  /** Valgte figurer i rekkefølgen de ble valgt (første valgte først). */
  private selectedShapesInOrder(): Shape[] {
    if (!Array.isArray(this.project.shapes)) return [];
    const byId = new Map(this.project.shapes.map((s) => [s.id, s]));
    const out: Shape[] = [];
    for (const id of this.selectedIds) {
      const s = byId.get(id);
      if (s) out.push(s);
    }
    return out;
  }
}

export const STORE_CONTEXT_KEY = Symbol('akse-store');

function effectiveGroupPath(s: Shape): string[] {
  if (s.groupPath && s.groupPath.length > 0) return s.groupPath;
  return s.groupId ? [s.groupId] : [];
}

/**
 * Beregn nye posisjoner for justering langs en akse i forhold til det første
 * valgte objektet (ankeret står stille; øvrige objekter justeres mot det).
 * Grupperte figurer (samme groupId) flyttes samlet som én enhet.
 * Returnerer kun figurer som faktisk flytter seg (delt av apply og hover-preview).
 */
function computeAlignedPositions(
  shapes: Shape[],
  axis: 0 | 1 | 2,
  edge: 'min' | 'mid' | 'max',
): Map<string, [number, number, number]> {
  const moves = new Map<string, [number, number, number]>();
  if (shapes.length < 2) return moves;

  const units: Shape[][] = [];
  const groupUnit = new Map<string, Shape[]>();
  for (const s of shapes) {
    if (s.groupId) {
      let u = groupUnit.get(s.groupId);
      if (!u) {
        u = [];
        groupUnit.set(s.groupId, u);
        units.push(u);
      }
      u.push(s);
    } else {
      units.push([s]);
    }
  }
  if (units.length < 2) return moves;

  const spanOf = (unit: Shape[]) => {
    let min = Infinity, max = -Infinity;
    for (const s of unit) {
      const half = shapeHalfExtents(s)[axis];
      min = Math.min(min, s.position[axis] - half);
      max = Math.max(max, s.position[axis] + half);
    }
    return { min, max, mid: (min + max) / 2 };
  };

  // Første valgte objekt er ankeret — det står stille.
  const anchor = spanOf(units[0]);
  const target = edge === 'min' ? anchor.min : edge === 'max' ? anchor.max : anchor.mid;

  const r1 = (n: number) => Math.round(n * 10) / 10;
  for (let i = 1; i < units.length; i++) {
    const unit = units[i];
    const span = spanOf(unit);
    const current = edge === 'min' ? span.min : edge === 'max' ? span.max : span.mid;
    let delta = target - current;
    // Bunn-klamp (kun relevant for Z-justering): hele enheten stopper ved platen
    if (axis === 2 && span.min + delta < 0) {
      delta = 0 - span.min;
    }
    if (Math.abs(delta) < 1e-6) continue;
    for (const s of unit) {
      const newCoord = r1(s.position[axis] + delta);
      if (newCoord === s.position[axis]) continue;
      const newPos = [...s.position] as [number, number, number];
      newPos[axis] = newCoord;
      if (axis === 2) {
        const minCenterZ = shapeHalfExtents(s)[2];
        if (newPos[2] < minCenterZ) newPos[2] = minCenterZ;
      }
      moves.set(s.id, newPos);
    }
  }
  return moves;
}

/**
 * Kombinert X+Y-justering: slå sammen per-akse-resultatene til én flytting
 * per figur. Begge aksene regnes fra de opprinnelige posisjonene.
 */
function computeAlignedPositionsXY(
  shapes: Shape[],
  xEdge: 'min' | 'mid' | 'max',
  yEdge: 'min' | 'mid' | 'max',
): Map<string, [number, number, number]> {
  const mx = computeAlignedPositions(shapes, 0, xEdge);
  const my = computeAlignedPositions(shapes, 1, yEdge);
  const moves = new Map<string, [number, number, number]>();
  for (const s of shapes) {
    const px = mx.get(s.id);
    const py = my.get(s.id);
    if (!px && !py) continue;
    const newPos = [...s.position] as [number, number, number];
    if (px) newPos[0] = px[0];
    if (py) newPos[1] = py[1];
    moves.set(s.id, newPos);
  }
  return moves;
}

/**
 * Beregn nye posisjoner for jevn fordeling langs en akse (3+ figurer).
 * Lik luft kant-til-kant; senterfordeling som fallback ved overlapp.
 * Returnerer kun figurer som faktisk flytter seg (delt av apply og hover-preview).
 */
function computeDistributedPositions(
  shapes: Shape[],
  axis: 0 | 1 | 2,
): Map<string, [number, number, number]> {
  const moves = new Map<string, [number, number, number]>();
  if (shapes.length < 3) return moves;

  const sorted = [...shapes].sort((a, b) => a.position[axis] - b.position[axis]);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const spanMin = first.position[axis] - shapeHalfExtents(first)[axis];
  const spanMax = last.position[axis] + shapeHalfExtents(last)[axis];
  const sumSizes = sorted.reduce((acc, s) => acc + shapeHalfExtents(s)[axis] * 2, 0);
  const gap = (spanMax - spanMin - sumSizes) / (sorted.length - 1);

  const r1 = (n: number) => Math.round(n * 10) / 10;
  const newCoords = new Map<string, number>();
  if (gap >= 0) {
    // Lik luft mellom figurene. Første/siste blir stående per konstruksjon.
    let cursor = spanMin;
    for (const s of sorted) {
      const half = shapeHalfExtents(s)[axis];
      newCoords.set(s.id, r1(cursor + half));
      cursor += half * 2 + gap;
    }
  } else {
    // Overlappende figurer: fordel sentrene jevnt mellom første og siste
    const cFirst = first.position[axis];
    const cLast = last.position[axis];
    sorted.forEach((s, i) => {
      newCoords.set(s.id, r1(cFirst + ((cLast - cFirst) * i) / (sorted.length - 1)));
    });
  }

  for (const s of sorted) {
    const c = newCoords.get(s.id);
    if (c === undefined || c === s.position[axis]) continue;
    const newPos = [...s.position] as [number, number, number];
    newPos[axis] = c;
    const minCenterZ = shapeHalfExtents(s)[2];
    if (newPos[2] < minCenterZ) newPos[2] = minCenterZ;
    moves.set(s.id, newPos);
  }
  return moves;
}

/**
 * Bredde og dybde en tegning skal få, ut fra strekenes bbox i mm.
 * Bufferet er én strekbredde: offset-polygonet strekker seg en halv strekbredde
 * ut til hver side. Geometrien skaleres til `size`, så et buffer som ikke følger
 * tykkelsen forvrenger streken — det gamle faste tallet (4 mm) gjorde en 0,4 mm
 * strek 3,5× for tykk.
 */
/**
 * Målene en tegning skal få.
 *
 * Geometrien skaleres inn i disse målene, så de må stemme med det tegningen
 * faktisk fyller: en strek brer seg en halv strektykkelse til hver side, mens
 * en fylt flate slutter der banen går. Gir man en fylt figur strek-påslag
 * likevel, blir den strukket noen prosent — merkbart først når målene betyr
 * noe, som for en importert SVG i millimeter.
 */
function scribbleFootprint(
  paths: number[][],
  stroke: number,
  fill = false,
): { width: number; depth: number } {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const path of paths) {
    for (let i = 0; i < path.length; i += 2) {
      if (path[i] < minX) minX = path[i];
      if (path[i] > maxX) maxX = path[i];
      if (path[i + 1] < minY) minY = path[i + 1];
      if (path[i + 1] > maxY) maxY = path[i + 1];
    }
  }
  if (!Number.isFinite(minX)) return { width: 10, depth: 10 };
  const påslag = fill ? 0 : stroke;
  // To desimaler: nøyaktig nok til at 50 mm inn blir 50 mm ut, kort nok til at
  // tallet er til å lese i egenskapspanelet.
  const rund = (v: number) => Math.round(v * 100) / 100;
  return {
    width: Math.max(10, rund(maxX - minX + påslag)),
    depth: Math.max(10, rund(maxY - minY + påslag)),
  };
}

/**
 * Påfør en oppdatering på en shape: synkroniser sketch-høyde, behold bunn-Z
 * når bare rotasjonen endres (slik at figuren blir stående på platen i stedet
 * for å synke under eller sveve over), og klamp mot arbeidsplaten.
 *
 * Figurer som inngår i en gruppe med hull (mode='hole') klampes IKKE enkeltvis
 * mot Z ≥ 0: hvis hullet har kuttet bort bunnen av figuren, må både solid og
 * hull kunne senkes under Z = 0 for at den utskårne figuren skal hvile på platen.
 */
function applyShapePatch(s: Shape, patch: Partial<Shape>, allShapes?: Shape[]): Shape {
  let next = syncSketchHeight({ ...s, ...patch });
  if (patch.rotation !== undefined && patch.position === undefined) {
    const oldBottom = Math.max(0, s.position[2] - shapeHalfExtents(s)[2]);
    const newHalfZ = shapeHalfExtents(next)[2];
    next = {
      ...next,
      position: [next.position[0], next.position[1], oldBottom + newHalfZ],
    };
  }
  if (next.groupId && allShapes?.some((m) => m.groupId === next.groupId && m.mode === 'hole')) {
    return next;
  }
  return clampToGround(next);
}

/**
 * Sørger for at shapen ikke går under arbeidsflaten.
 * Internt er position[2] sentret; bunn = position[2] - halfZ (rotert).
 * Bunn må være ≥ 0, så minimum center_z = halfZ.
 */
function clampToGround(s: Shape): Shape {
  const minCenterZ = shapeHalfExtents(s)[2];
  if (s.position[2] < minCenterZ) {
    return { ...s, position: [s.position[0], s.position[1], minCenterZ] };
  }
  return s;
}

/**
 * For sketch-shapes: hold sketchData.extrudeHeight i sync med size[2].
 * Brukeren redigerer H i TransformPanel som size[2]; den faktiske 3D-ekstrusjonen
 * leser sketchData.extrudeHeight, så de må holdes sammen for at endringen skal
 * få effekt på geometrien (ikke bare bounding-boxen).
 */
function syncSketchHeight(s: Shape): Shape {
  if (s.kind !== 'sketch' || !s.sketchData) return s;
  if (s.sketchData.extrudeHeight === s.size[2]) return s;
  return {
    ...s,
    sketchData: { ...s.sketchData, extrudeHeight: s.size[2] },
  };
}
