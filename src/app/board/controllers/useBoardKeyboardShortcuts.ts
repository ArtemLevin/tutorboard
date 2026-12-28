import { useEffect } from "react";

import {
  drawingTools,
  isDrawingToolId,
  type DrawingToolId,
} from "../../../modules/drawing/public";
import { eraserToolId } from "../../../modules/eraser/public";
import { handwrittenFunctionToolId } from "../../../modules/handwritten-function/public";
import {
  lassoSelectionToolId,
  selectionToolId,
} from "../../../modules/selection/public";
import { primaryStyleColor } from "../../board-chrome/color-presets";
import { strokeStyleSelectionPatch } from "../../board-chrome/stroke-style-presets";
import type { ActiveToolId } from "../active-tool";
import { laserToolId, navigationToolId, spotlightToolId } from "../active-tool";
import {
  resolveBoardShortcut,
  strokeStyleShortcuts,
  type BoardShortcutAction,
} from "../shortcuts/board-shortcuts";
import type { BoardClipboardController } from "./useBoardClipboardController";
import type { BoardDocumentController } from "./useBoardDocumentController";
import type { BoardDrawingController } from "./useBoardDrawingController";
import type { BoardHandwritingController } from "./useBoardHandwritingController";
import type { BoardInteractionRouter } from "./useBoardInteractionRouter";
import type { BoardSelectionController } from "./useBoardSelectionController";
import type { CoordinatePlotController } from "./useCoordinatePlotController";

const drawingActionByShortcut: Partial<
  Record<BoardShortcutAction, DrawingToolId>
> = {
  "tool.pen": "drawing.pen",
  "tool.smart-ink": "drawing.smart-ink",
  "tool.line": "drawing.line",
  "tool.rectangle": "drawing.rectangle",
  "tool.ellipse": "drawing.ellipse",
  "tool.polygon": "drawing.polygon",
  "tool.text": "drawing.text",
};

export interface UseBoardKeyboardShortcutsOptions {
  readonly activeTool: ActiveToolId;
  readonly clipboard: BoardClipboardController;
  readonly closeGeometry: () => void;
  readonly closeInspector: () => void;
  readonly closeSettings: () => void;
  readonly closeShortcuts: () => void;
  readonly exitLessonMode: () => void;
  readonly lessonMode: boolean;
  readonly documentController: BoardDocumentController;
  readonly drawing: BoardDrawingController;
  readonly geometryOpen: boolean;
  readonly handwriting: BoardHandwritingController;
  readonly handwrittenFunctionsEnabled: boolean;
  readonly interaction: BoardInteractionRouter;
  readonly openShortcuts: () => void;
  readonly onCreateHtmlWidget?: (() => void) | undefined;
  readonly onCancelHtmlWidgetPlacement?: (() => void) | undefined;
  readonly onExportPdfSnapshot?: (() => void) | undefined;
  readonly onFitAll: () => void;
  readonly onFitSelection: () => void;
  readonly onTogglePenPreset: () => void;
  readonly plots: CoordinatePlotController;
  readonly readOnly: boolean;
  readonly selection: BoardSelectionController;
  readonly selectionInspectorOpen: boolean;
  readonly settingsOpen: boolean;
  readonly shortcutsOpen: boolean;
}

function isEditingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  );
}

