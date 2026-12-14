// Copyright (C) 2026 Skaperiet (Joachim Haagen Skeie)
// SPDX-License-Identifier: AGPL-3.0-only
// @skaperiet/akse — UI-tekster med norsk + engelsk. Host kan overstyre enkelt-
// nøkler via <Akse texts={{ ... }} />. Interpolerte strenger bruker {token}-
// plassholdere fylt av interpolate().

export type AkseLocale = 'no' | 'en';

export interface AkseTexts {
  // ── Akse-root (Akse.svelte) ───────────────────────────────────────────────
  akseReadOnlyBanner: string;
  akseHideLibrary: string;
  akseShowLibrary: string;
  akseHidePanel: string;
  akseShowPanel: string;

  // ── TopBar ──────────────────────────────────────────────────────────────
  topbarLogoTitle: string;
  topbarLogoTaglineBefore: string;   // før «Skaperiet» (som står i <strong>)
  topbarLogoTaglineAfter: string;    // etter «Skaperiet»
  topbarProjectNamePlaceholder: string;
  topbarConfirmNewProject: string;
  topbarLoginRequiredForClone: string;
  topbarClonedProjectSuffix: string; // « (kopi)» / « (copy)»
  topbarNewProject: string;
  topbarStartGuide: string;
  topbarOpenProject: string;
  topbarSaveProject: string;
  topbarUndoTitle: string;
  topbarUndo: string;
  topbarRedoTitle: string;
  topbarRedo: string;
  topbarCopyTitle: string;
  topbarCopy: string;
  topbarPasteTitle: string;
  topbarPaste: string;
  topbarDuplicateTitle: string;
  topbarDuplicate: string;
  topbarExportStlTitle: string;
  topbarExportStl: string;
  topbarExportStlAll: string;
  topbarExportStlSelectedOne: string;
  topbarExportStlSelectedMany: string;
  topbarSliceAndPrint: string;
  sliceModalTitle: string;
  sliceProfileLabel: string;
  sliceQualityLabel: string;
  sliceQualityFine: string;
  sliceQualityNormal: string;
  sliceQualityFast: string;
  sliceInfillLabel: string;
  sliceInfillPatternLabel: string;
  slicePrimeModeLabel: string;
  slicePrimeLine: string;
  slicePrimeSkirt: string;
  sliceSlowFirstLayerLabel: string;
  sliceSlowFirstLayerHint: string;
  sliceSupportsLabel: string;
  sliceSupportsHint: string;
  sliceSupportStyleLabel: string;
  sliceSupportStyleNormal: string;
  sliceSupportStyleTree: string;
  sliceBrimLabel: string;
  sliceBrimHint: string;
  sliceStrongWallsLabel: string;
  sliceStrongWallsHint: string;
  sliceZHopLabel: string;
  sliceZHopHint: string;
  slicePresetsLabel: string;
  sliceFirstLayerView: string;
  sliceAllLayersView: string;
  sliceFirstLayerBanner: string;
  sliceCutFromLayer: string;
  sliceResetCut: string;
  sliceRunButton: string;
  sliceDirtyButton: string;
  sliceSlicing: string;
  sliceLayerLabel: string;
  sliceSingleLayerOnly: string;
  sliceShowTravel: string;
  sliceLegendOuterWall: string;
  sliceLegendInnerWall: string;
  sliceLegendInfill: string;
  sliceLegendTopBottom: string;
  sliceLegendSupport: string;
  sliceLegendTravel: string;
  sliceWebglUnavailable: string;
  sliceEstimatedTime: string;
  sliceFilament: string;
  sliceLayersCount: string;
  sliceDownloadGcode: string;
  sliceNoPreview: string;
  sliceDirectPrintHeading: string;
  sliceSelectPrinterLabel: string;
  sliceSelectPrinterPlaceholder: string;
  sliceNoPrintersReady: string;
  sliceColorNote: string;
  sliceSendToPrinter: string;
  sliceSending: string;
  slicePrinterReady: string;
  slicePrinterPrinting: string;
  slicePrinterOffline: string;
  slicePrintStarted: string;
  slicePrintFailed: string;
  sliceErrorGeneric: string;
  topbarThemeToLight: string;
  topbarThemeToDark: string;
  topbarThemeToggle: string;
  topbarThemeDark: string;
  topbarThemeLight: string;
  topbarCloneTitle: string;
  topbarClone: string;
  topbarLanguageToggle: string;      // aria-label på NO/EN-veksleren

  // ── ShapeLibrary ────────────────────────────────────────────────────────
  shapeDrawing: string;
  shapeSketch: string;
  shapeText: string;
  shapeBox: string;
  shapeCylinder: string;
  shapeSphere: string;
  shapeCone: string;
  shapePyramid: string;
  shapeWedge: string;
  shapeTorus: string;
  shapeHemisphere: string;
  shapeHalfTorus: string;
  shapeDrawingToolsHeading: string;
  shapePrimitivesHeading: string;
  shapeWithHotkey: string;           // '{label} (tast {hotkey})'
  shapeImportHeading: string;
  shapeImportStlTitle: string;
  shapeImportStlLabel: string;
  shapeStlNoTriangles: string;
  shapeStlTooMany: string;           // '...{count}...{limit}...'
  shapeStlWarningSlowdown: string;   // '...{count}...'
  shapeStlInvalid: string;

  // ── TransformPanel ──────────────────────────────────────────────────────
  transformEmptyState: string;
  transformPropertiesHeader: string;
  transformText: string;
  transformEditSketch: string;
  transformEditScribble: string;
  transformPositionLabel: string;
  transformDecreaseAxis: string;     // '{axis}'
  transformIncreaseAxis: string;     // '{axis}'
  transformRotationLabel: string;
  transformSnap: string;
  transformRotateAxis: string;       // '{axis}'
  transformRotationAxisDegrees: string; // '{axis}'
  transformSizeLabel: string;
  transformDecreaseSize: string;     // '{axis}'
  transformIncreaseSize: string;     // '{axis}'
  transformSketchLockedTooltip: string;
  transformSizeSketchHint: string;
  transformRadialLabel: string;        // overskrift: rund kopiering
  transformRadialCount: string;        // aria på antall-feltet
  transformRadialApply: string;        // knappetekst
  transformRadialTooltip: string;
  transformRadialAxis: string;
  transformRadialAxisTooltip: string;   // '...{axis}...'
  transformRadialHint: string;
  transformEngraveLabel: string;       // overskrift: navn på flaten
  transformEngravePlaceholder: string;
  transformEngraveSunken: string;      // knapp: gravert
  transformEngraveRaised: string;      // knapp: hevet
  transformEngraveHint: string;
  transformScaleLabel: string;
  transformScaleSketchLockedTooltip: string;
  transformScalePercentTooltip: string;
  transformScalePercent: string;
  transformScaleApply: string;
  transformScaleSlider: string;
  transformScaleSketchHint: string;
  transformScaleHint: string;
  transformModeLabel: string;
  transformModeHotkey: string;
  transformSolid: string;
  transformToggleSolidHole: string;
  transformHole: string;
  transformColorLabel: string;
  transformColorSwatch: string;      // '{color}'
  transformCustomColor: string;
  transformMultiSelectHeader: string; // '{count}'
  transformGroupPositionLabel: string;
  transformGroupSizeLabel: string;
  transformAlignLabel: string;
  transformAlignGroup: string;
  transformAlignTopLeft: string;
  transformAlignTopCenter: string;
  transformAlignTopRight: string;
  transformAlignMiddleLeft: string;
  transformAlignMiddleCenter: string;
  transformAlignMiddleRight: string;
  transformAlignBottomLeft: string;
  transformAlignBottomCenter: string;
  transformAlignBottomRight: string;
  transformAlignXMin: string;
  transformAlignXMid: string;
  transformAlignXMax: string;
  transformAlignYMin: string;
  transformAlignYMid: string;
  transformAlignYMax: string;
  transformAlignZMin: string;
  transformAlignZMid: string;
  transformAlignZMax: string;
  transformDistributeLabel: string;
  transformDistributeWidthTooltip: string;
  transformDistributeWidth: string;
  transformDistributeDepthTooltip: string;
  transformDistributeDepth: string;
  transformGroupScaleLabel: string;
  transformGroupScaleTooltip: string;
  transformGroupScalePercent: string;
  transformGroupScaleApply: string;
  transformGroupScaleSlider: string;
  transformGroupScaleHint: string;

  // ── Modaler: Åpne ─────────────────────────────────────────────────────────
  modalOpenLoadError: string;
  modalOpenOpenError: string;
  modalOpenDeleteConfirm: string;    // '{name}'
  modalOpenDeleteError: string;
  modalOpenReadFileError: string;
  modalOpenEnterIdError: string;
  modalOpenCloneError: string;
  modalOpenLocalSectionTitle: string;
  modalOpenLocalSectionDesc: string;
  modalOpenFileButton: string;
  modalOpenCopySectionTitle: string;
  modalOpenCopyWarning: string;
  modalOpenProjectId: string;
  modalOpenProjectIdPlaceholder: string;
  modalOpenCopying: string;
  modalOpenCopy: string;
  modalOpenFilterPlaceholder: string;
  modalOpenLoading: string;
  modalOpenNoMatch: string;
  modalOpenNoProjects: string;
  modalOpenUnnamed: string;
  modalOpenOpen: string;
  modalOpenDelete: string;

  // ── Modaler: Lagre ────────────────────────────────────────────────────────
  modalSaveWriteFileError: string;
  modalSaveReadOnlyError: string;
  modalSaveOnlineError: string;
  modalSaveLocalSectionTitle: string;
  modalSaveLocalSectionDesc: string;
  modalSaveFilename: string;
  modalSaveFilenamePlaceholder: string;
  modalSaveToFile: string;
  modalSaveDownload: string;
  modalSaveSharedMsg: string;
  modalSaveName: string;
  modalSaveNamePlaceholder: string;
  modalSaveDescription: string;
  modalSaveDescriptionPlaceholder: string;
  modalSaveSaving: string;
  modalSaveSaved: string;

  // ── Modaler: Nytt prosjekt (autolagre-valg) ──────────────────────────────
  newProjectModalTitle: string;
  newProjectModalIntro: string;
  newProjectModalNameLabel: string;
  newProjectModalWithAutosave: string;
  newProjectModalWithoutAutosave: string;
  newProjectModalSaveError: string;

  // ── ScribbleEditor ──────────────────────────────────────────────────────
  scribbleNoPathsError: string;
  scribbleTitle: string;
  scribbleHintIntro: string;
  scribbleHintFillMode: string;
  scribbleHintLineMode: string;
  scribbleDrawTooltip: string;
  scribbleDraw: string;
  scribbleEraseTooltip: string;
  scribbleErase: string;
  scribbleUndoTooltip: string;
  scribbleRedoTooltip: string;
  scribbleFillToggle: string;
  scribbleStrokeLabel: string;        // etikett over tykkelse-feltet
  scribbleStrokeTooltip: string;      // title på tykkelse-feltet
  scribbleStrokeFillDisabled: string; // tooltip når fyllmodus gjør tykkelsen irrelevant
  scribblePreview3D: string;
  scribblePreviewEmpty: string;
  scribbleClear: string;

