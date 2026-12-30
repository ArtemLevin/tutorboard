import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  actorId,
  createBoardSceneSelector,
  createNewBoardDocument,
  documentId,
  screenToWorld,
  type ActorId,
  type BoardCommand,
  type BoardDocument,
  type BoardMediaContentSource,
  type MediaAssetObject,
  type BoardObjectId,
  type GeometryOsClient,
  type Size2,
  type Vec2,
  type ViewportState,
} from "../core/public";
import { resolveEmbeddedImagePlacementSizeForScene } from "./image-import";
import type { BoardMediaUploadSession } from "./media-asset-import";
import {
  geometryPlacementToolId,
  navigationToolId,
  selectionToolId,
  type ActiveToolId,
} from "./board/active-tool";
import { useBoardClipboardController } from "./board/controllers/useBoardClipboardController";
import {
  releaseBoardPlotSamplingCache,
  releaseClearedBoardImageResources,
  shouldResetBoardRenderResources,
} from "./board/controllers/clear-resource-lifecycle";
import {
  createHtmlWidgetSnapshotRegistry,
  type WidgetCaptureResult,
} from "./board/html-widget-snapshot";
import { createHtmlWidgetViewportStore } from "./board/html-widget-viewport";
import { HtmlWidgetWorkspace } from "./board/views/HtmlWidgetWorkspace";
import { useBoardDocumentController } from "./board/controllers/useBoardDocumentController";
import {
  useBoardDrawingController,
  type DrawingInkPreviewChange,
} from "./board/controllers/useBoardDrawingController";
import { useBoardEraserController } from "./board/controllers/useBoardEraserController";
import { useBoardGeometryController } from "./board/controllers/useBoardGeometryController";
import { useBoardHandwritingController } from "./board/controllers/useBoardHandwritingController";
import { useBoardInteractionRouter } from "./board/controllers/useBoardInteractionRouter";
import { useBoardKeyboardShortcuts } from "./board/controllers/useBoardKeyboardShortcuts";
import { useBoardMediaController } from "./board/controllers/useBoardMediaController";
import { useBoardMomentaryTool } from "./board/controllers/useBoardMomentaryTool";
import { useBoardSelectionController } from "./board/controllers/useBoardSelectionController";
import { useBoardSolid3DController } from "./board/controllers/useBoardSolid3DController";
import { useCoordinatePlotController } from "./board/controllers/useCoordinatePlotController";
import { useLaserPointerController } from "./board/controllers/useLaserPointerController";
import {
  normalizeSpotlightDim,
  normalizeSpotlightRadius,
  spotlightDefaults,
} from "./board/spotlight-settings";
import type { AppPersistenceStatus, MathInkRecognizer } from "./board/types";
import { BoardCanvas } from "./board/views/BoardCanvas";
import { BoardDiagnostics } from "./board/views/BoardDiagnostics";
import { BoardNotifications } from "./board/views/BoardNotifications";
import { BoardLessonModeControls } from "./board/views/BoardLessonModeControls";
import { BoardOverlays } from "./board/views/BoardOverlays";
import { BoardSettingsPanel } from "./board/views/BoardSettingsPanel";
import { BoardShortcutsDialog } from "./board/views/BoardShortcutsDialog";
import { BoardToolDockContainer } from "./board/views/BoardToolDockContainer";
import { BoardViewportBookmarks } from "./board/views/BoardViewportBookmarks";
import {
  readBookmarkVisibility,
  writeBookmarkVisibility,
} from "./board-chrome/viewport-bookmarks";
import {
  BoardTeacherFollowControls,
  type TeacherFollowControlsState,
} from "./board/views/BoardTeacherFollowControls";
import { fitBoardViewport, viewportFitSceneBounds } from "./board/viewport-fit";
import { readEnvironment } from "./configuration/environment";
import {
  useQuickToolPreferences,
  type PenPresetSlot,
} from "./board-chrome/quick-tool-preferences";
import { useUndoHistoryLimit } from "./board-chrome/undo-history-preferences";
import "./styles.css";

export type { AppPersistenceStatus } from "./board/types";

const environment = readEnvironment();
const localActorId = actorId("actor:local-teacher");

interface AppBoardTransformSnapshot {
  readonly objectId: string;
  readonly position: Vec2;
  readonly rotation: number;
  readonly scale: Vec2;
}