export function useBoardKeyboardShortcuts({
  activeTool,
  clipboard,
  closeGeometry,
  closeInspector,
  closeSettings,
  closeShortcuts,
  exitLessonMode,
  lessonMode,
  documentController,
  drawing,
  geometryOpen,
  handwriting,
  handwrittenFunctionsEnabled,
  interaction,
  openShortcuts,
  onCreateHtmlWidget,
  onCancelHtmlWidgetPlacement,
  onExportPdfSnapshot,
  onFitAll,
  onFitSelection,
  onTogglePenPreset,
  plots,
  readOnly,
  selection,
  selectionInspectorOpen,
  settingsOpen,
  shortcutsOpen,
}: UseBoardKeyboardShortcutsOptions): void {
  const { redo, undo } = documentController;

  useEffect(() => {
    // Board history has priority over focused inputs, tool-specific handlers,
    // dialogs, and the browser's native text undo stack.
    const handleHistoryShortcut = (event: KeyboardEvent) => {
      if ((!event.ctrlKey && !event.metaKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key !== "z" && key !== "y") return;

      event.preventDefault();
      event.stopImmediatePropagation();
      if (key === "y" || event.shiftKey) redo();
      else undo();
    };

    const handleShortcut = (event: KeyboardEvent) => {
      const editing = isEditingTarget(event.target);
      if (event.key === "Escape" && shortcutsOpen) {
        event.preventDefault();
        closeShortcuts();
        return;
      }
      if (event.key === "Escape" && settingsOpen) {
        event.preventDefault();
        closeSettings();
        return;
      }
      if (event.key === "Escape" && geometryOpen) {
        event.preventDefault();
        closeGeometry();
        return;
      }
      if (event.key === "Escape" && selectionInspectorOpen) {
        event.preventDefault();
        closeInspector();
        return;
      }
      if (event.key === "Escape" && plots.editor !== null) return;
      if (event.key === "Escape" && lessonMode) {
        if (editing) return;
        event.preventDefault();
        exitLessonMode();
        return;
      }
      if (
        event.key === "Escape" &&
        selection.getState().interaction.kind !== "idle"
      ) {
        event.preventDefault();
        selection.cancel();
        interaction.activate(selectionToolId);
        return;
      }
      if (
        event.key === "Escape" &&
        (activeTool === handwrittenFunctionToolId ||
          handwriting.state.kind !== "idle")
      ) {
        event.preventDefault();
        interaction.activate(selectionToolId);
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        interaction.activate(selectionToolId);
        return;
      }

      const accelerator = event.ctrlKey || event.metaKey;
      if (accelerator && !event.altKey && !editing) {
        const key = event.key.toLowerCase();
        if (key === "c") {
          event.preventDefault();
          clipboard.copy();
          return;
        }
        if (key === "x") {
          event.preventDefault();
          clipboard.cut();
          return;
        }
        if (key === "v") return;
      }
      if (event.altKey || event.ctrlKey || event.metaKey || editing) return;

      const action = resolveBoardShortcut(event, { readOnly });
      if (action === "document.export-pdf") {
        if (
          onExportPdfSnapshot === undefined ||
          event.defaultPrevented ||
          event.isComposing ||
          event.target instanceof HTMLSelectElement ||
          (event.target instanceof Element &&
            event.target.closest('[role="dialog"]') !== null) ||
          settingsOpen ||
          shortcutsOpen ||
          geometryOpen ||
          plots.editor !== null
        )
          return;
        event.preventDefault();
        onExportPdfSnapshot();
        return;
      }
      if (action === "widget.html.create") {
        if (
          onCreateHtmlWidget === undefined ||
          event.defaultPrevented ||
          event.isComposing ||
          event.target instanceof HTMLSelectElement ||
          settingsOpen ||
          shortcutsOpen ||
          geometryOpen ||
          plots.editor !== null
        )
          return;
        event.preventDefault();
        onCreateHtmlWidget();
        return;
      }
      const strokeShortcut = strokeStyleShortcuts.find(
        ({ digit, style }) =>
          action === `stroke-style.${style}` ||
          (event.shiftKey && event.code === `Digit${digit}`),
      );
      // Shift+digit can produce punctuation (including "?" on some layouts).
      // Handle the physical chord before punctuation-based board shortcuts.
      if (strokeShortcut !== undefined) {
        if (
          action !== `stroke-style.${strokeShortcut.style}` ||
          event.defaultPrevented ||
          event.isComposing ||
          event.target instanceof HTMLSelectElement ||
          settingsOpen ||
          shortcutsOpen ||
          geometryOpen ||
          plots.editor !== null ||
          !isDrawingToolId(activeTool) ||
          activeTool === "drawing.text" ||
          drawing.styleFor(activeTool).stroke === null
        ) {
          return;
        }
        event.preventDefault();
        drawing.updateStyle(
          activeTool,
          strokeStyleSelectionPatch(strokeShortcut.style),
        );
        return;
      }

      const scaleFactor =
        event.repeat || readOnly
          ? null
          : event.key === "+" || event.key === "="
            ? 1.1
            : event.key === "-"
              ? 1 / 1.1
              : null;
      if (
        scaleFactor !== null &&
        selection.getState().interaction.kind === "idle" &&
        !selection.selectedLocked &&
        selection.transformBy(scaleFactor, 0)
      ) {
        event.preventDefault();
        return;
      }

      if (event.key === "?") {
        event.preventDefault();
        openShortcuts();
        return;
      }

      const arrowDelta = {
        ArrowDown: { x: 0, y: event.shiftKey ? 10 : 1 },
        ArrowLeft: { x: event.shiftKey ? -10 : -1, y: 0 },
        ArrowRight: { x: event.shiftKey ? 10 : 1, y: 0 },
        ArrowUp: { x: 0, y: event.shiftKey ? -10 : -1 },
      }[event.key];
      if (
        arrowDelta !== undefined &&
        selection.getState().selectedObjectIds.length > 0 &&
        selection.getState().interaction.kind === "idle" &&
        !selection.selectedLocked
      ) {
        event.preventDefault();
        selection.moveBy(arrowDelta);
        return;
      }
      if (
        (event.key === "Delete" || event.key === "Backspace") &&
        selection.getState().selectedObjectIds.length > 0 &&
        selection.getState().interaction.kind === "idle"
      ) {
        event.preventDefault();
        selection.remove();
        return;
      }

      if (action === null) return;

      if (action.startsWith("tool.") || action === "plot.create") {
        onCancelHtmlWidgetPlacement?.();
      }

      const drawingAction = drawingActionByShortcut[action];
      if (drawingAction !== undefined) {
        if (!drawingTools.some(({ id }) => id === drawingAction)) return;
        event.preventDefault();
        interaction.activate(drawingAction);
        return;
      }

      if (action.startsWith("color.")) {
        if (!isDrawingToolId(activeTool)) return;
        const index = Number(action.slice("color.".length)) - 1;
        const color = primaryStyleColor(index);
        if (color === null) return;
        event.preventDefault();
        drawing.updateStyle(
          activeTool,
          activeTool === "drawing.text" ? { fill: color } : { stroke: color },
        );
        return;
      }

      event.preventDefault();
      switch (action) {
        case "pen.preset.toggle":
          onTogglePenPreset();
          return;
        case "viewport.fit-all":
          onFitAll();
          return;
        case "viewport.fit-selection":
          onFitSelection();
          return;
        case "tool.pan":
          interaction.activate(navigationToolId);
          return;
        case "tool.select":
          interaction.activate(selectionToolId);
          return;
        case "tool.lasso":
          interaction.activate(lassoSelectionToolId);
          return;
        case "tool.eraser":
          interaction.activate(eraserToolId);
          return;
        case "tool.handwritten-function":
          if (handwrittenFunctionsEnabled && !readOnly) {
            interaction.activate(handwrittenFunctionToolId);
          }
          return;
        case "tool.laser":
          interaction.activate(laserToolId);
          return;
        case "tool.spotlight":
          interaction.activate(spotlightToolId);
          return;
        case "plot.create":
          plots.create();
          return;
        case "tool.pen":
        case "tool.smart-ink":
        case "tool.line":
        case "tool.rectangle":
        case "tool.ellipse":
        case "tool.polygon":
        case "tool.text":
        case "color.1":
        case "color.2":
        case "color.3":
        case "color.4":
        case "color.5":
          return;
      }
    };

    window.addEventListener("keydown", handleHistoryShortcut, true);
    window.addEventListener("keydown", handleShortcut);
    return () => {
      window.removeEventListener("keydown", handleHistoryShortcut, true);
      window.removeEventListener("keydown", handleShortcut);
    };
  }, [
    activeTool,
    clipboard,
    closeGeometry,
    closeInspector,
    closeSettings,
    closeShortcuts,
    exitLessonMode,
    lessonMode,
    drawing,
    geometryOpen,
    handwriting.state.kind,
    handwrittenFunctionsEnabled,
    interaction,
    openShortcuts,
    onCreateHtmlWidget,
    onCancelHtmlWidgetPlacement,
    onExportPdfSnapshot,
    onFitAll,
    onFitSelection,
    onTogglePenPreset,
    plots,
    readOnly,
    redo,
    selection,
    selectionInspectorOpen,
    settingsOpen,
    shortcutsOpen,
    undo,
  ]);
}