  // ── Plantegning ───────────────────────────────────────────────────────────
  plantegningTitle: string;
  plantegningMinFigureRequired: string;
  plantegningCreateModel: string;
  plantegningToolsHeading: string;
  plantegningSelectTool: string;
  plantegningRectangle: string;
  plantegningRoundedRect: string;
  plantegningCircle: string;
  plantegningEllipse: string;
  plantegningTriangle: string;
  plantegningPolygon: string;
  plantegningToolWithShortcut: string; // '{label} ({shortcut})'
  plantegningGroupTooltip: string;
  plantegningGroupDisabledTooltip: string;
  plantegningGroup: string;
  plantegningUngroupTooltip: string;
  plantegningUngroupDisabledTooltip: string;
  plantegningUngroup: string;
  plantegningDuplicateTooltip: string;
  plantegningDuplicateDisabledTooltip: string;
  plantegningDuplicate: string;
  plantegningMultiSelectActive: string;
  plantegningMultiSelect: string;
  plantegningPropertiesPanel: string;
  plantegningSelectToEdit: string;
  plantegningX: string;
  plantegningY: string;
  plantegningWidth: string;
  plantegningHeight: string;
  plantegningDimWidth: string;   // kort akse-bokstav foran mm-verdi (dimensjonslinje)
  plantegningDimHeight: string;
  plantegningCornerRadius: string;
  plantegningRadius: string;
  plantegningPolygonTags: string;
  plantegningPolygonSides: string;
  plantegningInnerRadius: string;
  plantegningApexX: string;
  plantegningApexXInfo: string;
  plantegningRadiusX: string;
  plantegningRadiusY: string;
  plantegningUngroupToResize: string;
  plantegningGroupedHint: string;
  plantegningRotation: string;
  plantegningRotateWidget: string;      // aria-label på rotasjons-widgeten
  plantegningRotateStepCCW: string;     // '...{deg}...'
  plantegningRotateStepCW: string;      // '...{deg}...'
  plantegningPresetTriangles: string;
  plantegningTriangleEquilateral: string;
  plantegningTriangleRightLeft: string;
  plantegningTriangleRightRight: string;
  plantegningPolygonForm: string;
  plantegningPolygonRegular: string;
  plantegningPolygonStar: string;
  plantegningMode: string;
  plantegningModeSolid: string;
  plantegningModeHole: string;
  plantegningSelectedCount: string;  // '{count}'
  plantegningAlignLeft: string;
  plantegningAlignCenterH: string;
  plantegningAlignRight: string;
  plantegningAlignTop: string;
  plantegningAlignCenterV: string;
  plantegningAlignBottom: string;
  plantegning3DHeight: string;
  plantegning3DEmpty: string;
  plantegning3DError: string;

  // ── Guide-chrome (AkseGuideRunner) ────────────────────────────────────────
  guideChromeStepOf: string;         // 'Steg {current} av {total}'
  guideChromeCongrats: string;
  guideChromeCompletion: string;     // '{name}'
  guideChromeCloseGuide: string;
  guideChromeHideSteps: string;
  guideChromeShowSteps: string;
  guideChromeMinimize: string;
  guideChromeShowGuide: string;
  guideChromeStepPassed: string;
  guideChromeStepWaiting: string;
  guideChromeShowImageLarge: string;
  guideChromeBack: string;
  guideChromeNext: string;
  guideChromeMarkPassed: string;
  guideChromeSkip: string;

  // ── SceneCanvas ──────────────────────────────────────────────────────────
  sceneHomeTooltip: string;           // title på Hjem-knappen
  sceneHomeAria: string;              // aria-label på Hjem-knappen
  sceneHome: string;                  // label-tekst på Hjem-knappen
  sceneMoveTip: string;               // title på Flytt-knappen (inkl. hurtigtast)
  sceneMove: string;
  sceneResize: string;
  sceneResizeTip: string;
  sceneRotateAxis: string;            // title på akse-knapp: '{axis}'
  sceneRotateCCWTooltip: string;      // title CCW-knapp: '{axis}' og '{deg}'
  sceneRotateCCW: string;             // aria-label CCW-knapp
  sceneRotateFigure: string;          // aria-label på slider: '{axis}'
  sceneRotateCWTooltip: string;       // title CW-knapp: '{axis}' og '{deg}'
  sceneRotateCW: string;              // aria-label CW-knapp
  sceneRotateMode: string;
  sceneRotateModeTip: string;
  sceneRotateSpin: string;
  sceneRotateTiltFront: string;
  sceneRotateTiltSide: string;
  sceneRotateReset: string;
  sceneRotateResetTip: string;
  sceneRotateQuarterTip: string;      // '{deg}'
  sceneCompiling: string;             // tekst i kompilerings-overlay

  // ── WebGL mangler (SceneCanvas + 3D-forhåndsvisningene) ──────────────────
  webglUnavailableTitle: string;      // overskrift i forklaringen
  webglUnavailableBody: string;       // hva som er galt
  webglUnavailableHint: string;       // hva brukeren kan prøve
  webglUnavailableReason: string;     // teknisk årsak fra nettleseren: '{reason}'
  webglUnavailableShort: string;      // kortversjon i de små forhåndsvisningene

  // ── ViewControls (navigasjons-widgeten nede til venstre i scenen) ─────────
  sceneViewNavAria: string;           // aria-label på hele widgeten
  sceneViewOrbitAria: string;         // aria-label på rotasjonskula
  sceneViewOrbitTooltip: string;      // title på rotasjonskula
  sceneViewPanAria: string;           // aria-label på styrekorset
  sceneViewPanDragAria: string;       // aria-label på midtfeltet (fri panorering)
  sceneViewPanDragTooltip: string;    // title på midtfeltet
  sceneViewPanLeft: string;           // title/aria på venstre-pil
  sceneViewPanRight: string;          // title/aria på høyre-pil
  sceneViewPanUp: string;             // title/aria på opp-pil
  sceneViewPanDown: string;           // title/aria på ned-pil

  // ── Hurtigtast-panel (AkseShortcutsModal) ────────────────────────────────
  shortcutsTitle: string;             // tittel i modalen + tooltip på knappen
  shortcutsOpenHint: string;          // tooltip: nevner ?-tasten
  shortcutsSectionTools: string;
  shortcutsSectionShape: string;
  shortcutsSectionEdit: string;
  shortcutsSectionMouse: string;
  shortcutsSectionBlueprint: string;
  shortcutsGizmoMove: string;         // T
  shortcutsGizmoRotate: string;       // R
  shortcutsSelectAll: string;
  shortcutsGroup: string;
  shortcutsUngroup: string;
  shortcutsDelete: string;
  shortcutsNudge: string;             // piltaster i arbeidsplanet
  shortcutsNudgeZ: string;            // shift + opp/ned
  shortcutsCancelPlacement: string;   // Esc
  shortcutsSelectDrag: string;        // venstre museknapp
  shortcutsRubberBand: string;
  shortcutsAddToSelection: string;    // shift+klikk
  shortcutsOpenEditor: string;        // dobbeltklikk
  shortcutsOrbit: string;             // høyre-dra
  shortcutsPan: string;               // midt-dra
  shortcutsZoom: string;              // scroll
  shortcutsNudgeBlueprint: string;    // piltaster i plantegning
  shortcutsKeyArrows: string;         // «Piltaster» som tast-brikke
  shortcutsKeyShiftArrows: string;
  shortcutsKeyLeftDrag: string;
  shortcutsKeyRightDrag: string;
  shortcutsKeyMiddleDrag: string;
  shortcutsKeyScroll: string;
  shortcutsKeyDoubleClick: string;
  shortcutsKeyShiftClick: string;
  shortcutsKeyDragEmpty: string;

  // ── Autolagring / gjenoppretting (localDraft.ts) ──────────────────────────
  draftRestoreTitle: string;
  draftRestoreIntro: string;          // '...{age}...'
  draftRestoreProject: string;        // '...{name}...{shapes}...'
  draftRestoreSavedVersion: string;   // '...{age}...' — alderen på versjonen i skyen
  draftRestoreRestore: string;        // primærknapp
  draftRestoreDiscard: string;
  draftRestoreDiscardConfirm: string;
  draftRestoreKeepHint: string;       // forklarer hva «Lukk» gjør
  draftShapeCountOne: string;
  draftShapeCount: string;            // '...{count}...'
  draftAgeNow: string;
  draftAgeMinuteOne: string;
  draftAgeMinutes: string;            // '...{count}...'
  draftAgeHourOne: string;
  draftAgeHours: string;              // '...{count}...'
  draftAgeDayOne: string;
  draftAgeDays: string;               // '...{count}...'
  draftRestoredToast: string;

  // ── Standardvisninger (SceneCanvas) ───────────────────────────────────────
  sceneSnapFaces: string;             // etikett på flate-snap-pillen
  sceneSnapFacesTooltip: string;
  sceneMeasure: string;               // etikett på måleverktøy-knappen
  sceneMeasureTooltip: string;        // '...{key}...'
  sceneMeasureHint: string;           // forklaring mens verktøyet er på
  sceneMeasureClear: string;
  /** Målene ved siden av det som er valgt i scenen — hele ordet. */
  dimWidth: string;
  dimDepth: string;
  dimHeight: string;
  /** Samme mål i de smale kolonnene i Egenskaper — én bokstav. */
  dimWidthShort: string;
  dimDepthShort: string;
  dimHeightShort: string;
  shortcutsSectionMeasure: string;
  shortcutsMeasureToggle: string;
  shortcutsMeasureClear: string;
  shortcutsSnapOff: string;
  shortcutsKeyAlt: string;
  sceneViewsLabel: string;            // overskrift i visnings-menyen
  sceneViewsTooltip: string;          // title på knappen som åpner menyen
  sceneViewFit: string;
  sceneViewFitTooltip: string;        // '...{key}...'
  sceneViewTop: string;
  sceneViewFront: string;
  sceneViewRight: string;
  sceneViewLeft: string;
  sceneViewBack: string;
  sceneViewTooltip: string;           // '...{view}...{key}...'
  shortcutsSectionView: string;
  shortcutsSectionDrawing: string;
  shortcutsViewFit: string;
  shortcutsViewHome: string;
  shortcutsViewStandard: string;

  // ── SVG-import (svgImport.ts) ─────────────────────────────────────────────
  shapeImportSvgTitle: string;
  shapeImportSvgLabel: string;
  shapeSvgInvalid: string;
  shapeSvgNoPaths: string;
  shapeSvgTooComplex: string;         // '...{count}...{limit}...'
  shapeSvgFillQuestion: string;

  // ── Felles ──────────────────────────────────────────────────────────────
  commonClose: string;
  commonCancel: string;