export interface AppProps {
  readonly commandActorId?: ActorId;
  readonly geometryOsClient?: GeometryOsClient | undefined;
  readonly historyEnabled?: boolean;
  readonly undoHistoryLimit?: number;
  readonly onUndoHistoryLimitChange?: (limit: number) => void;
  readonly mathInkRecognizer?: MathInkRecognizer | undefined;
  readonly mediaAssetSourceResolver?:
    ((object: MediaAssetObject) => BoardMediaContentSource) | undefined;
  readonly mediaAssetImportEnabled?: boolean | undefined;
  readonly mediaResourceGeneration?: number | undefined;
  readonly mediaUploadSession?: BoardMediaUploadSession | undefined;
  readonly initialDocument?: BoardDocument;
  readonly collaborativeUndoAvailable?: boolean;
  readonly onCollaborativeUndo?: () => void;
  readonly onFullResetCommitted?: (document: BoardDocument) => void;
  readonly canRestoreClear?: (
    command: BoardCommand,
    source: BoardDocument,
  ) => boolean;
  readonly onCommandCommitted?:
    | ((
        command: BoardCommand,
        document: BoardDocument,
        previousDocument: BoardDocument,
        discardUndoHistory?: boolean,
      ) => void)
    | undefined;
  readonly onCommandsCommitted?:
    | ((
        commands: readonly BoardCommand[],
        document: BoardDocument,
        previousDocument: BoardDocument,
        discardUndoHistory?: boolean,
      ) => void)
    | undefined;
  readonly onDocumentChange?: (document: BoardDocument) => void;
  readonly onExportDocument?: ((document: BoardDocument) => void) | undefined;
  readonly onExportPngSnapshot?:
    | ((
        document: BoardDocument,
        capture?: Promise<WidgetCaptureResult>,
      ) => void)
    | undefined;
  readonly onExportPdfSnapshot?:
    | ((
        document: BoardDocument,
        capture?: Promise<WidgetCaptureResult>,
      ) => void)
    | undefined;
  readonly onExportSvgSnapshot?:
    | ((
        document: BoardDocument,
        capture?: Promise<WidgetCaptureResult>,
      ) => void)
    | undefined;
  readonly onExportDiagnostics?: () => void;
  readonly onImportDocument?: (file: File) => void;
  readonly onShareBoard?: (() => void) | undefined;
  readonly onPresenceChange?: (presence: {
    readonly cursor?: { readonly x: number; readonly y: number };
    readonly selectedObjectIds: readonly string[];
    readonly viewport: {
      readonly x: number;
      readonly y: number;
      readonly zoom: number;
    };
  }) => void;
  readonly onInkPreviewChange?: (preview: {
    readonly phase: "cancel" | "end" | "start" | "update";
    readonly points?: readonly Vec2[];
    readonly previewId: string;
    readonly style?: {
      readonly opacity: number;
      readonly stroke: string;
      readonly strokeWidth: number;
    };
  }) => void;
  readonly onTransformPreviewChange?: (preview: {
    readonly phase: "end" | "update";
    readonly previewId: string;
    readonly transforms?: readonly AppBoardTransformSnapshot[];
  }) => void;
  readonly onRetryPersistence?: () => void;
  readonly persistenceNotice?: string | null;
  readonly persistenceStatus?: AppPersistenceStatus;
  readonly readOnly?: boolean;
  readonly settingsExtra?: ReactNode;
  readonly standaloneMode?: boolean;
  readonly localViewportEnabled?: boolean;
  readonly teacherFollow?: TeacherFollowControlsState | undefined;
  readonly onTeacherFollowStart?: () => void;
  readonly onTeacherFollowStop?: () => void;
  readonly remoteCursors?: readonly {
    readonly actorId: string;
    readonly point: { readonly x: number; readonly y: number };
  }[];
  readonly remoteInkPreviews?: readonly {
    readonly actorId: string;
    readonly clientId: string;
    readonly displayName: string;
    readonly points: readonly Vec2[];
    readonly previewId: string;
    readonly style: {
      readonly opacity: number;
      readonly stroke: string;
      readonly strokeWidth: number;
    };
  }[];
  readonly remoteTransformPreviews?: readonly {
    readonly actorId: string;
    readonly clientId: string;
    readonly displayName: string;
    readonly previewId: string;
    readonly transforms: readonly {
      readonly objectId: string;
      readonly position: Vec2;
      readonly rotation: number;
      readonly scale: Vec2;
    }[];
  }[];
}

// The persistence bootstrap reuses this deterministic seed without importing UI state.
// eslint-disable-next-line react-refresh/only-export-components
export function createInitialDocument(): BoardDocument {
  const timestamp = new Date().toISOString();
  return createNewBoardDocument({
    id: documentId("document:local-board"),
    title: "TutorBoard canvas",
    createdAt: timestamp,
  });
}

