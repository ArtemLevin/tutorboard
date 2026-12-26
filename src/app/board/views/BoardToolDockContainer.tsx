import { drawingTools, isDrawingToolId } from "../../../modules/drawing/public";
import { isEditableTextObject } from "../../../modules/text-editing/public";
import { BoardToolDock } from "../../board-chrome/BoardToolDock";
import type {
  PenPresetSlot,
  QuickToolController,
} from "../../board-chrome/quick-tool-preferences";
import type { ActiveToolId } from "../active-tool";
import type { BoardDocumentController } from "../controllers/useBoardDocumentController";
import type { BoardDrawingController } from "../controllers/useBoardDrawingController";
import type { BoardGeometryController } from "../controllers/useBoardGeometryController";
import type { BoardEraserController } from "../controllers/useBoardEraserController";
import type { BoardInteractionRouter } from "../controllers/useBoardInteractionRouter";
import type { BoardMediaController } from "../controllers/useBoardMediaController";
import type { BoardSelectionController } from "../controllers/useBoardSelectionController";
import type { BoardSolid3DController } from "../controllers/useBoardSolid3DController";

export interface BoardToolDockContainerProps {
  readonly activeTool: ActiveToolId;
  readonly spotlightRadiusPx: number;
  readonly spotlightDimPercent: number;
  readonly onSpotlightRadiusChange: (radius: number) => void;
  readonly onSpotlightDimChange: (percent: number) => void;
  readonly collaborativeUndoAvailable: boolean;
  readonly documentController: BoardDocumentController;
  readonly drawing: BoardDrawingController;
  readonly eraser: BoardEraserController;
  readonly geometry: BoardGeometryController;
  readonly handwrittenFunctionsEnabled: boolean;
  readonly historyEnabled: boolean;
  readonly interaction: BoardInteractionRouter;
  readonly media: BoardMediaController;
  readonly onCreatePlot: () => void;
  readonly onCreateHtmlWidget?: (() => void) | undefined;
  readonly onExportPdfSnapshot?: (() => void) | undefined;
  readonly onExportPngSnapshot?: (() => void) | undefined;
  readonly onExportSvgSnapshot?: (() => void) | undefined;
  readonly onOpenSettings: () => void;
  readonly onEnterLessonMode: () => void;
  readonly lessonModeAvailable: boolean;
  readonly onApplyPenPreset: (slot: PenPresetSlot) => void;
  readonly quickTools: QuickToolController;
  readonly plotEditorOpen: boolean;
  readonly readOnly: boolean;
  readonly selection: BoardSelectionController;
  readonly selectionInspectorOpen: boolean;
  readonly inspectorRequestRevision: number;
  readonly settingsOpen: boolean;
  readonly solid3D: BoardSolid3DController;
}