  // ── Sky/disk/nedlasting (uendret fra før, nå med EN) ──────────────────────
  cloudSaveTitle: string;
  cloudSaveIntro: string;
  cloudSaveLoginRequired: string;
  cloudOpenTitle: string;
  cloudOpenIntro: string;
  cloudOpenLoginRequired: string;
  cloudUnavailable: string;
  cloudLoginToWrite: string;
  diskFileUnsupported: string;
  downloadUnsupported: string;
}

export const NB_TEXTS: AkseTexts = {
  akseReadOnlyBanner: 'Du ser et delt prosjekt. Trykk "Ta en kopi" for å redigere.',
  akseHideLibrary: 'Skjul figurbibliotek',
  akseShowLibrary: 'Vis figurbibliotek',
  akseHidePanel: 'Skjul egenskaper',
  akseShowPanel: 'Vis egenskaper',
  topbarLogoTitle: 'Akse — en Skaperiet tjeneste',
  topbarLogoTaglineBefore: 'En ',
  topbarLogoTaglineAfter: ' tjeneste',
  topbarProjectNamePlaceholder: 'Navn på prosjekt',
  topbarConfirmNewProject: 'Forkast nåværende prosjekt og start på nytt?',
  topbarLoginRequiredForClone: 'Du må være logget inn for å lage en kopi',
  topbarClonedProjectSuffix: ' (kopi)',
  topbarNewProject: 'Nytt prosjekt',
  topbarStartGuide: 'Start en guide',
  topbarOpenProject: 'Åpne prosjekt',
  topbarSaveProject: 'Lagre prosjekt',
  topbarUndoTitle: 'Angre (Ctrl+Z)',
  topbarUndo: 'Angre',
  topbarRedoTitle: 'Gjør om (Ctrl+Shift+Z)',
  topbarRedo: 'Gjør om',
  topbarCopyTitle: 'Kopier valgte figurer (Ctrl+C)',
  topbarCopy: 'Kopier',
  topbarPasteTitle: 'Lim inn (Ctrl+V)',
  topbarPaste: 'Lim inn',
  topbarDuplicateTitle: 'Klon og kopier (Ctrl+D) — flytt klonen og klikk igjen for å gjenta mønsteret',
  topbarDuplicate: 'Klon og kopier',
  topbarExportStlTitle: 'Eksporter STL (for 3D-printing)',
  topbarExportStl: 'Eksporter STL',
  topbarExportStlAll: 'Eksporter hele arbeidsflaten',
  topbarExportStlSelectedOne: 'Eksporter valgt figur',
  topbarExportStlSelectedMany: 'Eksporter valgte figurer',
  topbarSliceAndPrint: 'Slice / 3D-print …',
  sliceModalTitle: 'Slice og forhåndsvis 3D-print',
  sliceProfileLabel: 'Skriverprofil',
  sliceQualityLabel: 'Kvalitet (laghøyde)',
  sliceQualityAdaptive: 'Variabel (anbefalt)',
  sliceQualityAdaptiveHint: '0,28 mm på rette vegger for fart, 0,20 mm på buer og detaljer',
  sliceQualityManual: 'Velg selv',
  sliceQualityFine: 'Fin (0,12 mm)',
  sliceQualityNormal: 'Normal (0,20 mm)',
  sliceQualityFast: 'Rask (0,28 mm)',
  sliceInfillLabel: 'Fyllgrad',
  sliceInfillPatternLabel: 'Fyllmønster',
  slicePrimeModeLabel: 'Oppstart (klargjøring av dyse)',
  slicePrimeLine: 'Linje langs siden',
  slicePrimeSkirt: 'Runde rundt figuren',
  sliceSlowFirstLayerLabel: 'Nøyaktig 1. lag (tregere)',
  sliceSlowFirstLayerHint: 'Printer første lag roligere (25 mm/s) for bedre feste mot byggeplaten',
  sliceSupportsLabel: 'Støtte for overheng',
  sliceSupportsHint: 'Holder oppe deler som stikker ut',
  sliceSupportStyleLabel: 'Støttetype',
  sliceSupportStyleNormal: 'Normal',
  sliceSupportStyleTree: 'Trær',
  sliceBrimLabel: 'Brim (ekstra feste)',
  sliceBrimHint: 'Tynn kant rundt bunnen så den ikke løsner',
  sliceStrongWallsLabel: 'Ekstra sterke vegger',
  sliceStrongWallsHint: 'Tykkere yttervegger for mer holdbar figur',
  sliceZHopLabel: 'Løft dyse (Z-hop)',
  sliceZHopHint: 'Løfter dysen ved forflytning så den ikke skraper borti',
  sliceIroningLabel: 'Stryking av toppflate',
  sliceIroningHint: 'Glatter ut flate topper med varm dyse for ekstra pen finish (flott på skilt)',
  sliceVaseModeLabel: 'Vasemodus',
  sliceVaseModeHint: 'Kontinuerlig spiral med én tynn yttervegg, uten fyll og topp (for kopper og vaser)',
  slicePresetsLabel: 'Hurtigvalg',
  sliceFirstLayerView: '1. lag (bunn)',
  sliceAllLayersView: 'Alle lag (3D)',
  sliceFirstLayerBanner: '1. lag på byggeplaten (sett ovenfra) — ser bunnen liten ut? Skru på Brim eller velg et høyere lag og trykk «Start å print fra dette laget».',
  sliceCutFromLayer: 'Start å print fra dette laget',
  sliceResetCut: 'Tilbakestill kutt',
  sliceColorChangeAdd: 'Fargeskift på dette laget',
  sliceColorChangeBadge: 'Fargeskift lag {layer}',
  sliceColorChangeHint: 'Legger inn Klipper-PAUSE før valgt lag — bytt plast på skjermen og trykk Fortsett.',
  sliceRunButton: 'Slice på nytt',
  sliceDirtyButton: 'Oppdater forhåndsvisning (Slice på nytt)',
  sliceSlicing: 'Slicer modell …',
  sliceLayerLabel: 'Lag {current} av {total}',
  sliceLayerHeightShort: 'Laghøyde {height} mm',
  sliceLayerInfillShort: 'Fyll ~{percent} %',
  sliceLayerInfillSolid: 'Fyll 100 % (topp/bunn)',
  sliceLayerInfillNone: 'Fyll 0 %',
  sliceSingleLayerOnly: 'Kun dette laget',
  sliceShowTravel: 'Vis forflytning (uten print)',
  sliceLegendOuterWall: 'Vegger',
  sliceLegendInnerWall: 'Brim/runde',
  sliceLegendInfill: 'Fyll',
  sliceLegendTopBottom: 'Topp/bunn',
  sliceLegendSupport: 'Støtte',
  sliceLegendTravel: 'Forflytning',
  sliceWebglUnavailable: 'Kunne ikke starte 3D-forhåndsvisning (WebGL mangler). Du kan fortsatt slice og skrive ut.',
  sliceEstimatedTime: 'Estimert tid',
  sliceFilament: 'Filament',
  sliceLayersCount: 'Antall lag',
  sliceDownloadGcode: 'Last ned .gcode',
  sliceNoPreview: 'Ingen lag-forhåndsvisning tilgjengelig for denne sliceren.',
  sliceDirectPrintHeading: 'Skriv ut direkte på lokalt nettverk',
  sliceSelectPrinterLabel: 'Velg ledig skriver',
  sliceSelectPrinterPlaceholder: 'Velg en ledig skriver …',
  sliceNoPrintersReady: 'Ingen ledige skrivere akkurat nå.',
  slicePrintersLoading: 'Søker etter skrivere …',
  slicePrintersRefresh: 'Oppdater',
  slicePrintersUnreachable: 'Fikk ikke kontakt med skriverne på lokalt nettverk.',
  slicePrintersSummary: '{ready} ledig · {printing} skriver ut · {offline} frakoblet',
  sliceColorNote: 'Husk fargen: sjekk at riktig plast står i skriveren før du starter.',
  sliceSendToPrinter: 'Start utskrift',
  sliceSending: 'Sender til skriver …',
  slicePrinterReady: 'Ledig',
  slicePrinterPrinting: 'Skriver ut',
  slicePrinterOffline: 'Frakoblet',
  slicePrintStarted: 'Utskriften er sendt til {printer}!',
  slicePrintFailed: 'Kunne ikke starte utskriften.',
  sliceErrorGeneric: 'Slicing feilet. Prøv igjen eller last ned STL i stedet.',
  topbarThemeToLight: 'Bytt til lys bakgrunn',
  topbarThemeToDark: 'Bytt til mørk bakgrunn',
  topbarThemeToggle: 'Bytt bakgrunn i hovedområdet',
  topbarThemeDark: 'Mørk',
  topbarThemeLight: 'Lys',
  topbarCloneTitle: 'Ta en kopi du kan redigere',
  topbarClone: 'Ta en kopi',
  topbarLanguageToggle: 'Bytt språk',
  shapeDrawing: 'Tegning',
  shapeSketch: 'Plantegning',
  shapeText: 'Tekst',
  shapeBox: 'Kube',
  shapeCylinder: 'Sylinder',
  shapeSphere: 'Kule',
  shapeCone: 'Kjegle',
  shapePyramid: 'Pyramide',
  shapeWedge: 'Kile',
  shapeTorus: 'Smultring',
  shapeHemisphere: 'Halvkule',
  shapeHalfTorus: 'Flat smultring',
  shapeDrawingToolsHeading: 'Tegneverktøy',
  shapePrimitivesHeading: 'Grunnfigurer',
  shapeWithHotkey: '{label} (tast {hotkey})',
  shapeImportHeading: 'Importer',
  shapeImportStlTitle: 'Importer STL-fil',
  shapeImportStlLabel: 'STL-fil',
  shapeStlNoTriangles: 'Fant ingen trekanter i STL-filen.',
  shapeStlTooMany: 'Modellen har {count} trekanter — grensen her er {limit}. Forenkle modellen (f.eks. med «decimate» i et 3D-program eller i sliceren) og prøv igjen.',
  shapeStlWarningSlowdown: 'Modellen har {count} trekanter og kan gjøre Akse treg. Vil du importere likevel?',
  shapeStlInvalid: 'Kunne ikke lese STL-filen. Sjekk at den er en gyldig STL.',
  transformEmptyState: 'Velg en figur for å redigere',
  transformPropertiesHeader: 'Egenskaper',
  transformText: 'Tekst',
  transformEditSketch: 'Rediger plantegning',
  transformEditScribble: 'Rediger tegning',
  transformPositionLabel: 'Posisjon (mm) — venstre hjørne',
  transformDecreaseAxis: 'Reduser {axis}',
  transformIncreaseAxis: 'Øk {axis}',
  transformRotationLabel: 'Rotasjon (°)',
  transformSnap: 'Snap:',
  transformRotateAxis: 'Roter rundt {axis}-aksen',
  transformRotationAxisDegrees: 'Rotasjon rundt {axis}-aksen i grader',
  transformSizeLabel: 'Størrelse (mm)',
  transformDecreaseSize: 'Reduser størrelse {axis}',
  transformIncreaseSize: 'Øk størrelse {axis}',
  transformSketchLockedTooltip: 'Endre i Plantegning-editor',
  transformSizeSketchHint: 'Bredde og dybde redigeres i Plantegning-editoren.',
  transformRadialLabel: 'Rund kopiering',
  transformRadialCount: 'Antall i alt',
  transformRadialApply: 'Kopier rundt',
  transformRadialTooltip: 'Hvor mange det skal bli i alt, originalen medregnet.',
  transformRadialAxis: 'Akse å kopiere rundt',
  transformRadialAxisTooltip: 'Kopier rundt {axis}-aksen',
  transformRadialHint: 'Legger kopier jevnt fordelt rundt midten av platen. Z gir en krans som ligger flatt, X og Y en ring som står på høykant. Flytt figuren ut fra midten først — står den midt på, havner kopiene oppå hverandre.',
  transformEngraveLabel: 'Navn på flaten',
  transformEngravePlaceholder: 'Skriv et navn',
  transformEngraveSunken: 'Grav inn',
  transformEngraveRaised: 'Hev opp',
  transformEngraveHint: 'Legger teksten på toppen av figuren og grupperer dem. Gravert blir et spor, hevet står opp fra flaten.',
  transformScaleLabel: 'Skaler (%)',
  transformScaleSketchLockedTooltip: 'Skaler i Plantegning-editoren',
  transformScalePercentTooltip: 'Prosent av nåværende størrelse',
  transformScalePercent: 'Skaleringsprosent',
  transformScaleApply: 'Skaler',
  transformScaleSlider: 'Skaler figuren med slider',
  transformScaleSketchHint: 'Plantegninger skaleres i Plantegning-editoren.',
  transformScaleHint: '100 % = uendret, 200 % = dobbel størrelse, 50 % = halv.',
  transformModeLabel: 'Modus',
  transformModeHotkey: '(H)',
  transformSolid: 'Solid',
  transformToggleSolidHole: 'Veksle mellom solid og hull',
  transformHole: 'Hull',
  transformColorLabel: 'Farge',
  transformColorSwatch: 'Farge {color}',
  transformCustomColor: 'Egendefinert farge',
  transformMultiSelectHeader: '{count} figurer valgt',
  transformGroupPositionLabel: 'Gruppe-posisjon (mm)',
  transformGroupSizeLabel: 'Gruppe-størrelse (mm)',
  transformAlignLabel: 'Juster',
  transformAlignGroup: 'Juster figurene (sett ovenfra)',
  transformAlignTopLeft: 'Topp venstre',
  transformAlignTopCenter: 'Topp midt',
  transformAlignTopRight: 'Topp høyre',
  transformAlignMiddleLeft: 'Senter venstre',
  transformAlignMiddleCenter: 'Midtstilt',
  transformAlignMiddleRight: 'Senter høyre',
  transformAlignBottomLeft: 'Bunn venstre',
  transformAlignBottomCenter: 'Bunn midt',
  transformAlignBottomRight: 'Bunn høyre',
  transformAlignXMin: 'Venstre-juster (X)',
  transformAlignXMid: 'Sentrer horisontalt (X)',
  transformAlignXMax: 'Høyre-juster (X)',
  transformAlignYMin: 'Juster foran (Y)',
  transformAlignYMid: 'Sentrer i dybden (Y)',
  transformAlignYMax: 'Juster bak (Y)',
  transformAlignZMin: 'Bunn-juster (Z)',
  transformAlignZMid: 'Sentrer vertikalt (Z)',
  transformAlignZMax: 'Topp-juster (Z)',
  transformDistributeLabel: 'Fordel jevnt',
  transformDistributeWidthTooltip: 'Lik avstand mellom figurene i bredden',
  transformDistributeWidth: 'I bredden',
  transformDistributeDepthTooltip: 'Lik avstand mellom figurene i dybden',
  transformDistributeDepth: 'I dybden',
  transformGroupScaleLabel: 'Skaler (%)',
  transformGroupScaleTooltip: 'Prosent av nåværende størrelse',
  transformGroupScalePercent: 'Skaleringsprosent for gruppen',
  transformGroupScaleApply: 'Skaler',
  transformGroupScaleSlider: 'Skaler gruppen med slider',
  transformGroupScaleHint: 'Skalerer alle valgte figurer rundt gruppens midtpunkt.',
  modalOpenLoadError: 'Klarte ikke laste prosjekter',
  modalOpenOpenError: 'Klarte ikke åpne prosjekt',
  modalOpenDeleteConfirm: 'Slette "{name}" permanent?',
  modalOpenDeleteError: 'Klarte ikke slette',
  modalOpenReadFileError: 'Klarte ikke å lese filen — sjekk at det er et gyldig Akse-prosjekt.',
  modalOpenEnterIdError: 'Skriv inn prosjekt-ID',
  modalOpenCloneError: 'Fant ikke prosjektet, eller klarte ikke åpne det.',
  modalOpenLocalSectionTitle: 'Åpne fra datamaskinen',
  modalOpenLocalSectionDesc: 'Hvis du tidligere har lagret et Akse-prosjekt som JSON-fil, eller fått en fra noen andre, kan du åpne det her.',
  modalOpenFileButton: 'Åpne prosjektfil (.json)',
  modalOpenCopySectionTitle: 'Kopier fra et annet prosjekt',
  modalOpenCopyWarning: 'Ved å kopiere et annet prosjekt opprettes en kopi for deg — originalen røres ikke.',
  modalOpenProjectId: 'Prosjekt-ID:',
  modalOpenProjectIdPlaceholder: 'Lim inn ID her',
  modalOpenCopying: 'Kopierer…',
  modalOpenCopy: 'Kopier prosjekt',
  modalOpenFilterPlaceholder: 'Filtrer prosjekter…',
  modalOpenLoading: 'Laster…',
  modalOpenNoMatch: 'Ingen prosjekter matcher filteret.',
  modalOpenNoProjects: 'Du har ingen lagrede prosjekter ennå.',
  modalOpenUnnamed: '(uten navn)',
  modalOpenOpen: 'Åpne',
  modalOpenDelete: 'Slett',
  modalSaveWriteFileError: 'Klarte ikke lagre til fil.',
  modalSaveReadOnlyError: 'Prosjektet er skrivebeskyttet — bruk "Ta en kopi" først.',
  modalSaveOnlineError: 'Klarte ikke lagre — sjekk at du er innlogget og prøv igjen.',
  modalSaveLocalSectionTitle: 'Lagre til fil',
  modalSaveLocalSectionDesc: 'Lagre prosjektet som JSON-fil på din egen PC. Du kan dele filen med andre, eller åpne den i Akse later.',
  modalSaveFilename: 'Filnavn:',
  modalSaveFilenamePlaceholder: 'Filnavn (uten .json)',
  modalSaveToFile: 'Lagre til fil…',
  modalSaveDownload: 'Last ned (.json)',
  modalSaveSharedMsg: 'Dette prosjektet er delt fra en annen bruker. Trykk "Ta en kopi" i toppmenyen for å lagre din egen versjon.',
  modalSaveName: 'Navn:',
  modalSaveNamePlaceholder: 'Navngi prosjektet ditt',
  modalSaveDescription: 'Beskrivelse (maks 150 tegn):',
  modalSaveDescriptionPlaceholder: 'Beskriv prosjektet ditt',
  modalSaveSaving: 'Lagrer…',
  modalSaveSaved: 'Lagret!',
  newProjectModalTitle: 'Vil du autolagre dette prosjektet i skyen?',
  newProjectModalIntro: 'Gi prosjektet et navn, så lagres det på Skaperiet-kontoen din med en gang — og deretter automatisk mens du jobber.',
  newProjectModalNameLabel: 'Navn:',
  newProjectModalWithAutosave: 'Start med autolagring',
  newProjectModalWithoutAutosave: 'Fortsett uten autolagring',
  newProjectModalSaveError: 'Klarte ikke lagre prosjektet — prøv igjen, eller fortsett uten autolagring.',
  scribbleNoPathsError: 'Tegn minst én strek først',
  scribbleTitle: 'Tegn en figur',
  scribbleHintIntro: 'Tegn én eller flere streker.',
  scribbleHintFillMode: 'Streken behandles som en lukket figur som fylles og ekstruderes.',
  scribbleHintLineMode: 'Hver strek blir til en tykk linje ekstrudert til 20mm høy.',
  scribbleDrawTooltip: 'Tegn streker',
  scribbleDraw: 'Tegn',
  scribbleEraseTooltip: 'Visk bort der du gnir',
  scribbleErase: 'Viskelær',
  scribbleUndoTooltip: 'Angre (Ctrl/Cmd+Z)',
  scribbleRedoTooltip: 'Gjør om (Ctrl/Cmd+Shift+Z)',
  scribbleFillToggle: 'Fyll figur (lukk og fyll streken)',
  scribbleStrokeLabel: 'Strektykkelse (mm)',
  scribbleStrokeTooltip: 'Hvor tykk streken blir i 3D. Justeres i trinn på 0,2 mm.',
  scribbleStrokeFillDisabled: 'Strektykkelse brukes ikke når «Fyll figur» er på — da lukkes streken til en flate.',
  scribblePreview3D: '3D-forhåndsvisning',
  scribblePreviewEmpty: 'Tegn en strek for å se 3D-modellen',
  scribbleClear: 'Tøm',
  plantegningTitle: 'Plantegning',
  plantegningMinFigureRequired: 'Tegn minst én figur før du lager 3D-modell',
  plantegningCreateModel: 'Lag 3D-modell',
  plantegningToolsHeading: 'Verktøy',
  plantegningSelectTool: 'Velg',
  plantegningRectangle: 'Rektangel',
  plantegningRoundedRect: 'Avrundet rekt.',
  plantegningCircle: 'Sirkel',
  plantegningEllipse: 'Ellipse',
  plantegningTriangle: 'Trekant',
  plantegningPolygon: 'Polygon',
  plantegningToolWithShortcut: '{label} ({shortcut})',
  plantegningGroupTooltip: 'Grupper valgte figurer (viser avstandsguider)',
  plantegningGroupDisabledTooltip: 'Velg minst to figurer som ikke alle deler samme gruppe',
  plantegningGroup: 'Grupper',
  plantegningUngroupTooltip: 'Fjern gruppe fra valgte figurer',
  plantegningUngroupDisabledTooltip: 'Ingen valgte figurer er gruppert',
  plantegningUngroup: 'Avgrupper',
  plantegningDuplicateTooltip: 'Dupliser valgte figurer (Ctrl+D)',
  plantegningDuplicateDisabledTooltip: 'Velg en figur først',
  plantegningDuplicate: 'Dupliser',
  plantegningMultiSelectActive: '✓ Velger flere',
  plantegningMultiSelect: 'Velg flere',
  plantegningPropertiesPanel: 'Egenskaper',
  plantegningSelectToEdit: 'Velg en figur for å redigere',
  plantegningX: 'X (mm)',
  plantegningY: 'Y (mm)',
  plantegningWidth: 'B (mm)',
  plantegningHeight: 'H (mm)',
  plantegningDimWidth: 'B',
  plantegningDimHeight: 'H',
  plantegningCornerRadius: 'Hjørne-r (mm)',
  plantegningRadius: 'Radius (mm)',
  plantegningPolygonTags: 'Tagger',
  plantegningPolygonSides: 'Sider',
  plantegningInnerRadius: 'Innerradius (mm)',
  plantegningApexX: 'Topp-X (mm)',
  plantegningApexXInfo: 'Toppens X-offset fra base-sentrum',
  plantegningRadiusX: 'Radius X (mm)',
  plantegningRadiusY: 'Radius Y (mm)',
  plantegningUngroupToResize: 'Avgrupper først for å endre størrelse',
  plantegningGroupedHint: 'I gruppe — avgrupper for å endre størrelse',
  plantegningRotation: 'Rotasjon (°)',
  plantegningRotateWidget: 'Roter de valgte figurene',
  plantegningRotateStepCCW: 'Roter {deg}° mot klokka',
  plantegningRotateStepCW: 'Roter {deg}° med klokka',
  plantegningPresetTriangles: 'Standardtrekanter',
  plantegningTriangleEquilateral: 'Likesidet (60-60-60)',
  plantegningTriangleRightLeft: 'Rettvinklet venstre',
  plantegningTriangleRightRight: 'Rettvinklet høyre',
  plantegningPolygonForm: 'Form',
  plantegningPolygonRegular: 'Regulær n-kant',
  plantegningPolygonStar: 'Stjerne med valgt antall tagger',
  plantegningMode: 'Modus',
  plantegningModeSolid: 'Solid',
  plantegningModeHole: 'Hull',
  plantegningSelectedCount: '{count} figurer valgt',
  plantegningAlignLeft: 'Venstre-juster',
  plantegningAlignCenterH: 'Sentrer horisontalt',
  plantegningAlignRight: 'Høyre-juster',
  plantegningAlignTop: 'Topp-juster',
  plantegningAlignCenterV: 'Sentrer vertikalt',
  plantegningAlignBottom: 'Bunn-juster',
  plantegning3DHeight: '3D-høyde (mm)',
  plantegning3DEmpty: 'Tegn en figur for å se 3D-modellen',
  plantegning3DError: 'Kunne ikke oppdatere 3D',
  guideChromeStepOf: 'Steg {current} av {total}',
  guideChromeCongrats: 'Gratulerer!',
  guideChromeCompletion: 'Du har fullført «{name}».',
  guideChromeCloseGuide: 'Lukk guiden',
  guideChromeHideSteps: 'Skjul steg',
  guideChromeShowSteps: 'Vis steg',
  guideChromeMinimize: 'Minimer guiden',
  guideChromeShowGuide: 'Vis guiden',
  guideChromeStepPassed: '✓ Du har gjort det!',
  guideChromeStepWaiting: '⏳ Venter på handling…',
  guideChromeShowImageLarge: 'Vis bilde i stort format',
  guideChromeBack: 'Tilbake',
  guideChromeNext: 'Neste →',
  guideChromeMarkPassed: 'Forstått, gå videre',
  guideChromeSkip: 'Hopp over',
  sceneHomeTooltip: 'Hjem — roter kameraet tilbake til startvinkelen',
  sceneHomeAria: 'Hjem — tilbake til startvinkelen',
  sceneHome: 'Hjem',
  sceneMoveTip: 'Flytt (T)',
  sceneMove: 'Flytt',
  sceneResize: 'Størrelse',
  sceneResizeTip: 'Bare størrelse — håndtakene uten flyttepilene (Y)',
  sceneRotateAxis: 'Roter rundt {axis}-aksen',
  sceneRotateCCWTooltip: 'Roter mot klokka rundt {axis} ({deg}°)',
  sceneRotateCCW: 'Roter mot klokka',
  sceneRotateFigure: 'Roter valgt figur rundt {axis}-aksen',
  sceneRotateCWTooltip: 'Roter med klokka rundt {axis} ({deg}°)',
  sceneRotateCW: 'Roter med klokka',
  sceneRotateMode: 'Roter',
  sceneRotateModeTip: 'Roter figuren — dra i buepilene rundt figuren (R)',
  sceneRotateSpin: 'Snu',
  sceneRotateTiltFront: 'Vipp ↕',
  sceneRotateTiltSide: 'Vipp ↔',
  sceneRotateReset: 'Nullstill',
  sceneRotateResetTip: 'Still rotasjonen tilbake til 0°',
  sceneRotateQuarterTip: 'Roter {deg}°',
  sceneCompiling: 'Kombinerer figurer…',

  webglUnavailableTitle: '3D-visningen kan ikke starte',
  webglUnavailableBody: 'Nettleseren fikk ikke laget en WebGL-kontekst, og uten den kan ikke Akse tegne 3D. Dette skjer oftest når maskinvareakselerasjon er slått av, eller når grafikkdriveren er for gammel til at nettleseren stoler på den.',
  webglUnavailableHint: 'Prøv dette: slå på «Bruk maskinvareakselerasjon når det er tilgjengelig» under Innstillinger → System i Chrome, start nettleseren på nytt, og åpne chrome://gpu for å se hva nettleseren sier om WebGL.',
  webglUnavailableReason: 'Teknisk årsak: {reason}',
  webglUnavailableShort: '3D-forhåndsvisning er ikke tilgjengelig i denne nettleseren',

  sceneViewNavAria: 'Naviger i 3D-visningen',
  sceneViewOrbitAria: 'Roter hele scenen — dra i kula, eller bruk piltastene',
  sceneViewOrbitTooltip: 'Dra for å rotere hele scenen (piltaster: 15° per trykk)',
  sceneViewPanAria: 'Flytt kameraet',
  sceneViewPanDragAria: 'Flytt kameraet fritt — dra i den retningen du vil',
  sceneViewPanDragTooltip: 'Dra for å flytte kameraet',
  sceneViewPanLeft: 'Flytt kameraet til venstre',
  sceneViewPanRight: 'Flytt kameraet til høyre',
  sceneViewPanUp: 'Flytt kameraet opp',
  sceneViewPanDown: 'Flytt kameraet ned',
  shortcutsTitle: 'Hurtigtaster',
  shortcutsOpenHint: 'Hurtigtaster (trykk ?)',
  shortcutsSectionTools: 'Verktøy',
  shortcutsSectionShape: 'Valgt figur',
  shortcutsSectionEdit: 'Redigering',
  shortcutsSectionMouse: 'Mus',
  shortcutsSectionBlueprint: 'Inne i Plantegning',
  shortcutsGizmoMove: 'Flytte-pilene',
  shortcutsGizmoRotate: 'Roter rundt valgt akse',
  shortcutsSelectAll: 'Velg alle',
  shortcutsGroup: 'Grupper',
  shortcutsUngroup: 'Avgrupper',
  shortcutsDelete: 'Slett valgte',
  shortcutsNudge: 'Flytt ett snap-steg bortover',
  shortcutsNudgeZ: 'Flytt opp eller ned',
  shortcutsCancelPlacement: 'Avbryt plassering, eller opphev valget',
  shortcutsSelectDrag: 'Velg figur, eller dra den',
  shortcutsRubberBand: 'Marker flere i et område',
  shortcutsAddToSelection: 'Legg til i utvalget',
  shortcutsOpenEditor: 'Åpne plantegningen eller tegningen',
  shortcutsOrbit: 'Roter scenen',
  shortcutsPan: 'Flytt scenen sideveis',
  shortcutsZoom: 'Zoom inn og ut',
  shortcutsNudgeBlueprint: 'Flytt figuren (Shift = 10 mm)',
  shortcutsKeyArrows: 'Piltaster',
  shortcutsKeyShiftArrows: 'Shift + ↑↓',
  shortcutsKeyLeftDrag: 'Venstre',
  shortcutsKeyRightDrag: 'Høyre-dra',
  shortcutsKeyMiddleDrag: 'Midt-dra',
  shortcutsKeyScroll: 'Scroll',
  shortcutsKeyDoubleClick: 'Dobbeltklikk',
  shortcutsKeyShiftClick: 'Shift + klikk',
  shortcutsKeyDragEmpty: 'Dra i tomt felt',

  draftRestoreTitle: 'Vil du fortsette der du slapp?',
  draftRestoreIntro: 'Vi fant arbeid fra {age} som ikke var lagret. Vil du hente det tilbake?',
  draftRestoreProject: '{name} — {shapes}',
  draftRestoreSavedVersion: 'Den lagrede versjonen er fra {age}.',
  draftRestoreRestore: 'Hent tilbake',
  draftRestoreDiscard: 'Forkast',
  draftRestoreDiscardConfirm: 'Er du sikker på at du vil slette det ulagrede arbeidet?',
  draftRestoreKeepHint: 'Lukker du, blir arbeidet liggende — du får spørsmålet igjen neste gang.',
  draftShapeCountOne: '1 figur',
  draftShapeCount: '{count} figurer',
  draftAgeNow: 'nå nettopp',
  draftAgeMinuteOne: 'ett minutt siden',
  draftAgeMinutes: '{count} minutter siden',
  draftAgeHourOne: 'en time siden',
  draftAgeHours: '{count} timer siden',
  draftAgeDayOne: 'i går',
  draftAgeDays: '{count} dager siden',
  draftRestoredToast: 'Arbeidet er hentet tilbake',

  sceneSnapFaces: 'Flater',
  sceneSnapFacesTooltip: 'Fest figuren mot flatene på de andre figurene når du drar. Hold Alt for å slå det av et øyeblikk.',
  sceneMeasure: 'Mål',
  sceneMeasureTooltip: 'Mål avstand — klikk to punkter ({key})',
  sceneMeasureHint: 'Klikk to punkter for å måle. Punktene fester seg til hjørner og kanter.',
  sceneMeasureClear: 'Tøm målene',
  dimWidth: 'Bredde',
  dimDepth: 'Dybde',
  dimHeight: 'Høyde',
  dimWidthShort: 'B',
  dimDepthShort: 'D',
  dimHeightShort: 'H',
  shortcutsSectionMeasure: 'Måling og snapping',
  shortcutsMeasureToggle: 'Måleverktøy av og på',
  shortcutsMeasureClear: 'Avbryt målingen — og lukk verktøyet',
  shortcutsSnapOff: 'Hold inne for å dra uten at figuren fester seg',
  shortcutsKeyAlt: 'Alt',
  sceneViewsLabel: 'Visninger',
  sceneViewsTooltip: 'Velg standardvisning',
  sceneViewFit: 'Tilpass',
  sceneViewFitTooltip: 'Tilpass — zoom slik at hele modellen er synlig ({key})',
  sceneViewTop: 'Ovenfra',
  sceneViewFront: 'Forfra',
  sceneViewRight: 'Fra høyre',
  sceneViewLeft: 'Fra venstre',
  sceneViewBack: 'Bakfra',
  sceneViewTooltip: '{view} — hurtigtast {key}',
  shortcutsSectionView: 'Visning',
  shortcutsSectionDrawing: 'Inne i Tegning',
  shortcutsViewFit: 'Tilpass — zoom til hele modellen',
  shortcutsViewHome: 'Hjem — tilbake til startvinkelen',
  shortcutsViewStandard: 'Ovenfra / forfra / fra høyre / fra venstre',

  shapeImportSvgTitle: 'Importer SVG-fil (tegning fra Vektor eller et annet program)',
  shapeImportSvgLabel: 'SVG-fil',
  shapeSvgInvalid: 'Kunne ikke lese SVG-filen. Sjekk at den er en gyldig SVG.',
  shapeSvgNoPaths: 'Fant ingen streker i SVG-filen. Tekst må gjøres om til baner før eksport.',
  shapeSvgTooComplex: 'Tegningen har {count} punkter — grensen her er {limit}. Forenkle den og prøv igjen.',
  shapeSvgFillQuestion: 'Skal figuren fylles? Trykk OK for en fylt flate, eller Avbryt for bare streken.',

  commonClose: 'Lukk',
  commonCancel: 'Avbryt',
  cloudSaveTitle: 'Lagre online',
  cloudSaveIntro: 'Lagre prosjektet på din Skaperiet-konto. Etter lagring kan du dele lenken og finne det igjen.',
  cloudSaveLoginRequired: 'Du må være logget inn for å lagre prosjekter på Skaperiet-kontoen din. Det er gratis å opprette en konto.',
  cloudOpenTitle: 'Hent fra skyen',
  cloudOpenIntro: 'Her finner du prosjekter du har lagret på din Skaperiet-konto.',
  cloudOpenLoginRequired: 'Du må være logget inn for å laste inn lagrede prosjekter. Det er gratis å opprette en konto hos Skaperiet.',
  cloudUnavailable: 'Sky-lagring er ikke tilgjengelig i denne versjonen av Akse.',
  cloudLoginToWrite: 'Logg inn for å lagre i skyen.',
  diskFileUnsupported: 'Nettleseren din støtter ikke direkte fil-lagring. Bruk "Last ned" i stedet.',
  downloadUnsupported: 'Fil-nedlasting er ikke tilgjengelig i denne nettleseren.',
};

