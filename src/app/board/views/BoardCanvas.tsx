import { useEffect, useMemo, useRef, useState } from "react";

import { releaseClearedBoardImageResources } from "../controllers/clear-resource-lifecycle";

import {
  BoardStage,
  clearCoordinatePlotSamplingCache,
  createDefaultKonvaRendererRegistry,
  type BoardObjectTransformSnapshot,
  type CanvasContextMenuRequest,
} from "../../../adapters/canvas-konva/public";
import {
  boardObjectId,
  type BoardDocument,
  type BoardMediaContentSource,
  type MediaAssetObject,
  type BoardObjectId,
  type BoardRenderItem,
  type BoardSceneReadModel,
  type Vec2,
  type ViewportState,
} from "../../../core/public";
import {
  drawingStyleDefaults,
  drawingTools,
  isDrawingToolId,
} from "../../../modules/drawing/public";
import { handwrittenFunctionToolId } from "../../../modules/handwritten-function/public";
import { isEditableTextObject } from "../../../modules/text-editing/public";
import {
  isSelectionToolId,
  selectionToolId,
  selectTopObjectIdNearPoint,
} from "../../../modules/selection/public";
import {
  CanvasContextMenu,
  ClearCanvasDialog,
} from "../../board-chrome/CanvasContextMenu";
import type { ActiveToolId } from "../active-tool";
import {
  eraserToolId,
  geometryPlacementToolId,
  laserToolId,
  navigationToolId,
  spotlightToolId,
} from "../active-tool";
import type { BoardClipboardController } from "../controllers/useBoardClipboardController";
import type { BoardDrawingController } from "../controllers/useBoardDrawingController";
import type { BoardEraserController } from "../controllers/useBoardEraserController";
import type { BoardHandwritingController } from "../controllers/useBoardHandwritingController";
import type { BoardInteractionRouter } from "../controllers/useBoardInteractionRouter";
import type { LaserPointerController } from "../controllers/useLaserPointerController";
import type { BoardSelectionController } from "../controllers/useBoardSelectionController";
import type { BoardSolid3DController } from "../controllers/useBoardSolid3DController";
import type { CoordinatePlotController } from "../controllers/useCoordinatePlotController";
import { BoardTextToolbar, InlineBoardTextEditor } from "./BoardInlineText";