export function BoardToolDockContainer({
  activeTool,
  spotlightRadiusPx,
  spotlightDimPercent,
  onSpotlightRadiusChange,
  onSpotlightDimChange,
  collaborativeUndoAvailable,
  documentController,
  drawing,
  eraser,
  geometry,
  handwrittenFunctionsEnabled,
  historyEnabled,
  interaction,
  media,
  onCreatePlot,
  onCreateHtmlWidget,
  onExportPdfSnapshot,
  onExportPngSnapshot,
  onExportSvgSnapshot,
  onOpenSettings,
  onEnterLessonMode,
  lessonModeAvailable,
  onApplyPenPreset,
  plotEditorOpen,
  quickTools,
  readOnly,
  selection,
  selectionInspectorOpen,
  inspectorRequestRevision,
  settingsOpen,
  solid3D,
}: BoardToolDockContainerProps) {
  const { history, redo, undo } = documentController;
  const selectedEditableText = selection.selectedEditableText;
  return (
    <BoardToolDock
      activeStyle={
        isDrawingToolId(activeTool) ? drawing.styleFor(activeTool) : null
      }
      activeTool={activeTool}
      spotlightRadiusPx={spotlightRadiusPx}
      spotlightDimPercent={spotlightDimPercent}
      onSpotlightRadiusChange={onSpotlightRadiusChange}
      onSpotlightDimChange={onSpotlightDimChange}
      canRedo={historyEnabled && history.future.length > 0}
      canUndo={
        historyEnabled ? history.past.length > 0 : collaborativeUndoAvailable
      }
      drawingTools={drawingTools}
      eraserDiameterPx={eraser.diameterPx}
      generatedFigureLabelsVisible={
        geometry.selectedFigure?.labelsVisible ?? null
      }
      geometryAvailable
      geometryOpen={geometry.open}
      handwrittenFunctionsEnabled={handwrittenFunctionsEnabled}
      imageAccept={media.accept}
      imageAssetImportEnabled={media.assetImportEnabled}
      imageUploading={media.uploading}
      onActivate={(tool) => interaction.activate(tool as ActiveToolId)}
      onCreatePlot={onCreatePlot}
      onCreateHtmlWidget={onCreateHtmlWidget}
      onExportPdfSnapshot={onExportPdfSnapshot}
      onExportPngSnapshot={onExportPngSnapshot}
      onExportSvgSnapshot={onExportSvgSnapshot}
      onDeleteSelection={selection.remove}
      canOpenSolid3D={solid3D.selectedRecord !== null}
      onOpenSolid3D={solid3D.openSelected}
      onEraserDiameterChange={eraser.setDiameterPx}
      onGeometryToggle={() => geometry.setOpen(!geometry.open)}
      onGeneratedFigureLabelsChange={geometry.setLabelsVisible}
      onGeneratedFigureLabelsMove={geometry.moveLabels}
      onImageFiles={(files) => void media.importFiles(files)}
      onOpenSettings={onOpenSettings}
      onEnterLessonMode={onEnterLessonMode}
      lessonModeAvailable={lessonModeAvailable}
      onApplyPenPreset={onApplyPenPreset}
      onSavePenPreset={(slot) => {
        if (!readOnly)
          quickTools.savePenPreset(slot, drawing.styleFor("drawing.pen"));
      }}
      onToggleFavorite={quickTools.toggleFavorite}
      favoriteTools={quickTools.favorites}
      penPresets={quickTools.penPresets}
      stylusEraserEnabled={quickTools.stylusEraserEnabled}
      onStylusEraserEnabledChange={quickTools.setStylusEraserEnabled}
      lastSelectedPenPreset={quickTools.lastSelectedSlot}
      onRedo={redo}
      canTransformSelection={
        (!plotEditorOpen && selection.transformableObjectIds.length > 0) ||
        geometry.selectedFigure !== null
      }
      onSelectionLockChange={selection.setLocked}
      onSelectionStyleChange={selection.updateStyle}
      onSelectedTextCommit={(text) => {
        if (!readOnly && isEditableTextObject(selectedEditableText)) {
          selection.updateText(selectedEditableText.id, text);
        }
      }}
      onTransformSelection={selection.transformBy}
      onVertexConstruction={geometry.buildVertexConstruction}
      onStyleChange={drawing.updateStyle}
      onTextDraftChange={drawing.setTextDraft}
      onUndo={undo}
      readOnly={readOnly}
      selectedCount={selection.state.selectedObjectIds.length}
      selectedLocked={selection.selectedLocked}
      selectedStyle={selection.selectedStyle}
      selectedText={
        !readOnly && isEditableTextObject(selectedEditableText)
          ? selectedEditableText.text
          : null
      }
      selectedVertexName={geometry.selectedVertex?.vertexName ?? null}
      selectionInspectorOpen={selectionInspectorOpen}
      inspectorRequestRevision={inspectorRequestRevision}
      selectionKey={selection.state.selectedObjectIds.join("|")}
      settingsOpen={settingsOpen}
      textDraft={drawing.textDraft}
      vertexConstructions={
        geometry.selectedVertex?.availableConstructions ?? []
      }
    />
  );
}