export const EN_TEXTS: AkseTexts = {
  akseReadOnlyBanner: 'You are viewing a shared project. Click "Make a copy" to edit.',
  akseHideLibrary: 'Hide shape library',
  akseShowLibrary: 'Show shape library',
  akseHidePanel: 'Hide properties',
  akseShowPanel: 'Show properties',
  topbarLogoTitle: 'Akse — a Skaperiet service',
  topbarLogoTaglineBefore: 'A ',
  topbarLogoTaglineAfter: ' service',
  topbarProjectNamePlaceholder: 'Project name',
  topbarConfirmNewProject: 'Discard the current project and start over?',
  topbarLoginRequiredForClone: 'You must be logged in to make a copy',
  topbarClonedProjectSuffix: ' (copy)',
  topbarNewProject: 'New project',
  topbarStartGuide: 'Start a guide',
  topbarOpenProject: 'Open project',
  topbarSaveProject: 'Save project',
  topbarUndoTitle: 'Undo (Ctrl+Z)',
  topbarUndo: 'Undo',
  topbarRedoTitle: 'Redo (Ctrl+Shift+Z)',
  topbarRedo: 'Redo',
  topbarCopyTitle: 'Copy selected shapes (Ctrl+C)',
  topbarCopy: 'Copy',
  topbarPasteTitle: 'Paste (Ctrl+V)',
  topbarPaste: 'Paste',
  topbarDuplicateTitle: 'Clone and copy (Ctrl+D) — move the clone and click again to repeat the pattern',
  topbarDuplicate: 'Clone and copy',
  topbarExportStlTitle: 'Export STL (for 3D printing)',
  topbarExportStl: 'Export STL',
  topbarExportStlAll: 'Export entire workplane',
  topbarExportStlSelectedOne: 'Export selected shape',
  topbarExportStlSelectedMany: 'Export selected shapes',
  topbarSliceAndPrint: 'Slice / 3D print …',
  sliceModalTitle: 'Slice & preview 3D print',
  sliceProfileLabel: 'Printer profile',
  sliceQualityLabel: 'Quality (layer height)',
  sliceQualityAdaptive: 'Variable (recommended)',
  sliceQualityAdaptiveHint: '0.28 mm on straight walls for speed, 0.20 mm on curves and details',
  sliceQualityManual: 'Choose manually',
  sliceQualityFine: 'Fine (0.12 mm)',
  sliceQualityNormal: 'Normal (0.20 mm)',
  sliceQualityFast: 'Fast (0.28 mm)',
  sliceInfillLabel: 'Infill',
  sliceInfillPatternLabel: 'Infill pattern',
  slicePrimeModeLabel: 'Start priming',
  slicePrimeLine: 'Side line',
  slicePrimeSkirt: 'Loop around model',
  sliceSlowFirstLayerLabel: 'Accurate 1st layer (slower)',
  sliceSlowFirstLayerHint: 'Prints the first layer slower (25 mm/s) for better bed adhesion',
  sliceSupportsLabel: 'Overhang supports',
  sliceSupportsHint: 'Supports overhanging parts',
  sliceSupportStyleLabel: 'Support type',
  sliceSupportStyleNormal: 'Normal',
  sliceSupportStyleTree: 'Tree',
  sliceBrimLabel: 'Brim (extra adhesion)',
  sliceBrimHint: 'Thin rim around the base so it stays put',
  sliceStrongWallsLabel: 'Extra strong walls',
  sliceStrongWallsHint: 'Thicker outer walls for a stronger model',
  sliceZHopLabel: 'Lift nozzle (Z-hop)',
  sliceZHopHint: 'Lifts nozzle during travel to avoid scraping',
  sliceIroningLabel: 'Iron top surfaces',
  sliceIroningHint: 'Smooths flat top surfaces with the hot nozzle for an extra clean finish',
  sliceVaseModeLabel: 'Vase mode',
  sliceVaseModeHint: 'Continuous spiral with a single thin outer wall, no infill or top (for cups & vases)',
  slicePresetsLabel: 'Quick presets',
  sliceFirstLayerView: '1st layer (base)',
  sliceAllLayersView: 'All layers (3D)',
  sliceFirstLayerBanner: '1st layer on the build plate (top-down) — base too small? Enable Brim or pick a higher layer and click "Start printing from this layer".',
  sliceCutFromLayer: 'Start printing from this layer',
  sliceResetCut: 'Reset cut',
  sliceColorChangeAdd: 'Color change here',
  sliceColorChangeBadge: 'Color change layer {layer}',
  sliceColorChangeHint: 'Inserts a Klipper PAUSE before the selected layer — swap filament on the screen and press Resume.',
  sliceRunButton: 'Re-slice',
  sliceDirtyButton: 'Update preview (Re-slice)',
  sliceSlicing: 'Slicing model …',
  sliceLayerLabel: 'Layer {current} of {total}',
  sliceLayerHeightShort: 'Layer height {height} mm',
  sliceLayerInfillShort: 'Infill ~{percent}%',
  sliceLayerInfillSolid: 'Infill 100% (top/bottom)',
  sliceLayerInfillNone: 'Infill 0%',
  sliceSingleLayerOnly: 'This layer only',
  sliceShowTravel: 'Show travel moves',
  sliceLegendOuterWall: 'Walls',
  sliceLegendInnerWall: 'Brim/skirt',
  sliceLegendInfill: 'Infill',
  sliceLegendTopBottom: 'Top/bottom',
  sliceLegendSupport: 'Support',
  sliceLegendTravel: 'Travel',
  sliceWebglUnavailable: 'Could not start 3D preview (WebGL unavailable). You can still slice and print.',
  sliceEstimatedTime: 'Estimated time',
  sliceFilament: 'Filament',
  sliceLayersCount: 'Layers',
  sliceDownloadGcode: 'Download .gcode',
  sliceNoPreview: 'No layer preview available from this slicer.',
  sliceDirectPrintHeading: 'Print directly on local network',
  sliceSelectPrinterLabel: 'Select available printer',
  sliceSelectPrinterPlaceholder: 'Select an available printer …',
  sliceNoPrintersReady: 'No printers available right now.',
  slicePrintersLoading: 'Searching for printers …',
  slicePrintersRefresh: 'Refresh',
  slicePrintersUnreachable: 'Could not reach printers on the local network.',
  slicePrintersSummary: '{ready} ready · {printing} printing · {offline} offline',
  sliceColorNote: 'Check filament color: make sure the right plastic is loaded before starting.',
  sliceSendToPrinter: 'Start print',
  sliceSending: 'Sending to printer …',
  slicePrinterReady: 'Ready',
  slicePrinterPrinting: 'Printing',
  slicePrinterOffline: 'Offline',
  slicePrintStarted: 'Print started on {printer}!',
  slicePrintFailed: 'Could not start print.',
  sliceErrorGeneric: 'Slicing failed. Try again or download the STL instead.',
  topbarThemeToLight: 'Switch to light background',
  topbarThemeToDark: 'Switch to dark background',
  topbarThemeToggle: 'Toggle background in the main area',
  topbarThemeDark: 'Dark',
  topbarThemeLight: 'Light',
  topbarCloneTitle: 'Make a copy you can edit',
  topbarClone: 'Make a copy',
  topbarLanguageToggle: 'Change language',
  shapeDrawing: 'Drawing',
  shapeSketch: 'Blueprint',
  shapeText: 'Text',
  shapeBox: 'Box',
  shapeCylinder: 'Cylinder',
  shapeSphere: 'Sphere',
  shapeCone: 'Cone',
  shapePyramid: 'Pyramid',
  shapeWedge: 'Wedge',
  shapeTorus: 'Torus',
  shapeHemisphere: 'Half sphere',
  shapeHalfTorus: 'Flat torus',
  shapeDrawingToolsHeading: 'Drawing tools',
  shapePrimitivesHeading: 'Basic shapes',
  shapeWithHotkey: '{label} (key {hotkey})',
  shapeImportHeading: 'Import',
  shapeImportStlTitle: 'Import STL file',
  shapeImportStlLabel: 'STL file',
  shapeStlNoTriangles: 'No triangles found in the STL file.',
  shapeStlTooMany: 'The model has {count} triangles — the limit here is {limit}. Simplify the model (e.g. with "decimate" in a 3D program or in the slicer) and try again.',
  shapeStlWarningSlowdown: 'The model has {count} triangles and may make Akse slow. Import anyway?',
  shapeStlInvalid: 'Could not read the STL file. Check that it is a valid STL.',
  transformEmptyState: 'Select a shape to edit',
  transformPropertiesHeader: 'Properties',
  transformText: 'Text',
  transformEditSketch: 'Edit blueprint',
  transformEditScribble: 'Edit drawing',
  transformPositionLabel: 'Position (mm) — left corner',
  transformDecreaseAxis: 'Decrease {axis}',
  transformIncreaseAxis: 'Increase {axis}',
  transformRotationLabel: 'Rotation (°)',
  transformSnap: 'Snap:',
  transformRotateAxis: 'Rotate around the {axis} axis',
  transformRotationAxisDegrees: 'Rotation around the {axis} axis in degrees',
  transformSizeLabel: 'Size (mm)',
  transformDecreaseSize: 'Decrease size {axis}',
  transformIncreaseSize: 'Increase size {axis}',
  transformSketchLockedTooltip: 'Change in the Blueprint editor',
  transformSizeSketchHint: 'Width and depth are edited in the Blueprint editor.',
  transformRadialLabel: 'Copy in a circle',
  transformRadialCount: 'Total number',
  transformRadialApply: 'Copy around',
  transformRadialTooltip: 'How many there should be in total, the original included.',
  transformRadialAxis: 'Axis to copy around',
  transformRadialAxisTooltip: 'Copy around the {axis} axis',
  transformRadialHint: 'Places copies evenly around the middle of the plate. Z gives a wreath lying flat, X and Y a ring standing up. Move the shape away from the middle first — in the middle the copies land on top of each other.',
  transformEngraveLabel: 'Name on the surface',
  transformEngravePlaceholder: 'Type a name',
  transformEngraveSunken: 'Engrave',
  transformEngraveRaised: 'Raise',
  transformEngraveHint: 'Puts the text on top of the shape and groups them. Engraved becomes a groove, raised stands up from the surface.',
  transformScaleLabel: 'Scale (%)',
  transformScaleSketchLockedTooltip: 'Scale in the Blueprint editor',
  transformScalePercentTooltip: 'Percent of current size',
  transformScalePercent: 'Scale percentage',
  transformScaleApply: 'Scale',
  transformScaleSlider: 'Scale the shape with a slider',
  transformScaleSketchHint: 'Blueprints are scaled in the Blueprint editor.',
  transformScaleHint: '100 % = unchanged, 200 % = double size, 50 % = half.',
  transformModeLabel: 'Mode',
  transformModeHotkey: '(H)',
  transformSolid: 'Solid',
  transformToggleSolidHole: 'Toggle between solid and hole',
  transformHole: 'Hole',
  transformColorLabel: 'Color',
  transformColorSwatch: 'Color {color}',
  transformCustomColor: 'Custom color',
  transformMultiSelectHeader: '{count} shapes selected',
  transformGroupPositionLabel: 'Group position (mm)',
  transformGroupSizeLabel: 'Group size (mm)',
  transformAlignLabel: 'Align',
  transformAlignGroup: 'Align the shapes (top view)',
  transformAlignTopLeft: 'Top left',
  transformAlignTopCenter: 'Top center',
  transformAlignTopRight: 'Top right',
  transformAlignMiddleLeft: 'Center left',
  transformAlignMiddleCenter: 'Centered',
  transformAlignMiddleRight: 'Center right',
  transformAlignBottomLeft: 'Bottom left',
  transformAlignBottomCenter: 'Bottom center',
  transformAlignBottomRight: 'Bottom right',
  transformAlignXMin: 'Align left (X)',
  transformAlignXMid: 'Center horizontally (X)',
  transformAlignXMax: 'Align right (X)',
  transformAlignYMin: 'Align front (Y)',
  transformAlignYMid: 'Center in depth (Y)',
  transformAlignYMax: 'Align back (Y)',
  transformAlignZMin: 'Align bottom (Z)',
  transformAlignZMid: 'Center vertically (Z)',
  transformAlignZMax: 'Align top (Z)',
  transformDistributeLabel: 'Distribute evenly',
  transformDistributeWidthTooltip: 'Equal spacing between shapes across the width',
  transformDistributeWidth: 'Across width',
  transformDistributeDepthTooltip: 'Equal spacing between shapes across the depth',
  transformDistributeDepth: 'Across depth',
  transformGroupScaleLabel: 'Scale (%)',
  transformGroupScaleTooltip: 'Percent of current size',
  transformGroupScalePercent: 'Scale percentage for the group',
  transformGroupScaleApply: 'Scale',
  transformGroupScaleSlider: 'Scale the group with a slider',
  transformGroupScaleHint: 'Scales all selected shapes around the group’s center.',
  modalOpenLoadError: 'Could not load projects',
  modalOpenOpenError: 'Could not open project',
  modalOpenDeleteConfirm: 'Delete "{name}" permanently?',
  modalOpenDeleteError: 'Could not delete',
  modalOpenReadFileError: 'Could not read the file — check that it is a valid Akse project.',
  modalOpenEnterIdError: 'Enter a project ID',
  modalOpenCloneError: 'Project not found, or could not open it.',
  modalOpenLocalSectionTitle: 'Open from your computer',
  modalOpenLocalSectionDesc: 'If you previously saved an Akse project as a JSON file, or received one from someone else, you can open it here.',
  modalOpenFileButton: 'Open project file (.json)',
  modalOpenCopySectionTitle: 'Copy from another project',
  modalOpenCopyWarning: 'Copying another project creates a copy for you — the original is not touched.',
  modalOpenProjectId: 'Project ID:',
  modalOpenProjectIdPlaceholder: 'Paste ID here',
  modalOpenCopying: 'Copying…',
  modalOpenCopy: 'Copy project',
  modalOpenFilterPlaceholder: 'Filter projects…',
  modalOpenLoading: 'Loading…',
  modalOpenNoMatch: 'No projects match the filter.',
  modalOpenNoProjects: 'You have no saved projects yet.',
  modalOpenUnnamed: '(untitled)',
  modalOpenOpen: 'Open',
  modalOpenDelete: 'Delete',
  modalSaveWriteFileError: 'Could not save to file.',
  modalSaveReadOnlyError: 'The project is read-only — use "Make a copy" first.',
  modalSaveOnlineError: 'Could not save — check that you are logged in and try again.',
  modalSaveLocalSectionTitle: 'Save to file',
  modalSaveLocalSectionDesc: 'Save the project as a JSON file on your own computer. You can share the file with others, or open it in Akse later.',
  modalSaveFilename: 'Filename:',
  modalSaveFilenamePlaceholder: 'Filename (without .json)',
  modalSaveToFile: 'Save to file…',
  modalSaveDownload: 'Download (.json)',
  modalSaveSharedMsg: 'This project is shared from another user. Click "Make a copy" in the top bar to save your own version.',
  modalSaveName: 'Name:',
  modalSaveNamePlaceholder: 'Name your project',
  modalSaveDescription: 'Description (max 150 chars):',
  modalSaveDescriptionPlaceholder: 'Describe your project',
  modalSaveSaving: 'Saving…',
  modalSaveSaved: 'Saved!',
  newProjectModalTitle: 'Do you want to autosave this project to the cloud?',
  newProjectModalIntro: 'Give the project a name and it will be saved to your Skaperiet account right away — and then automatically while you work.',
  newProjectModalNameLabel: 'Name:',
  newProjectModalWithAutosave: 'Start with autosave',
  newProjectModalWithoutAutosave: 'Continue without autosave',
  newProjectModalSaveError: 'Could not save the project — try again, or continue without autosave.',
  scribbleNoPathsError: 'Draw at least one stroke first',
  scribbleTitle: 'Draw a shape',
  scribbleHintIntro: 'Draw one or more strokes.',
  scribbleHintFillMode: 'The stroke is treated as a closed shape that is filled and extruded.',
  scribbleHintLineMode: 'Each stroke becomes a thick line extruded to 20mm high.',
  scribbleDrawTooltip: 'Draw strokes',
  scribbleDraw: 'Draw',
  scribbleEraseTooltip: 'Erase where you rub',
  scribbleErase: 'Eraser',
  scribbleUndoTooltip: 'Undo (Ctrl/Cmd+Z)',
  scribbleRedoTooltip: 'Redo (Ctrl/Cmd+Shift+Z)',
  scribbleFillToggle: 'Fill shape (close and fill the stroke)',
  scribbleStrokeLabel: 'Stroke width (mm)',
  scribbleStrokeTooltip: 'How thick the stroke becomes in 3D. Adjusted in steps of 0.2 mm.',
  scribbleStrokeFillDisabled: 'Stroke width is not used when “Fill shape” is on — the stroke is closed into a surface instead.',
  scribblePreview3D: '3D preview',
  scribblePreviewEmpty: 'Draw a stroke to see the 3D model',
  scribbleClear: 'Clear',
  plantegningTitle: 'Blueprint',
  plantegningMinFigureRequired: 'Draw at least one figure before creating a 3D model',
  plantegningCreateModel: 'Make 3D model',
  plantegningToolsHeading: 'Tools',
  plantegningSelectTool: 'Select',
  plantegningRectangle: 'Rectangle',
  plantegningRoundedRect: 'Rounded rect.',
  plantegningCircle: 'Circle',
  plantegningEllipse: 'Ellipse',
  plantegningTriangle: 'Triangle',
  plantegningPolygon: 'Polygon',
  plantegningToolWithShortcut: '{label} ({shortcut})',
  plantegningGroupTooltip: 'Group selected figures (shows distance guides)',
  plantegningGroupDisabledTooltip: 'Select at least two figures that don’t all share the same group',
  plantegningGroup: 'Group',
  plantegningUngroupTooltip: 'Remove group from selected figures',
  plantegningUngroupDisabledTooltip: 'No selected figures are grouped',
  plantegningUngroup: 'Ungroup',
  plantegningDuplicateTooltip: 'Duplicate selected figures (Ctrl+D)',
  plantegningDuplicateDisabledTooltip: 'Select a figure first',
  plantegningDuplicate: 'Duplicate',
  plantegningMultiSelectActive: '✓ Selecting multiple',
  plantegningMultiSelect: 'Select multiple',
  plantegningPropertiesPanel: 'Properties',
  plantegningSelectToEdit: 'Select a figure to edit',
  plantegningX: 'X (mm)',
  plantegningY: 'Y (mm)',
  plantegningWidth: 'W (mm)',
  plantegningHeight: 'H (mm)',
  plantegningDimWidth: 'W',
  plantegningDimHeight: 'H',
  plantegningCornerRadius: 'Corner r (mm)',
  plantegningRadius: 'Radius (mm)',
  plantegningPolygonTags: 'Points',
  plantegningPolygonSides: 'Sides',
  plantegningInnerRadius: 'Inner radius (mm)',
  plantegningApexX: 'Apex X (mm)',
  plantegningApexXInfo: 'Apex X offset from the base center',
  plantegningRadiusX: 'Radius X (mm)',
  plantegningRadiusY: 'Radius Y (mm)',
  plantegningUngroupToResize: 'Ungroup first to change the size',
  plantegningGroupedHint: 'In a group — ungroup to change the size',
  plantegningRotation: 'Rotation (°)',
  plantegningRotateWidget: 'Rotate the selected shapes',
  plantegningRotateStepCCW: 'Rotate {deg}° counter-clockwise',
  plantegningRotateStepCW: 'Rotate {deg}° clockwise',
  plantegningPresetTriangles: 'Standard triangles',
  plantegningTriangleEquilateral: 'Equilateral (60-60-60)',
  plantegningTriangleRightLeft: 'Right-angled left',
  plantegningTriangleRightRight: 'Right-angled right',
  plantegningPolygonForm: 'Form',
  plantegningPolygonRegular: 'Regular polygon',
  plantegningPolygonStar: 'Star with the chosen number of points',
  plantegningMode: 'Mode',
  plantegningModeSolid: 'Solid',
  plantegningModeHole: 'Hole',
  plantegningSelectedCount: '{count} figures selected',
  plantegningAlignLeft: 'Align left',
  plantegningAlignCenterH: 'Center horizontally',
  plantegningAlignRight: 'Align right',
  plantegningAlignTop: 'Align top',
  plantegningAlignCenterV: 'Center vertically',
  plantegningAlignBottom: 'Align bottom',
  plantegning3DHeight: '3D height (mm)',
  plantegning3DEmpty: 'Draw a figure to see the 3D model',
  plantegning3DError: 'Could not update the 3D model',
  guideChromeStepOf: 'Step {current} of {total}',
  guideChromeCongrats: 'Congratulations!',
  guideChromeCompletion: 'You completed "{name}".',
  guideChromeCloseGuide: 'Close the guide',
  guideChromeHideSteps: 'Hide steps',
  guideChromeShowSteps: 'Show steps',
  guideChromeMinimize: 'Minimize the guide',
  guideChromeShowGuide: 'Show the guide',
  guideChromeStepPassed: '✓ You did it!',
  guideChromeStepWaiting: '⏳ Waiting for action…',
  guideChromeShowImageLarge: 'Show image at full size',
  guideChromeBack: 'Back',
  guideChromeNext: 'Next →',
  guideChromeMarkPassed: 'Got it, continue',
  guideChromeSkip: 'Skip',
  sceneHomeTooltip: 'Home — rotate the camera back to the starting angle',
  sceneHomeAria: 'Home — back to the starting angle',
  sceneHome: 'Home',
  sceneMoveTip: 'Move (T)',
  sceneMove: 'Move',
  sceneResize: 'Size',
  sceneResizeTip: 'Size only — the handles without the move arrows (Y)',
  sceneRotateAxis: 'Rotate around the {axis} axis',
  sceneRotateCCWTooltip: 'Rotate counter-clockwise around {axis} ({deg}°)',
  sceneRotateCCW: 'Rotate counter-clockwise',
  sceneRotateFigure: 'Rotate the selected shape around the {axis} axis',
  sceneRotateCWTooltip: 'Rotate clockwise around {axis} ({deg}°)',
  sceneRotateCW: 'Rotate clockwise',
  sceneRotateMode: 'Rotate',
  sceneRotateModeTip: 'Rotate the shape — drag the curved arrows around it (R)',
  sceneRotateSpin: 'Turn',
  sceneRotateTiltFront: 'Tilt ↕',
  sceneRotateTiltSide: 'Tilt ↔',
  sceneRotateReset: 'Reset',
  sceneRotateResetTip: 'Reset rotation back to 0°',
  sceneRotateQuarterTip: 'Rotate {deg}°',
  sceneCompiling: 'Combining shapes…',

  webglUnavailableTitle: 'The 3D view cannot start',
  webglUnavailableBody: 'The browser could not create a WebGL context, and without one Akse cannot draw in 3D. This usually means hardware acceleration is turned off, or the graphics driver is too old for the browser to trust it.',
  webglUnavailableHint: 'Try this: turn on “Use hardware acceleration when available” under Settings → System in Chrome, restart the browser, and open chrome://gpu to see what the browser says about WebGL.',
  webglUnavailableReason: 'Technical reason: {reason}',
  webglUnavailableShort: 'The 3D preview is not available in this browser',

  sceneViewNavAria: 'Navigate the 3D view',
  sceneViewOrbitAria: 'Rotate the whole scene — drag the ball, or use the arrow keys',
  sceneViewOrbitTooltip: 'Drag to rotate the whole scene (arrow keys: 15° per press)',
  sceneViewPanAria: 'Move the camera',
  sceneViewPanDragAria: 'Move the camera freely — drag in any direction',
  sceneViewPanDragTooltip: 'Drag to move the camera',
  sceneViewPanLeft: 'Move the camera left',
  sceneViewPanRight: 'Move the camera right',
  sceneViewPanUp: 'Move the camera up',
  sceneViewPanDown: 'Move the camera down',
  shortcutsTitle: 'Keyboard shortcuts',
  shortcutsOpenHint: 'Keyboard shortcuts (press ?)',
  shortcutsSectionTools: 'Tools',
  shortcutsSectionShape: 'Selected shape',
  shortcutsSectionEdit: 'Editing',
  shortcutsSectionMouse: 'Mouse',
  shortcutsSectionBlueprint: 'Inside Blueprint',
  shortcutsGizmoMove: 'Move arrows',
  shortcutsGizmoRotate: 'Rotate around the chosen axis',
  shortcutsSelectAll: 'Select all',
  shortcutsGroup: 'Group',
  shortcutsUngroup: 'Ungroup',
  shortcutsDelete: 'Delete selected',
  shortcutsNudge: 'Move one snap step sideways',
  shortcutsNudgeZ: 'Move up or down',
  shortcutsCancelPlacement: 'Cancel placing, or clear the selection',
  shortcutsSelectDrag: 'Select a shape, or drag it',
  shortcutsRubberBand: 'Select several within an area',
  shortcutsAddToSelection: 'Add to the selection',
  shortcutsOpenEditor: 'Open the blueprint or the drawing',
  shortcutsOrbit: 'Rotate the scene',
  shortcutsPan: 'Move the scene sideways',
  shortcutsZoom: 'Zoom in and out',
  shortcutsNudgeBlueprint: 'Move the figure (Shift = 10 mm)',
  shortcutsKeyArrows: 'Arrow keys',
  shortcutsKeyShiftArrows: 'Shift + ↑↓',
  shortcutsKeyLeftDrag: 'Left',
  shortcutsKeyRightDrag: 'Right-drag',
  shortcutsKeyMiddleDrag: 'Middle-drag',
  shortcutsKeyScroll: 'Scroll',
  shortcutsKeyDoubleClick: 'Double-click',
  shortcutsKeyShiftClick: 'Shift + click',
  shortcutsKeyDragEmpty: 'Drag empty space',

  draftRestoreTitle: 'Continue where you left off?',
  draftRestoreIntro: 'We found work from {age} that was never saved. Do you want it back?',
  draftRestoreProject: '{name} — {shapes}',
  draftRestoreSavedVersion: 'The saved version is from {age}.',
  draftRestoreRestore: 'Bring it back',
  draftRestoreDiscard: 'Discard',
  draftRestoreDiscardConfirm: 'Are you sure you want to delete the unsaved work?',
  draftRestoreKeepHint: 'If you close this, the work stays — you will be asked again next time.',
  draftShapeCountOne: '1 shape',
  draftShapeCount: '{count} shapes',
  draftAgeNow: 'just now',
  draftAgeMinuteOne: 'a minute ago',
  draftAgeMinutes: '{count} minutes ago',
  draftAgeHourOne: 'an hour ago',
  draftAgeHours: '{count} hours ago',
  draftAgeDayOne: 'yesterday',
  draftAgeDays: '{count} days ago',
  draftRestoredToast: 'Your work is back',

  sceneSnapFaces: 'Faces',
  sceneSnapFacesTooltip: 'Snap the shape against the faces of the other shapes as you drag. Hold Alt to turn it off for a moment.',
  sceneMeasure: 'Measure',
  sceneMeasureTooltip: 'Measure distance — click two points ({key})',
  sceneMeasureHint: 'Click two points to measure. The points snap to corners and edges.',
  sceneMeasureClear: 'Clear measurements',
  dimWidth: 'Width',
  dimDepth: 'Depth',
  dimHeight: 'Height',
  dimWidthShort: 'W',
  dimDepthShort: 'D',
  dimHeightShort: 'H',
  shortcutsSectionMeasure: 'Measuring and snapping',
  shortcutsMeasureToggle: 'Turn the measuring tool on and off',
  shortcutsMeasureClear: 'Cancel the measurement — and close the tool',
  shortcutsSnapOff: 'Hold to drag without snapping',
  shortcutsKeyAlt: 'Alt',
  sceneViewsLabel: 'Views',
  sceneViewsTooltip: 'Pick a standard view',
  sceneViewFit: 'Fit',
  sceneViewFitTooltip: 'Fit — zoom so the whole model fits ({key})',
  sceneViewTop: 'Top',
  sceneViewFront: 'Front',
  sceneViewRight: 'Right',
  sceneViewLeft: 'Left',
  sceneViewBack: 'Back',
  sceneViewTooltip: '{view} — shortcut {key}',
  shortcutsSectionView: 'View',
  shortcutsSectionDrawing: 'Inside Drawing',
  shortcutsViewFit: 'Fit — zoom to the whole model',
  shortcutsViewHome: 'Home — back to the starting angle',
  shortcutsViewStandard: 'Top / front / right / left',

  shapeImportSvgTitle: 'Import SVG file (a drawing from Vektor or another program)',
  shapeImportSvgLabel: 'SVG file',
  shapeSvgInvalid: 'Could not read the SVG file. Check that it is a valid SVG.',
  shapeSvgNoPaths: 'No strokes found in the SVG file. Text must be converted to paths before export.',
  shapeSvgTooComplex: 'The drawing has {count} points — the limit here is {limit}. Simplify it and try again.',
  shapeSvgFillQuestion: 'Should the shape be filled? Press OK for a filled surface, or Cancel for just the outline.',

  commonClose: 'Close',
  commonCancel: 'Cancel',
  cloudSaveTitle: 'Save online',
  cloudSaveIntro: 'Save the project to your Skaperiet account. After saving you can share the link and find it again.',
  cloudSaveLoginRequired: 'You must be logged in to save projects to your Skaperiet account. Creating an account is free.',
  cloudOpenTitle: 'Open from the cloud',
  cloudOpenIntro: 'Here you’ll find projects you’ve saved to your Skaperiet account.',
  cloudOpenLoginRequired: 'You must be logged in to load saved projects. Creating a Skaperiet account is free.',
  cloudUnavailable: 'Cloud storage is not available in this version of Akse.',
  cloudLoginToWrite: 'Log in to save to the cloud.',
  diskFileUnsupported: 'Your browser does not support direct file saving. Use "Download" instead.',
  downloadUnsupported: 'File download is not available in this browser.',
};

const DICTS: Record<AkseLocale, AkseTexts> = { no: NB_TEXTS, en: EN_TEXTS };

/** Velg språk-ordbok og flett host-overstyringer over. */
export function resolveTexts(locale: AkseLocale, overrides?: Partial<AkseTexts>): AkseTexts {
  return { ...DICTS[locale], ...overrides };
}

/** Erstatt {token} i en mal med verdier. Ukjente tokens står urørt. */
export function interpolate(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, key) => (key in vars ? String(vars[key]) : m));
}