export function App({
  commandActorId = localActorId,
  collaborativeUndoAvailable = false,
  geometryOsClient,
  historyEnabled = true,
  undoHistoryLimit,
  onUndoHistoryLimitChange,
  mathInkRecognizer,
  mediaAssetSourceResolver,
  mediaAssetImportEnabled = false,
  mediaResourceGeneration = 0,
  mediaUploadSession,
  initialDocument,
  onCommandCommitted,
  onCommandsCommitted,
  onCollaborativeUndo,
  onFullResetCommitted,
  canRestoreClear,
  onDocumentChange,
  onExportDocument,
  onExportPngSnapshot,
  onExportPdfSnapshot,
  onExportSvgSnapshot,
  onExportDiagnostics,
  onImportDocument,
  onShareBoard,
  onInkPreviewChange,
  onPresenceChange,
  onTransformPreviewChange,
  onRetryPersistence,
  persistenceNotice = null,
  persistenceStatus = { kind: "idle", label: "Локальное сохранение" },
  readOnly = false,
  settingsExtra,
  standaloneMode = false,
  localViewportEnabled = false,
  teacherFollow,
  onTeacherFollowStart,
  onTeacherFollowStop,
  remoteCursors = [],
  remoteInkPreviews = [],
  remoteTransformPreviews = [],
}: AppProps = {}) {
  const [bookmarksVisible, setBookmarksVisible] = useState(
    readBookmarkVisibility,
  );
  // Keep only a small fallback seed. Retaining initialDocument here would
  // pin the original large board in React state even after a full reset.
  const [localInitialDocument] = useState(createInitialDocument);
  const undoHistoryPreference = useUndoHistoryLimit();
  const effectiveUndoHistoryLimit =
    undoHistoryLimit ?? undoHistoryPreference.limit;
  const changeUndoHistoryLimit =
    onUndoHistoryLimitChange ?? undoHistoryPreference.changeLimit;
  const documentController = useBoardDocumentController({
    collaborativeUndoAvailable,
    commandActorId,
    historyEnabled,
    historyLimit: effectiveUndoHistoryLimit,
    initialDocument: initialDocument ?? localInitialDocument,
    onCollaborativeUndo,
    onCommandCommitted,
    onCommandsCommitted,
    onDocumentChange,
    readOnly,
  });
  const { commitCommand, createCommandMetadata, document, getDocument } =
    documentController;

  // Reset the Konva scene and board-owned media handles after any successful
  // full clear, including clears received from collaborators. The document
  // controller and its Undo/Redo snapshots remain mounted.
  const [clearRenderGeneration, setClearRenderGeneration] = useState(0);
  const previousRenderDocumentRef = useRef(document);
  const previousRenderContentRef = useRef({
    documentId: String(document.id),
    hasObjects: document.order.length > 0,
  });
  const [activeTool, setActiveTool] = useState<ActiveToolId>(navigationToolId);
  const [spotlightRadiusPx, setSpotlightRadiusPx] = useState<number>(
    spotlightDefaults.radiusPx,
  );
  const [spotlightDimPercent, setSpotlightDimPercent] = useState<number>(
    spotlightDefaults.dimPercent,
  );
  const [selectionInspectorObjectId, setSelectionInspectorObjectId] =
    useState<BoardObjectId | null>(null);
  const [inspectorRequestRevision, setInspectorRequestRevision] = useState(0);
  const [accessibilityNotice, setAccessibilityNotice] = useState<string | null>(
    null,
  );
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [htmlWidgetPlacementOpen, setHtmlWidgetPlacementOpen] = useState(false);
  const htmlWidgetViewport = useMemo(() => createHtmlWidgetViewportStore(), []);
  const widgetSnapshots = useMemo(
    () => createHtmlWidgetSnapshotRegistry(document.id),
    [document.id],
  );
  // Shared writers require the corresponding server contract rollout first.
  const htmlWidgetsEnabled =
    historyEnabled || environment.features.sharedHtmlWidgets;
  const [lessonMode, setLessonMode] = useState(false);
  const [lessonModeReadOnly, setLessonModeReadOnly] = useState(readOnly);
  const [lessonFullscreen, setLessonFullscreen] = useState(false);
  // Role changes invalidate a local presentation session, including re-grants.
  if (lessonModeReadOnly !== readOnly) {
    setLessonModeReadOnly(readOnly);
    setLessonMode(false);
  }
  if (
    htmlWidgetPlacementOpen &&
    (readOnly || !htmlWidgetsEnabled || activeTool !== selectionToolId)
  ) {
    setHtmlWidgetPlacementOpen(false);
  }
  const shortcutsButtonRef = useRef<HTMLButtonElement>(null);
  const shortcutsDialogRef = useRef<HTMLElement>(null);
  const workspaceRef = useRef<HTMLElement>(null);
  const focusBoard = useCallback(() => {
    workspaceRef.current?.focus({ preventScroll: true });
  }, []);
  const reclaimWidgetFocus = useCallback(
    (event: React.PointerEvent<HTMLElement>) => {
      const focused = globalThis.document.activeElement;
      if (
        focused instanceof HTMLIFrameElement &&
        focused.classList.contains("html-widget-frame") &&
        workspaceRef.current?.contains(focused) &&
        event.target !== focused
      ) {
        focusBoard();
      }
    },
    [focusBoard],
  );
  const lastPointerWorldRef = useRef<Vec2 | null>(null);
  const localInkPreviewRef = useRef<{
    readonly previewId: string;
  } | null>(null);
  const localTransformPreviewIdRef = useRef<string | null>(null);
  const onInkPreviewChangeRef = useRef(onInkPreviewChange);
  const onTransformPreviewChangeRef = useRef(onTransformPreviewChange);

  useEffect(() => {
    onInkPreviewChangeRef.current = onInkPreviewChange;
    onTransformPreviewChangeRef.current = onTransformPreviewChange;
  }, [onInkPreviewChange, onTransformPreviewChange]);

  const announce = useCallback((message: string) => {
    setAccessibilityNotice(message);
  }, []);

  const exitLessonMode = useCallback(() => {
    setLessonMode(false);
    if (
      globalThis.document.fullscreenElement === workspaceRef.current &&
      typeof globalThis.document.exitFullscreen === "function"
    ) {
      void globalThis.document.exitFullscreen().catch(() => {
        announce("Не удалось выйти из полноэкранного режима");
      });
    }
  }, [announce]);

  const exitLessonModeWithFocus = useCallback(() => {
    exitLessonMode();
    requestAnimationFrame(() => {
      workspaceRef.current
        ?.querySelector<HTMLButtonElement>('button[aria-label="Режим занятия"]')
        ?.focus();
    });
  }, [exitLessonMode]);

  const toggleLessonFullscreen = useCallback(() => {
    const workspace = workspaceRef.current;
    if (workspace === null) return;
    if (globalThis.document.fullscreenElement === workspace) {
      if (typeof globalThis.document.exitFullscreen === "function") {
        void globalThis.document.exitFullscreen().catch(() => {
          announce("Не удалось выйти из полноэкранного режима");
        });
      }
      return;
    }
    if (typeof workspace.requestFullscreen !== "function") {
      announce("Полноэкранный режим недоступен в этом браузере");
      return;
    }
    void workspace.requestFullscreen().catch(() => {
      announce("Браузер отклонил полноэкранный режим");
    });
  }, [announce]);

  useEffect(() => {
    const onFullscreenChange = () => {
      const active =
        globalThis.document.fullscreenElement === workspaceRef.current;
      setLessonFullscreen(active);
      if (!active && lessonFullscreen) setLessonMode(false);
    };
    globalThis.document.addEventListener(
      "fullscreenchange",
      onFullscreenChange,
    );
    return () =>
      globalThis.document.removeEventListener(
        "fullscreenchange",
        onFullscreenChange,
      );
  }, [lessonFullscreen]);

  useEffect(() => {
    if (!lessonMode) return;
    window.addEventListener("blur", exitLessonMode);
    return () => window.removeEventListener("blur", exitLessonMode);
  }, [exitLessonMode, lessonMode]);

  useEffect(() => {
    if (
      readOnly &&
      globalThis.document.fullscreenElement === workspaceRef.current &&
      typeof globalThis.document.exitFullscreen === "function"
    ) {
      void globalThis.document.exitFullscreen().catch(() => {
        announce("Не удалось выйти из полноэкранного режима");
      });
    }
  }, [announce, readOnly]);

  const closeShortcuts = useCallback(() => {
    setShortcutsOpen(false);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => shortcutsButtonRef.current?.focus());
    });
  }, []);

  const sceneSelector = useMemo(() => createBoardSceneSelector(), []);
  const scene = useMemo(
    () => sceneSelector(document),
    [document, sceneSelector],
  );
  // A read-only guest navigates locally without publishing document commands.
  const bookmarkScope = `${commandActorId}/${document.id}`;
  const [viewOnlyCamera, setViewOnlyCamera] = useState<{
    readonly scope: string;
    readonly viewport: ViewportState;
  } | null>(() =>
    localViewportEnabled
      ? { scope: bookmarkScope, viewport: document.viewport }
      : null,
  );
  // Reset this scoped local camera when switching boards or gaining a student role.
  if (localViewportEnabled && viewOnlyCamera?.scope !== bookmarkScope) {
    setViewOnlyCamera({ scope: bookmarkScope, viewport: document.viewport });
  }
  const followedViewport = teacherFollow?.active
    ? teacherFollow.viewport
    : null;
  const followingTeacher =
    followedViewport !== null && followedViewport !== undefined;
  const visibleViewport =
    followedViewport ??
    ((readOnly || localViewportEnabled) &&
    viewOnlyCamera?.scope === bookmarkScope
      ? viewOnlyCamera.viewport
      : document.viewport);
  const lastFollowCameraRef = useRef<{
    readonly scope: string;
    readonly viewport: ViewportState;
  } | null>(null);
  useLayoutEffect(() => {
    if (
      followingTeacher &&
      teacherFollow?.viewport !== null &&
      teacherFollow?.viewport !== undefined
    ) {
      lastFollowCameraRef.current = {
        scope: bookmarkScope,
        viewport: teacherFollow.viewport,
      };
      return;
    }
    const previous = lastFollowCameraRef.current;
    lastFollowCameraRef.current = null;
    if (previous?.scope === bookmarkScope) {
      setViewOnlyCamera(previous);
    }
  }, [bookmarkScope, followingTeacher, teacherFollow?.viewport]);
  const localPresenceViewport =
    (readOnly || localViewportEnabled) &&
    viewOnlyCamera?.scope === bookmarkScope
      ? viewOnlyCamera.viewport
      : document.viewport;
  const visibleScene = useMemo(
    () =>
      visibleViewport === document.viewport
        ? scene
        : { ...scene, viewport: visibleViewport },
    [document.viewport, scene, visibleViewport],
  );

  const resolvePlacementCenter = useCallback((): Vec2 => {
    const workspace = workspaceRef.current?.getBoundingClientRect();
    return (
      lastPointerWorldRef.current ??
      screenToWorld(
        {
          x: Math.max(1, workspace?.width ?? window.innerWidth) / 2,
          y: Math.max(1, workspace?.height ?? window.innerHeight) / 2,
        },
        visibleViewport,
      )
    );
  }, [visibleViewport]);

  const selection = useBoardSelectionController({
    announce,
    documentController,
    scene,
  });

  const handleTextInserted = useCallback(
    (objectId: BoardObjectId) => {
      selection.replaceSelection([objectId]);
      setSelectionInspectorObjectId(objectId);
      setActiveTool(selectionToolId);
    },
    [selection],
  );
  const publishInkPreview = useCallback((preview: DrawingInkPreviewChange) => {
    onInkPreviewChangeRef.current?.(preview);
    if (preview.phase === "start") {
      localInkPreviewRef.current = { previewId: preview.previewId };
      return;
    }
    if (
      (preview.phase === "end" || preview.phase === "cancel") &&
      localInkPreviewRef.current?.previewId === preview.previewId
    ) {
      localInkPreviewRef.current = null;
    }
  }, []);

  const quickTools = useQuickToolPreferences();
  const drawing = useBoardDrawingController({
    announce,
    documentController,
    onInkPreviewChange: publishInkPreview,
    onTextInserted: handleTextInserted,
    viewportZoom: visibleViewport.zoom,
  });

  useEffect(
    () => () => {
      const ink = localInkPreviewRef.current;
      if (ink !== null) {
        onInkPreviewChangeRef.current?.({
          phase: "cancel",
          previewId: ink.previewId,
        });
      }
      const transformId = localTransformPreviewIdRef.current;
      if (transformId !== null) {
        onTransformPreviewChangeRef.current?.({
          phase: "end",
          previewId: transformId,
        });
      }
    },
    [],
  );

  const publishTransformPreview = useCallback(
    (transforms: readonly AppBoardTransformSnapshot[] | null) => {
      if (transforms !== null && transforms.length > 0) {
        const previewId =
          localTransformPreviewIdRef.current ??
          `transform:${crypto.randomUUID()}`;
        localTransformPreviewIdRef.current = previewId;
        onTransformPreviewChangeRef.current?.({
          phase: "update",
          previewId,
          transforms,
        });
        return;
      }
      const previewId = localTransformPreviewIdRef.current;
      if (previewId !== null) {
        onTransformPreviewChangeRef.current?.({ phase: "end", previewId });
        localTransformPreviewIdRef.current = null;
      }
    },
    [],
  );

  useEffect(() => {
    const delta = selection.previewDelta;
    if (delta === null) {
      publishTransformPreview(null);
      return;
    }
    publishTransformPreview(
      selection.state.selectedObjectIds.flatMap((objectId) => {
        const object = document.objects[objectId];
        if (object === undefined) return [];
        return [
          {
            objectId,
            position: {
              x: object.position.x + delta.x,
              y: object.position.y + delta.y,
            },
            rotation: object.rotation,
            scale: object.scale,
          },
        ];
      }),
    );
  }, [
    document.objects,
    publishTransformPreview,
    selection.previewDelta,
    selection.state.selectedObjectIds,
  ]);

  const handleObjectsInserted = useCallback(
    (objectIds: readonly BoardObjectId[]) => {
      selection.replaceSelection(objectIds);
      setActiveTool(selectionToolId);
    },
    [selection],
  );
  const clipboard = useBoardClipboardController({
    actorId: commandActorId,
    documentController,
    onPasted: handleObjectsInserted,
    selection,
    sharedBoard: !historyEnabled,
    ...(canRestoreClear === undefined ? {} : { canRestoreClear }),
  });
  const resolveImageDisplaySize = useCallback(
    (intrinsicSize: Size2): Size2 => {
      const current = getDocument();
      const workspace = workspaceRef.current?.getBoundingClientRect();
      return resolveEmbeddedImagePlacementSizeForScene(intrinsicSize, {
        scene: { ...sceneSelector(current), viewport: visibleViewport },
        screenSize: {
          height: Math.max(1, workspace?.height ?? window.innerHeight),
          width: Math.max(1, workspace?.width ?? window.innerWidth),
        },
        selectedObjectIds: selection.getState().selectedObjectIds,
      });
    },
    [getDocument, sceneSelector, selection, visibleViewport],
  );
  const media = useBoardMediaController({
    assetImportEnabled: mediaAssetImportEnabled,
    assetUpload: mediaUploadSession,
    clipboard,
    documentController,
    onImagesInserted: handleObjectsInserted,
    readOnly,
    resolveImageDisplaySize,
    resolvePlacementCenter,
  });

  const cancelPendingImport = media.cancelPendingImport;
  const handleFullResetCommitted = useCallback(() => {
    // The clear command has already committed successfully. Old snapshots must
    // leave the local history and clipboard, including for an already empty board.
    documentController.discardHistory();
    clipboard.discardClipboard();
    releaseBoardPlotSamplingCache();
    // A blank board cannot produce a populated -> empty transition below.
    if (!previousRenderContentRef.current.hasObjects) {
      setClearRenderGeneration((generation) => generation + 1);
    }
    onFullResetCommitted?.(documentController.getDocument());
  }, [clipboard, documentController, onFullResetCommitted]);

  useLayoutEffect(() => {
    const previousDocument = previousRenderDocumentRef.current;
    previousRenderDocumentRef.current = document;
    const next = {
      documentId: String(document.id),
      hasObjects: document.order.length > 0,
    };
    const previous = previousRenderContentRef.current;
    previousRenderContentRef.current = next;
    if (!shouldResetBoardRenderResources(previous, next)) return;
    // Release embedded bitmap decodes retained by the outgoing document.
    // Active consumers (possibly in other boards) remain valid until released.
    releaseClearedBoardImageResources(previousDocument);
    // Prevent an asynchronous upload from repopulating a just-cleared board.
    cancelPendingImport();
    releaseBoardPlotSamplingCache();
    setClearRenderGeneration((generation) => generation + 1);
  }, [cancelPendingImport, document]);

  const handleGeometrySelectionCreated = useCallback(
    (
      objectIds: readonly BoardObjectId[],
      inspectorId: BoardObjectId | null,
    ) => {
      selection.replaceSelection(objectIds);
      setSelectionInspectorObjectId(inspectorId);
      setActiveTool(selectionToolId);
    },
    [selection],
  );
  const geometry = useBoardGeometryController({
    actorId: commandActorId,
    announce,
    client: geometryOsClient,
    documentController,
    onArmPlacement: () => setActiveTool(geometryPlacementToolId),
    onInspectObject: setSelectionInspectorObjectId,
    onPlacementFinished: () => undefined,
    onRemotePlacementStarted: () => setActiveTool(navigationToolId),
    onSelectionCreated: handleGeometrySelectionCreated,
    selection,
  });

  const solid3D = useBoardSolid3DController({
    announce,
    documentController,
    enabled: environment.features.solid3D,
    learningEnabled: environment.features.solid3DLearning,
    selection,
  });

  const handleHandwritingPlotBuilt = useCallback(
    (objectId: BoardObjectId) => {
      selection.replaceSelection([objectId]);
      setSelectionInspectorObjectId(null);
      setActiveTool(selectionToolId);
    },
    [selection],
  );
  const handwriting = useBoardHandwritingController({
    announce,
    documentController,
    onPlotBuilt: handleHandwritingPlotBuilt,
    recognizer: mathInkRecognizer,
  });

  const selectCoordinatePlot = useCallback(
    (objectId: BoardObjectId) => {
      selection.replaceSelection([objectId]);
      setSelectionInspectorObjectId(null);
      setActiveTool(selectionToolId);
    },
    [selection],
  );
  const plots = useCoordinatePlotController({
    announce,
    documentController,
    onSelectPlot: selectCoordinatePlot,
    readOnly,
    resolvePlacementCenter,
    viewportZoom: visibleViewport.zoom,
  });

  const eraser = useBoardEraserController({
    announce,
    documentController,
  });
  const laser = useLaserPointerController();
  const canvasTool = useBoardMomentaryTool(
    activeTool,
    settingsOpen ||
      shortcutsOpen ||
      geometry.open ||
      plots.editor !== null ||
      drawing.state.kind !== "idle" ||
      selection.state.interaction.kind !== "idle" ||
      handwriting.state.kind !== "idle" ||
      eraser.preview !== null,
    readOnly,
  );
  const interaction = useBoardInteractionRouter({
    activeTool: canvasTool,
    documentController,
    drawing,
    eraser,
    geometry,
    handwriting,
    laser,
    onInspectorClose: () => setSelectionInspectorObjectId(null),
    scene,
    selection,
    setActiveTool,
  });

  const applyPenPreset = useCallback(
    (slot: PenPresetSlot) => {
      if (readOnly) return;
      drawing.updateStyle("drawing.pen", quickTools.penPresets[slot]);
      quickTools.selectPenPreset(slot);
      interaction.activate("drawing.pen");
    },
    [drawing, interaction, quickTools, readOnly],
  );
  const togglePenPreset = useCallback(() => {
    applyPenPreset(quickTools.lastSelectedSlot === 0 ? 1 : 0);
  }, [applyPenPreset, quickTools.lastSelectedSlot]);

  const selectionInspectorOpen =
    plots.editor === null &&
    selectionInspectorObjectId !== null &&
    Object.hasOwn(document.objects, selectionInspectorObjectId) &&
    selection.state.selectedObjectIds.includes(selectionInspectorObjectId);

  // Keep the dock button visually stable while an in-progress gesture
  // temporarily prevents switching to lesson mode.
  const lessonModeAvailable =
    !readOnly &&
    !settingsOpen &&
    !shortcutsOpen &&
    !geometry.open &&
    !selectionInspectorOpen &&
    plots.editor === null &&
    solid3D.record === null;
  const canEnterLessonMode =
    lessonModeAvailable &&
    drawing.state.kind === "idle" &&
    selection.state.interaction.kind === "idle" &&
    handwriting.state.kind === "idle" &&
    eraser.preview === null;

  useEffect(() => {
    onPresenceChange?.({
      selectedObjectIds: selection.state.selectedObjectIds,
      viewport: {
        x: localPresenceViewport.offset.x,
        y: localPresenceViewport.offset.y,
        zoom: localPresenceViewport.zoom,
      },
    });
  }, [
    localPresenceViewport.offset.x,
    localPresenceViewport.offset.y,
    localPresenceViewport.zoom,
    onPresenceChange,
    selection.state.selectedObjectIds,
  ]);

  const stopTeacherFollow = useCallback(() => {
    if (!followingTeacher) return;
    setViewOnlyCamera({ scope: bookmarkScope, viewport: visibleViewport });
    onTeacherFollowStop?.();
  }, [bookmarkScope, followingTeacher, onTeacherFollowStop, visibleViewport]);

  const commitViewport = useCallback(
    (viewport: ViewportState) => {
      if (followingTeacher) onTeacherFollowStop?.();
      if (readOnly || localViewportEnabled || followingTeacher) {
        setViewOnlyCamera({ scope: bookmarkScope, viewport });
        return viewport;
      }
      const result = commitCommand({
        ...createCommandMetadata(),
        kind: "core.viewport.set",
        viewport,
      });
      // Return the canonical, validated viewport identity. The reducer may
      // clone incoming command payloads, so the original argument is not an ACK.
      return result.ok ? result.document.viewport : undefined;
    },
    [
      bookmarkScope,
      commitCommand,
      createCommandMetadata,
      followingTeacher,
      localViewportEnabled,
      onTeacherFollowStop,
      readOnly,
    ],
  );

  const resetViewport = useCallback(() => {
    commitViewport({ offset: { x: 160, y: 90 }, zoom: 1 });
  }, [commitViewport]);

  const fitContent = useCallback(
    (selectedOnly: boolean) => {
      const bounds = viewportFitSceneBounds(
        scene,
        selectedOnly ? selection.state.selectedObjectIds : null,
      );
      const rect = workspaceRef.current?.getBoundingClientRect();
      if (rect === undefined) return;
      const nextViewport = fitBoardViewport(bounds, {
        width: rect.width,
        height: rect.height,
      });
      if (nextViewport !== null) commitViewport(nextViewport);
    },
    [commitViewport, scene, selection.state.selectedObjectIds],
  );
  const fitAll = useCallback(() => fitContent(false), [fitContent]);
  const fitSelection = useCallback(() => fitContent(true), [fitContent]);

  const createHtmlWidget =
    htmlWidgetsEnabled && !readOnly
      ? () => {
          interaction.activate(selectionToolId);
          setHtmlWidgetPlacementOpen(true);
        }
      : undefined;

  const bindSnapshotExport = (exporter: AppProps["onExportPdfSnapshot"]) =>
    exporter === undefined
      ? undefined
      : () => {
          const current = getDocument();
          const capture = widgetSnapshots.capture(current);
          if (capture === undefined) exporter(current);
          else exporter(current, capture);
        };
  const exportPdfSnapshot = bindSnapshotExport(onExportPdfSnapshot);
  const exportPngSnapshot = bindSnapshotExport(onExportPngSnapshot);
  const exportSvgSnapshot = bindSnapshotExport(onExportSvgSnapshot);

  useBoardKeyboardShortcuts({
    activeTool,
    clipboard,
    closeGeometry: () => geometry.setOpen(false),
    closeInspector: () => setSelectionInspectorObjectId(null),
    closeSettings: () => setSettingsOpen(false),
    closeShortcuts,
    exitLessonMode: exitLessonModeWithFocus,
    lessonMode,
    documentController,
    drawing,
    geometryOpen: geometry.open,
    handwriting,
    handwrittenFunctionsEnabled: environment.features.handwrittenFunctions,
    interaction,
    openShortcuts: () => setShortcutsOpen(true),
    onCreateHtmlWidget: createHtmlWidget,
    onCancelHtmlWidgetPlacement: htmlWidgetPlacementOpen
      ? () => setHtmlWidgetPlacementOpen(false)
      : undefined,
    onExportPdfSnapshot: exportPdfSnapshot,
    onFitAll: fitAll,
    onFitSelection: fitSelection,
    onTogglePenPreset: togglePenPreset,
    plots,
    readOnly,
    selection,
    selectionInspectorOpen,
    settingsOpen,
    shortcutsOpen,
  });

  const handlePointerHover = useCallback(
    (cursor: Vec2) => {
      lastPointerWorldRef.current = cursor;
      onPresenceChange?.({
        cursor,
        selectedObjectIds: selection.getState().selectedObjectIds,
        viewport: {
          x: localPresenceViewport.offset.x,
          y: localPresenceViewport.offset.y,
          zoom: localPresenceViewport.zoom,
        },
      });
    },
    [localPresenceViewport, onPresenceChange, selection],
  );

  const requestObjectSettings = useCallback(
    (objectId: BoardObjectId) => {
      const object = getDocument().objects[objectId];
      if (object === undefined) return;
      if (object.kind === "math.coordinate-plot") {
        setSelectionInspectorObjectId(null);
        plots.beginEditing(objectId);
        return;
      }
      interaction.activate(selectionToolId);
      selection.ensureObjectSelected(objectId);
      plots.close();
      setSelectionInspectorObjectId(objectId);
      setInspectorRequestRevision((revision) => revision + 1);
      geometry.inspectObjectVertex(objectId);
      announce("Настройки объекта открыты");
    },
    [announce, geometry, getDocument, interaction, plots, selection],
  );

  return (
    <main className="board-app board-app--minimal">
      <h1 className="visually-hidden">TutorBoard</h1>
      <section
        aria-label="Рабочая область доски"
        className="workspace board-workspace--minimal"
        ref={workspaceRef}
        onPointerMoveCapture={reclaimWidgetFocus}
        onPointerDownCapture={reclaimWidgetFocus}
        tabIndex={-1}
      >
        <BoardNotifications
          accessibilityNotice={accessibilityNotice}
          clipboardNotice={clipboard.notice}
          mediaDiagnostic={media.diagnostic}
          onRetryPersistence={onRetryPersistence}
          persistenceNotice={persistenceNotice}
          persistenceStatus={persistenceStatus}
          smartInkNotice={drawing.smartInkNotice}
        />
        <BoardCanvas
          key={`${mediaResourceGeneration}:${clearRenderGeneration}`}
          activeTool={canvasTool}
          stylusEraserEnabled={!readOnly && quickTools.stylusEraserEnabled}
          announce={announce}
          clipboard={clipboard}
          document={document}
          drawing={drawing}
          eraser={eraser}
          handwriting={handwriting}
          interaction={interaction}
          laser={laser}
          spotlightRadiusPx={spotlightRadiusPx}
          spotlightDimPercent={spotlightDimPercent}
          mediaAssetSourceResolver={mediaAssetSourceResolver}
          onClearCommitted={cancelPendingImport}
          onFullResetCommitted={handleFullResetCommitted}
          sharedBoard={!historyEnabled}
          onObjectSettingsRequest={requestObjectSettings}
          onPointerHover={handlePointerHover}
          onTransformPreviewChange={publishTransformPreview}
          onViewportCommit={commitViewport}
          onViewportPreviewChange={htmlWidgetViewport.publish}
          onManualViewportInteraction={
            followingTeacher ? stopTeacherFollow : undefined
          }
          plots={plots}
          readOnly={readOnly}
          remoteCursors={remoteCursors}
          remoteInkPreviews={remoteInkPreviews}
          remoteTransformPreviews={remoteTransformPreviews}
          scene={visibleScene}
          selection={selection}
          solid3D={solid3D}
        />
        <HtmlWidgetWorkspace
          key={document.id}
          creationOpen={htmlWidgetPlacementOpen}
          onCloseCreation={() => setHtmlWidgetPlacementOpen(false)}
          onFocusBoard={focusBoard}
          scene={visibleScene}
          viewportStore={htmlWidgetViewport}
          snapshotRegistry={widgetSnapshots}
          documentController={documentController}
          selection={selection}
          selectionActive={activeTool === selectionToolId}
          enabled={htmlWidgetsEnabled}
          readOnly={readOnly}
        />
        {teacherFollow !== undefined ? (
          <BoardTeacherFollowControls
            state={teacherFollow}
            onStart={() => onTeacherFollowStart?.()}
            onStop={stopTeacherFollow}
          />
        ) : null}
        {bookmarksVisible && plots.editor === null && !lessonMode ? (
          <BoardViewportBookmarks
            key={bookmarkScope}
            storageScope={bookmarkScope}
            viewport={visibleViewport}
            onNavigate={commitViewport}
          />
        ) : null}
        <BoardOverlays
          activeTool={activeTool}
          geometry={geometry}
          handwriting={handwriting}
          handwrittenFunctionsEnabled={
            environment.features.handwrittenFunctions
          }
          interaction={interaction}
          plots={plots}
          readOnly={readOnly}
          solid3D={solid3D}
          solid3DLearningEnabled={environment.features.solid3DLearning}
          undo={documentController.undo}
          workspaceRef={workspaceRef}
        />
        {lessonMode && !readOnly ? (
          <BoardLessonModeControls
            activeTool={activeTool}
            fullscreen={lessonFullscreen}
            onActivate={interaction.activate}
            onExit={exitLessonModeWithFocus}
            onToggleFullscreen={toggleLessonFullscreen}
          />
        ) : (
          <BoardToolDockContainer
            activeTool={activeTool}
            spotlightRadiusPx={spotlightRadiusPx}
            spotlightDimPercent={spotlightDimPercent}
            onSpotlightRadiusChange={(radius) =>
              setSpotlightRadiusPx(normalizeSpotlightRadius(radius))
            }
            onSpotlightDimChange={(percent) =>
              setSpotlightDimPercent(normalizeSpotlightDim(percent))
            }
            collaborativeUndoAvailable={collaborativeUndoAvailable}
            documentController={documentController}
            drawing={drawing}
            eraser={eraser}
            geometry={geometry}
            handwrittenFunctionsEnabled={
              environment.features.handwrittenFunctions
            }
            historyEnabled={historyEnabled}
            interaction={interaction}
            media={media}
            onCreatePlot={plots.create}
            onCreateHtmlWidget={createHtmlWidget}
            onExportPdfSnapshot={exportPdfSnapshot}
            onExportPngSnapshot={exportPngSnapshot}
            onExportSvgSnapshot={exportSvgSnapshot}
            onOpenSettings={() => {
              geometry.setOpen(false);
              setSettingsOpen(true);
            }}
            onEnterLessonMode={() => {
              if (canEnterLessonMode) setLessonMode(true);
            }}
            lessonModeAvailable={lessonModeAvailable}
            plotEditorOpen={plots.editor !== null}
            quickTools={quickTools}
            onApplyPenPreset={applyPenPreset}
            readOnly={readOnly}
            selection={selection}
            selectionInspectorOpen={selectionInspectorOpen}
            inspectorRequestRevision={inspectorRequestRevision}
            settingsOpen={settingsOpen}
            solid3D={solid3D}
          />
        )}
        <BoardSettingsPanel
          bookmarksVisible={bookmarksVisible}
          onBookmarksVisibilityChange={(visible) => {
            setBookmarksVisible(visible);
            writeBookmarkVisibility(visible);
          }}
          clipboard={clipboard}
          viewport={visibleViewport}
          developmentDiagnostics={environment.features.developmentDiagnostics}
          document={document}
          interaction={interaction}
          onClose={() => {
            if (!shortcutsOpen) setSettingsOpen(false);
          }}
          onExportDiagnostics={onExportDiagnostics}
          onExportDocument={onExportDocument}
          onExportPdfSnapshot={exportPdfSnapshot}
          onExportPngSnapshot={exportPngSnapshot}
          onExportSvgSnapshot={exportSvgSnapshot}
          onImportDocument={onImportDocument}
          onFitAll={fitAll}
          onFitSelection={fitSelection}
          onOpenShortcuts={() => setShortcutsOpen(true)}
          onResetViewport={resetViewport}
          onShareBoard={onShareBoard}
          undoHistoryLimit={effectiveUndoHistoryLimit}
          onUndoHistoryLimitChange={(limit) => {
            changeUndoHistoryLimit(limit);
            documentController.resizeHistory(limit);
          }}
          open={settingsOpen}
          persistenceStatus={persistenceStatus}
          selection={selection}
          settingsExtra={settingsExtra}
          shortcutsButtonRef={shortcutsButtonRef}
          shortcutsOpen={shortcutsOpen}
          stage={environment.stage}
          standaloneMode={standaloneMode}
        />
        {shortcutsOpen ? (
          <BoardShortcutsDialog
            dialogRef={shortcutsDialogRef}
            onClose={closeShortcuts}
          />
        ) : null}
        <BoardDiagnostics
          document={document}
          documentController={documentController}
          drawing={drawing}
          firstObject={scene.items[0]?.object}
          persistenceLabel={persistenceStatus.label}
          selection={selection}
        />
      </section>
    </main>
  );
}