export interface BoardCanvasProps {
  readonly activeTool: ActiveToolId;
  readonly stylusEraserEnabled?: boolean;
  readonly announce: (message: string) => void;
  readonly clipboard: BoardClipboardController;
  readonly document: BoardDocument;
  readonly drawing: BoardDrawingController;
  readonly eraser: BoardEraserController;
  readonly handwriting: BoardHandwritingController;
  readonly interaction: BoardInteractionRouter;
  readonly laser: LaserPointerController;
  readonly spotlightRadiusPx: number;
  readonly spotlightDimPercent: number;
  readonly mediaAssetSourceResolver?:
    ((object: MediaAssetObject) => BoardMediaContentSource) | undefined;
  readonly onClearCommitted?: (() => void) | undefined;
  readonly onFullResetCommitted?: (() => void) | undefined;
  readonly sharedBoard?: boolean;
  readonly onObjectSettingsRequest: (objectId: BoardObjectId) => void;
  readonly onPointerHover: (cursor: Vec2) => void;
  readonly onTransformPreviewChange: (
    transforms: readonly BoardObjectTransformSnapshot[] | null,
  ) => void;
  readonly onViewportPreviewChange?:
    ((viewport: ViewportState) => void) | undefined;
  readonly onViewportCommit: (viewport: ViewportState) => ViewportState | void;
  readonly onManualViewportInteraction?: (() => void) | undefined;
  readonly plots: CoordinatePlotController;
  readonly readOnly: boolean;
  readonly remoteCursors: readonly {
    readonly actorId: string;
    readonly point: { readonly x: number; readonly y: number };
  }[];
  readonly remoteInkPreviews: readonly {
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
  readonly remoteTransformPreviews: readonly {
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
  readonly scene: BoardSceneReadModel;
  readonly selection: BoardSelectionController;
  readonly solid3D: BoardSolid3DController;
}

export function BoardCanvas({
  activeTool,
  stylusEraserEnabled = false,
  announce,
  clipboard,
  document,
  drawing,
  eraser,
  handwriting,
  interaction,
  laser,
  spotlightRadiusPx,
  spotlightDimPercent,
  mediaAssetSourceResolver,
  onClearCommitted,
  onFullResetCommitted,
  sharedBoard = false,
  onObjectSettingsRequest,
  onPointerHover,
  onTransformPreviewChange,
  onViewportCommit,
  onViewportPreviewChange,
  onManualViewportInteraction,
  plots,
  readOnly,
  remoteCursors,
  remoteInkPreviews,
  remoteTransformPreviews,
  scene,
  selection,
  solid3D,
}: BoardCanvasProps) {
  const [contextMenu, setContextMenu] =
    useState<CanvasContextMenuRequest | null>(null);
  const [clearConfirmationOpen, setClearConfirmationOpen] = useState(false);
  const [clearError, setClearError] = useState<string | null>(null);
  const [stylusEraserActive, setStylusEraserActive] = useState(false);
  const [textEdit, setTextEdit] = useState<{
    readonly id: BoardObjectId;
    readonly original: string;
    readonly value: string;
  } | null>(null);
  const selectedText = selection.selectedEditableText;
  const localText =
    !readOnly &&
    isSelectionToolId(activeTool) &&
    plots.editor === null &&
    solid3D.record === null &&
    selection.state.interaction.kind === "idle" &&
    !selection.selectedLocked &&
    isEditableTextObject(selectedText) &&
    selectedText.visible &&
    selectedText.groupId === null
      ? selectedText
      : null;
  // A changed selection, remote edit or revoked access invalidates this local draft.
  const editingText =
    textEdit !== null &&
    localText?.id === textEdit.id &&
    localText.text === textEdit.original
      ? localText
      : null;
  if (textEdit !== null && editingText === null) setTextEdit(null);
  const registry = useMemo(
    () =>
      createDefaultKonvaRendererRegistry(
        mediaAssetSourceResolver === undefined
          ? {}
          : { mediaAssetSourceResolver },
      ),
    [mediaAssetSourceResolver],
  );
  const eraserHiddenIds = useMemo(
    () =>
      (activeTool === eraserToolId || stylusEraserActive) &&
      eraser.preview !== null
        ? new Set(eraser.preview.hiddenObjectIds)
        : new Set<BoardObjectId>(),
    [activeTool, eraser.preview, stylusEraserActive],
  );
  const renderedScene = useMemo(
    () =>
      eraserHiddenIds.size === 0 && editingText === null
        ? scene
        : {
            ...scene,
            items: scene.items.filter(
              ({ object }) =>
                !eraserHiddenIds.has(object.id) &&
                object.id !== editingText?.id,
            ),
          },
    [editingText, eraserHiddenIds, scene],
  );
  const sceneItemsById = useMemo(
    () => new Map(scene.items.map((item) => [item.object.id, item])),
    [scene.items],
  );
  const drawingPreview =
    drawing.preview?.kind === "drawing.text" ? null : drawing.preview;
  const previewItems = useMemo(
    () => [
      ...((activeTool === eraserToolId || stylusEraserActive) &&
      eraser.preview !== null
        ? eraser.preview.replacementObjects.map((object) => ({
            object,
            transforms: [],
          }))
        : []),
      ...(drawingPreview === null
        ? []
        : [{ object: drawingPreview, transforms: [] }]),
      ...handwriting.previewItems,
      ...remoteTransformPreviews.flatMap((preview, previewIndex) =>
        preview.transforms.flatMap((transform, transformIndex) => {
          const objectId = transform.objectId as BoardObjectId;
          const sourceItem = sceneItemsById.get(objectId);
          const object = sourceItem?.object ?? document.objects[objectId];
          if (object === undefined) return [];
          return [
            {
              object: {
                ...object,
                id: boardObjectId(`preview:${previewIndex}:${transformIndex}`),
                position: transform.position,
                rotation: transform.rotation,
                scale: transform.scale,
                style: {
                  ...object.style,
                  opacity: Math.min(object.style.opacity, 0.45),
                },
              },
              transforms: sourceItem?.transforms ?? [],
            } satisfies BoardRenderItem,
          ];
        }),
      ),
    ],
    [
      activeTool,
      stylusEraserActive,
      document.objects,
      drawingPreview,
      eraser.preview,
      handwriting.previewItems,
      remoteTransformPreviews,
      sceneItemsById,
    ],
  );
  const lastMediaSceneRef = useRef<{
    readonly registry: typeof registry;
    readonly items: typeof scene.items;
    readonly previewAssetKey: string;
  } | null>(null);
  useEffect(() => {
    const previewAssetIds = previewItems.flatMap(({ object }) =>
      object.kind === "media.asset" ? [object.assetId] : [],
    );
    const previewAssetKey = JSON.stringify(previewAssetIds);
    const last = lastMediaSceneRef.current;
    if (
      last?.registry === registry &&
      last.items === scene.items &&
      last.previewAssetKey === previewAssetKey
    ) {
      return;
    }
    const activeAssetIds = new Set(previewAssetIds);
    for (const { object } of scene.items) {
      if (object.kind === "media.asset") activeAssetIds.add(object.assetId);
    }
    registry.reconcileMediaAssets(activeAssetIds);
    lastMediaSceneRef.current = {
      registry,
      items: scene.items,
      previewAssetKey,
    };
  }, [registry, scene.items, previewItems]);

  useEffect(() => () => registry.dispose(), [registry]);

  const wetInkStyle = useMemo(() => {
    const style =
      activeTool === "drawing.pen" || activeTool === "drawing.smart-ink"
        ? drawing.styleFor(activeTool)
        : activeTool === handwrittenFunctionToolId
          ? drawingStyleDefaults.pen
          : null;
    if (style === null) return null;
    const strokeStyle = "strokeStyle" in style ? style.strokeStyle : undefined;
    return {
      opacity: style.opacity,
      stroke: style.stroke ?? drawingStyleDefaults.pen.stroke,
      ...(strokeStyle === undefined ? {} : { strokeStyle }),
      strokeWidth: style.strokeWidth,
    };
  }, [activeTool, drawing]);
  const textTransformableIds =
    editingText === null
      ? selection.transformableObjectIds
      : selection.transformableObjectIds.filter((id) => id !== editingText.id);
  const transformableObjectIds =
    !readOnly && plots.editor === null && isSelectionToolId(activeTool)
      ? textTransformableIds
      : [];
  const lineEndpointObjectIds = useMemo(() => {
    if (
      readOnly ||
      plots.editor !== null ||
      !isSelectionToolId(activeTool) ||
      selection.focusedObjectId === null ||
      !selection.state.selectedObjectIds.includes(selection.focusedObjectId)
    ) {
      return [];
    }
    const object = document.objects[selection.focusedObjectId];
    if (
      object === undefined ||
      object.kind !== "drawing.line" ||
      object.source.kind !== "user" ||
      object.locked
    ) {
      return [];
    }
    if (object.groupId !== null) {
      const group = document.groups[object.groupId];
      if (
        group === undefined ||
        group.locked ||
        group.objectIds.some(
          (objectId) => document.objects[objectId]?.locked === true,
        )
      ) {
        return [];
      }
    }
    return [object.id];
  }, [
    activeTool,
    document.groups,
    document.objects,
    plots.editor,
    readOnly,
    selection.focusedObjectId,
    selection.state.selectedObjectIds,
  ]);
  const textPlacement =
    drawing.state.kind === "placing-text" ? drawing.state : null;
  const screenPoint = (point: Vec2): Vec2 => ({
    x: point.x * scene.viewport.zoom + scene.viewport.offset.x,
    y: point.y * scene.viewport.zoom + scene.viewport.offset.y,
  });
  const selectedTextBounds = selection.bounds.find(
    ({ id }) => id === localText?.id,
  )?.rect;

  useEffect(() => {
    if (!readOnly || textPlacement === null) return;
    interaction.activate(selectionToolId);
    announce("Ввод текста отменён: доска доступна только для чтения");
  }, [announce, interaction, readOnly, textPlacement]);

  const clearCanvas = (mode: "full" | "reversible") => {
    if (document.order.length > 0) {
      const result = clipboard.clearAll({
        discardUndoHistory: mode === "full",
      });
      if (!result.ok) {
        setClearError(result.error);
        return;
      }
      if (result.count > 0)
        announce(`Холст очищен: удалено объектов ${result.count}`);
    }
    setClearError(null);
    onClearCommitted?.();
    if (mode === "full") {
      // Retire the outgoing board's decoded images before the old canvas
      // unmounts. Active handles are released by their normal cleanup.
      releaseClearedBoardImageResources(document);
      // The registry owns asset source descriptors and retires their scoped
      // decode entries without touching other boards' live resource leases.
      registry.dispose();
      onFullResetCommitted?.();
    }
    interaction.resetAfterClear();
    plots.close();
    solid3D.close();
    onTransformPreviewChange(null);
    clearCoordinatePlotSamplingCache();
    setClearConfirmationOpen(false);
    setContextMenu(null);
    if (mode === "full")
      announce("Доска полностью сброшена. История отмены очищена.");
  };

  return (
    <>
      <BoardStage
        coordinatePlotInteraction={plots.renderInteraction}
        drawingConstraintFeedback={drawing.constraintFeedback}
        eraserPoint={
          activeTool === eraserToolId || stylusEraserActive
            ? eraser.point
            : null
        }
        stylusEraserEnabled={stylusEraserEnabled && !readOnly}
        onStylusEraserChange={setStylusEraserActive}
        eraserRadiusPx={eraser.radiusPx}
        drawingModeKey={
          isDrawingToolId(activeTool) ||
          activeTool === handwrittenFunctionToolId ||
          activeTool === eraserToolId ||
          activeTool === laserToolId ||
          activeTool === spotlightToolId ||
          activeTool === geometryPlacementToolId
            ? activeTool
            : null
        }
        laserActive={activeTool === laserToolId}
        laserPoint={laser.point}
        laserTrailOpacity={laser.trailOpacity}
        laserTrailPoints={laser.trailPoints}
        spotlightActive={activeTool === spotlightToolId}
        spotlightRadiusPx={spotlightRadiusPx}
        spotlightDimPercent={spotlightDimPercent}
        lineEndpointObjectIds={lineEndpointObjectIds}
        onCanvasContextMenuRequest={(request) => {
          setClearConfirmationOpen(false);
          setContextMenu(request);
        }}
        onCanvasPrimaryClickRequest={() => {
          if (
            readOnly ||
            !drawingTools.some(({ id }) => id === "drawing.smart-ink")
          ) {
            return;
          }
          setContextMenu(null);
          interaction.activate("drawing.smart-ink");
          announce("Включён режим Smart Ink");
        }}
        onCanvasPrimaryDoubleClickRequest={() => {
          setContextMenu(null);
          interaction.activate(selectionToolId);
          announce("Включён режим выделения");
        }}
        onWorldPointerBatch={interaction.moveBatch}
        onWorldModifiersChange={interaction.modifiersChange}
        onWorldPointerCancel={interaction.cancel}
        onWorldPointerFinish={interaction.finish}
        onWorldPointerMove={interaction.move}
        onWorldPointerHover={(cursor) => {
          onPointerHover(cursor);
          if (activeTool === eraserToolId) eraser.hover(cursor);
          if (activeTool === laserToolId) laser.hover(cursor);
        }}
        onWorldPointerStart={interaction.start}
        onObjectProximityHitRequest={(point, toleranceWorld) =>
          selectTopObjectIdNearPoint(scene, point, toleranceWorld)
        }
        onObjectSettingsRequest={onObjectSettingsRequest}
        onLineEndpointTransform={(transform, baseline) => {
          selection.commitLineEndpointTransform(transform, baseline);
          onTransformPreviewChange(null);
        }}
        onLineEndpointTransformPreview={(transform) =>
          onTransformPreviewChange(transform === null ? null : [transform])
        }
        onPanModeRequest={() => interaction.activate(navigationToolId)}
        onSelectionPointerCancel={interaction.selectionCancel}
        onSelectionPointerFinish={interaction.selectionFinish}
        onSelectionPointerMove={interaction.selectionMove}
        onSelectionPointerStart={interaction.selectionStart}
        onSelectionTransform={(transforms) => {
          selection.commitTransform(transforms);
          onTransformPreviewChange(null);
        }}
        onSelectionTransformPreview={onTransformPreviewChange}
        onSelectionWheelTransform={(scaleFactor, rotationDelta) =>
          !readOnly && selection.transformBy(scaleFactor, rotationDelta)
        }
        onViewportCommit={onViewportCommit}
        onViewportPreviewChange={onViewportPreviewChange}
        onManualViewportInteraction={onManualViewportInteraction}
        panMode={activeTool === navigationToolId}
        primaryCanvasGesturesEnabled={
          activeTool === navigationToolId || isSelectionToolId(activeTool)
        }
        previewItems={previewItems}
        registry={registry}
        remoteCursors={remoteCursors}
        remoteInkPreviews={remoteInkPreviews}
        scene={renderedScene}
        selectedObjectIds={
          editingText === null
            ? selection.state.selectedObjectIds
            : selection.state.selectedObjectIds.filter(
                (id) => id !== editingText.id,
              )
        }
        selectionBounds={
          editingText === null
            ? selection.bounds
            : selection.bounds.filter(({ id }) => id !== editingText.id)
        }
        selectionLasso={selection.lasso}
        selectionMarquee={selection.marquee}
        selectionModeKey={isSelectionToolId(activeTool) ? activeTool : null}
        selectionPreviewDelta={selection.previewDelta}
        transformableObjectIds={transformableObjectIds}
        wetInkStyle={wetInkStyle}
      />
      {!readOnly && textPlacement !== null ? (
        <InlineBoardTextEditor
          key={textPlacement.objectId}
          label="Редактор текста на доске"
          onCancel={() => {
            interaction.activate(selectionToolId);
            announce("Ввод текста отменён");
          }}
          onChange={drawing.setTextDraft}
          onCommit={(value) => {
            drawing.setTextDraft(value);
            drawing.commitTextPlacement();
          }}
          objectStyle={textPlacement.style}
          screenPoint={screenPoint(textPlacement.position)}
          zoom={scene.viewport.zoom}
          value={textPlacement.text}
        />
      ) : editingText !== null && textEdit !== null ? (
        <InlineBoardTextEditor
          key={editingText.id}
          label="Редактирование текста на полотне"
          onCancel={() => setTextEdit(null)}
          onChange={(value) => setTextEdit({ ...textEdit, value })}
          onCommit={(value) => {
            selection.updateText(editingText.id, value, textEdit.original);
            setTextEdit(null);
          }}
          objectStyle={editingText.style}
          rotation={editingText.rotation}
          scale={editingText.scale}
          screenPoint={screenPoint(editingText.position)}
          value={textEdit.value}
          zoom={scene.viewport.zoom}
        />
      ) : localText !== null && selectedTextBounds !== undefined ? (
        <BoardTextToolbar
          onEdit={() =>
            setTextEdit({
              id: localText.id,
              original: localText.text,
              value: localText.text,
            })
          }
          onStyleChange={selection.updateStyle}
          screenPoint={screenPoint({
            x: selectedTextBounds.x,
            y:
              selectedTextBounds.y +
              selectedTextBounds.height +
              12 / scene.viewport.zoom,
          })}
          style={localText.style}
        />
      ) : null}
      {contextMenu === null ? null : (
        <CanvasContextMenu
          canClear={!readOnly}
          canAlign={
            selection.canAlign &&
            contextMenu.objectId !== null &&
            selection.state.selectedObjectIds.includes(contextMenu.objectId)
          }
          canDistribute={
            selection.canDistribute &&
            contextMenu.objectId !== null &&
            selection.state.selectedObjectIds.includes(contextMenu.objectId)
          }
          canDuplicate={
            selection.canDuplicate &&
            contextMenu.objectId !== null &&
            selection.state.selectedObjectIds.includes(contextMenu.objectId)
          }
          selectedLocked={selection.selectedLocked}
          canCopy={
            contextMenu.objectId !== null &&
            selection.state.selectedObjectIds.includes(contextMenu.objectId)
          }
          canPaste={clipboard.hasContent}
          canOpenSolid3D={solid3D.selectedRecord !== null}
          context={contextMenu.objectId === null ? "canvas" : "selection"}
          disabled={readOnly}
          onClearRequest={() => {
            setContextMenu(null);
            setClearError(null);
            setClearConfirmationOpen(true);
          }}
          onClose={() => setContextMenu(null)}
          onCopy={() => {
            clipboard.copy();
            setContextMenu(null);
          }}
          onDuplicate={() => {
            clipboard.duplicate();
            setContextMenu(null);
          }}
          onLayout={(action) => {
            selection.layout(action);
            setContextMenu(null);
          }}
          onSelectionLockChange={(locked) => {
            selection.setLocked(locked);
            setContextMenu(null);
          }}
          onOpenSolid3D={() => {
            solid3D.openSelected();
            setContextMenu(null);
          }}
          onPaste={() => {
            clipboard.paste();
            setContextMenu(null);
          }}
          onText={() => {
            drawing.insertTextAt(contextMenu.worldPoint);
            setContextMenu(null);
          }}
          position={contextMenu.clientPoint}
        />
      )}
      {clearConfirmationOpen ? (
        <ClearCanvasDialog
          error={clearError}
          objectCount={document.order.length}
          onCancel={() => setClearConfirmationOpen(false)}
          onConfirm={clearCanvas}
          sharedBoard={sharedBoard}
        />
      ) : null}
    </>
  );
}
