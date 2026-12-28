import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";

import type { ObjectStyle, Vec2 } from "../../core/public";
import { eraserToolId } from "../../modules/eraser/public";
import {
  isDrawingToolId,
  type DrawingToolDefinition,
  type DrawingToolId,
} from "../../modules/drawing/public";
import {
  lassoSelectionTool,
  lassoSelectionToolId,
  isSelectionToolId,
  selectionTool,
  selectionToolId,
} from "../../modules/selection/public";
import type { VertexConstructionKind } from "../../modules/text-shape-placement/public";
import { ColorPalette } from "../ColorPalette";
import {
  shortcutLabel,
  shortcutLabelForTool,
} from "../board/shortcuts/board-shortcuts";
import { useTextEditorKeyboardSession } from "../board/text-editor-keyboard";
import { StrokeStylePalette } from "../StrokeStylePalette";
import { strokeStyleSelectionPatch } from "./stroke-style-presets";
import {
  availableFavoriteTools,
  maxFavoriteTools,
  penPresetMatchesStyle,
  type FavoriteToolId,
  type PenPresetSlot,
} from "./quick-tool-preferences";

const penPresetDescriptions = [
  "А (письмо)",
  "Б (акцент)",
  "В (пометки)",
] as const;

interface BoardToolDockProps {
  readonly activeStyle: ObjectStyle | null;
  readonly activeTool: string;
  readonly spotlightRadiusPx: number;
  readonly spotlightDimPercent: number;
  readonly onSpotlightRadiusChange: (radius: number) => void;
  readonly onSpotlightDimChange: (percent: number) => void;
  readonly canRedo: boolean;
  readonly canUndo: boolean;
  readonly drawingTools: readonly DrawingToolDefinition[];
  readonly favoriteTools: readonly FavoriteToolId[];
  readonly penPresets: readonly [ObjectStyle, ObjectStyle, ObjectStyle];
  readonly lastSelectedPenPreset: PenPresetSlot;
  readonly onToggleFavorite: (tool: FavoriteToolId) => void;
  readonly onApplyPenPreset: (slot: PenPresetSlot) => void;
  readonly onSavePenPreset: (slot: PenPresetSlot) => void;
  readonly stylusEraserEnabled: boolean;
  readonly onStylusEraserEnabledChange: (enabled: boolean) => void;
  readonly eraserDiameterPx: number;
  readonly geometryAvailable: boolean;
  readonly geometryOpen: boolean;
  readonly handwrittenFunctionsEnabled: boolean;
  readonly imageAccept: string;
  readonly imageAssetImportEnabled?: boolean | undefined;
  readonly imageUploading?: boolean | undefined;
  readonly onActivate: (tool: string) => void;
  readonly onCreatePlot: () => void;
  readonly onCreateHtmlWidget?: (() => void) | undefined;
  readonly onExportPdfSnapshot?: (() => void) | undefined;
  readonly onExportPngSnapshot?: (() => void) | undefined;
  readonly onExportSvgSnapshot?: (() => void) | undefined;
  readonly onEraserDiameterChange: (diameterPx: number) => void;
  readonly onGeometryToggle: () => void;
  readonly onImageFiles: (files: readonly File[]) => void;
  readonly onOpenSettings: () => void;
  readonly onEnterLessonMode: () => void;
  readonly lessonModeAvailable: boolean;
  readonly onRedo: () => void;
  readonly onStyleChange: (
    tool: DrawingToolId,
    patch: Partial<ObjectStyle>,
  ) => void;
  readonly onUndo: () => void;
  readonly readOnly: boolean;
  readonly selectedCount: number;
  readonly selectedLocked: boolean;
  readonly selectedStyle: ObjectStyle | undefined;
  readonly selectionInspectorOpen: boolean;
  readonly inspectorRequestRevision?: number;
  readonly selectionKey?: string;
  readonly onDeleteSelection: () => void;
  readonly canOpenSolid3D: boolean;
  readonly onOpenSolid3D: () => void;
  readonly onSelectionLockChange: (locked: boolean) => void;
  readonly onSelectionStyleChange: (patch: Partial<ObjectStyle>) => void;
  readonly onGeneratedFigureLabelsChange: (visible: boolean) => void;
  readonly onGeneratedFigureLabelsMove: (delta: Vec2) => void;
  readonly onVertexConstruction: (kind: VertexConstructionKind) => void;
  readonly canTransformSelection: boolean;
  readonly onSelectedTextCommit: (value: string) => void;
  readonly onTransformSelection: (
    scaleFactor: number,
    rotationDelta: number,
  ) => void;
  readonly selectedText: string | null;
  readonly generatedFigureLabelsVisible: boolean | null;
  readonly selectedVertexName: string | null;
  readonly vertexConstructions: readonly VertexConstructionKind[];
  readonly settingsOpen: boolean;
  readonly textDraft: string;
  readonly onTextDraftChange: (value: string) => void;
}

function ToolButton({
  active = false,
  expanded,
  disabled = false,
  hasPopup,
  icon,
  label,
  onClick,
}: {
  readonly active?: boolean;
  readonly expanded?: boolean;
  readonly disabled?: boolean;
  readonly hasPopup?: "menu";
  readonly icon: string;
  readonly label: string;
  readonly onClick: () => void;
}) {
  return (
    <button
      aria-label={label}
      aria-pressed={active}
      aria-expanded={expanded}
      aria-haspopup={hasPopup}
      className={active ? "dock-tool is-active" : "dock-tool"}
      disabled={disabled}
      onClick={onClick}
      title={label}
      type="button"
    >
      <span aria-hidden="true">{icon}</span>
    </button>
  );
}

type DockMenuId =
  "ai" | "drawing" | "export" | "favorites" | "math" | "media" | "selection";

function MenuItem({
  active = false,
  disabled = false,
  icon,
  label,
  onClick,
}: {
  readonly active?: boolean;
  readonly disabled?: boolean;
  readonly icon: string;
  readonly label: string;
  readonly onClick: () => void;
}) {
  return (
    <button
      aria-checked={active}
      className={active ? "dock-menu-item is-active" : "dock-menu-item"}
      disabled={disabled}
      onClick={onClick}
      role="menuitemradio"
      type="button"
    >
      <span aria-hidden="true">{icon}</span>
      <span>{label}</span>
    </button>
  );
}

function ActionMenuItem({
  icon,
  label,
  onClick,
}: {
  readonly icon: string;
  readonly label: string;
  readonly onClick: () => void;
}) {
  return (
    <button
      className="dock-menu-item"
      onClick={onClick}
      role="menuitem"
      type="button"
    >
      <span aria-hidden="true">{icon}</span>
      <span>{label}</span>
    </button>
  );
}

function StyleControls({
  allowFill,
  onChange,
  style,
}: {
  readonly allowFill: boolean;
  readonly onChange: (patch: Partial<ObjectStyle>) => void;
  readonly style: ObjectStyle;
}) {
  return (
    <div className="dock-style-controls">
      <ColorPalette
        label="Цвет"
        onChange={(stroke) => onChange({ stroke })}
        value={style.stroke ?? "#1c2a33"}
      />
      {allowFill ? (
        <ColorPalette
          allowNone
          label="Заливка"
          onChange={(fill) => onChange({ fill })}
          value={style.fill}
        />
      ) : null}
      {style.stroke !== null ? (
        <StrokeStylePalette
          onChange={(strokeStyle) =>
            onChange(strokeStyleSelectionPatch(strokeStyle))
          }
          value={style.strokeStyle ?? "thin"}
        />
      ) : null}
      <label className="dock-number-control">
        <span>Толщина</span>
        <input
          aria-label="Толщина инструмента"
          max="64"
          min="0"
          onChange={(event) => {
            const strokeWidth = event.currentTarget.valueAsNumber;
            if (
              !Number.isFinite(strokeWidth) ||
              strokeWidth < 0 ||
              strokeWidth > 64
            ) {
              return;
            }
            onChange({ strokeWidth });
          }}
          step="0.5"
          type="number"
          value={style.strokeWidth}
        />
      </label>
      <label className="dock-range-control">
        <span>Прозрачность</span>
        <input
          aria-label="Прозрачность инструмента"
          max="1"
          min="0"
          onChange={(event) =>
            onChange({ opacity: event.currentTarget.valueAsNumber })
          }
          step="0.05"
          type="range"
          value={style.opacity}
        />
      </label>
    </div>
  );
}

function TextTypographyControls({
  onChange,
  style,
}: {
  readonly onChange: (patch: Partial<ObjectStyle>) => void;
  readonly style: ObjectStyle;
}) {
  return (
    <div
      aria-label="Типографика текста"
      className="dock-text-typography"
      role="group"
    >
      <label>
        <span>Размер, px</span>
        <input
          aria-label="Размер шрифта"
          max="96"
          min="8"
          onChange={(event) => {
            const fontSize = event.currentTarget.valueAsNumber;
            if (Number.isFinite(fontSize) && fontSize >= 8 && fontSize <= 96)
              onChange({ fontSize });
          }}
          step="1"
          type="number"
          value={style.fontSize ?? 22}
        />
      </label>
      <label>
        <span>Шрифт</span>
        <select
          aria-label="Семейство шрифта"
          onChange={(event) => {
            const fontFamily = event.currentTarget.value;
            if (
              fontFamily === "sans" ||
              fontFamily === "serif" ||
              fontFamily === "mono"
            )
              onChange({ fontFamily });
          }}
          value={style.fontFamily ?? "sans"}
        >
          <option value="sans">Без засечек</option>
          <option value="serif">С засечками</option>
          <option value="mono">Моноширинный</option>
        </select>
      </label>
      <label>
        <span>Интервал строк</span>
        <input
          aria-label="Межстрочный интервал"
          max="2.5"
          min="0.8"
          onChange={(event) => {
            const lineHeight = event.currentTarget.valueAsNumber;
            if (
              Number.isFinite(lineHeight) &&
              lineHeight >= 0.8 &&
              lineHeight <= 2.5
            )
              onChange({ lineHeight });
          }}
          step="0.05"
          type="number"
          value={style.lineHeight ?? 1.35}
        />
      </label>
      <div
        className="dock-text-emphasis"
        role="group"
        aria-label="Начертание текста"
      >
        <button
          aria-label="Полужирный текст"
          aria-pressed={style.fontWeight === "bold"}
          onClick={() =>
            onChange({
              fontWeight: style.fontWeight === "bold" ? "normal" : "bold",
            })
          }
          type="button"
        >
          <strong>Ж</strong>
        </button>
        <button
          aria-label="Курсивный текст"
          aria-pressed={style.fontStyle === "italic"}
          onClick={() =>
            onChange({
              fontStyle: style.fontStyle === "italic" ? "normal" : "italic",
            })
          }
          type="button"
        >
          <em>К</em>
        </button>
      </div>
    </div>
  );
}

function SelectedTextEditor({
  onCommit,
  value,
}: {
  readonly onCommit: (value: string) => void;
  readonly value: string;
}) {
  const keyboard = useTextEditorKeyboardSession({
    onCancel: (target) => {
      target.value = value;
    },
    onCommit,
  });

  return (
    <textarea
      aria-label="Редактор выбранного текста"
      defaultValue={value}
      key={value}
      maxLength={100_000}
      onBlur={keyboard.onBlur}
      onCompositionEnd={keyboard.onCompositionEnd}
      onCompositionStart={keyboard.onCompositionStart}
      onFocus={keyboard.onFocus}
      onKeyDown={keyboard.onKeyDown}
      rows={2}
    />
  );
}

const dockPopupIdleMs = 2_000;
const dockCollapseIdleMs = 3_000;

/** One inactivity contract for transient dock menus and tool settings. */
function ToolSettingsVisibility({
  children,
  className = "dock-primary-settings",
  label = "Первичные настройки инструмента",
  onDismiss,
  role,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly label?: string;
  readonly onDismiss?: () => void;
  readonly role?: "menu";
}) {
  const [visible, setVisible] = useState(true);
  const timeoutRef = useRef<number | null>(null);
  const pointerDownRef = useRef(false);
  const onDismissRef = useRef(onDismiss);

  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  const clearDismiss = useCallback(() => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);
  const scheduleDismiss = useCallback(() => {
    clearDismiss();
    if (pointerDownRef.current) return;
    timeoutRef.current = window.setTimeout(() => {
      timeoutRef.current = null;
      setVisible(false);
      onDismissRef.current?.();
    }, dockPopupIdleMs);
  }, [clearDismiss]);
  const suspendDismiss = () => {
    pointerDownRef.current = true;
    clearDismiss();
  };
  const resumeDismiss = useCallback(() => {
    if (!pointerDownRef.current) return;
    pointerDownRef.current = false;
    scheduleDismiss();
  }, [scheduleDismiss]);

  useEffect(() => {
    scheduleDismiss();
    // Slider drags can end outside the floating panel.
    window.addEventListener("pointerup", resumeDismiss);
    window.addEventListener("pointercancel", resumeDismiss);
    return () => {
      clearDismiss();
      window.removeEventListener("pointerup", resumeDismiss);
      window.removeEventListener("pointercancel", resumeDismiss);
    };
  }, [clearDismiss, resumeDismiss, scheduleDismiss]);

  return visible ? (
    <section
      aria-label={label}
      className={className}
      onChangeCapture={scheduleDismiss}
      onFocusCapture={scheduleDismiss}
      onInputCapture={scheduleDismiss}
      onKeyDownCapture={scheduleDismiss}
      onPointerCancelCapture={resumeDismiss}
      onPointerDownCapture={suspendDismiss}
      onPointerMoveCapture={scheduleDismiss}
      onPointerUpCapture={resumeDismiss}
      onWheelCapture={scheduleDismiss}
      role={role}
    >
      {children}
    </section>
  ) : null;
}

export function BoardToolDock(props: BoardToolDockProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const dockToggleRef = useRef<HTMLButtonElement>(null);
  const collapseTimeoutRef = useRef<number | null>(null);
  const pointerDownRef = useRef(false);
  const hoveringMouseRef = useRef(false);
  const collapseAfterPointerReleaseRef = useRef(false);
  const [dockExpanded, setDockExpanded] = useState(false);
  const menuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [openMenu, setOpenMenu] = useState<DockMenuId | null>(null);
  const [settingsRevision, setSettingsRevision] = useState(0);
  const inspectorRequest = props.inspectorRequestRevision ?? 0;
  const [handledInspectorRequest, setHandledInspectorRequest] =
    useState(inspectorRequest);
  // Remember which underlying panel was displaced by a timed-out menu.
  // Changes of tool or selection naturally start a fresh popup lifetime.
  const [suppressedFallbackKey, setSuppressedFallbackKey] = useState<
    string | null
  >(null);
  const fallbackKey =
    props.selectionInspectorOpen && props.selectedStyle !== undefined
      ? `selection:${props.selectionKey ?? props.selectedCount}`
      : props.activeTool;
  const suppressFallback = suppressedFallbackKey === fallbackKey;
  const hideFallback = !dockExpanded || suppressFallback;
  // Explicit canvas settings requests must reveal the dock without hover.
  // An ordinary text insertion or selection does not request this expansion.
  if (handledInspectorRequest !== inspectorRequest) {
    setHandledInspectorRequest(inspectorRequest);
    if (props.selectionInspectorOpen) {
      setDockExpanded(true);
      setOpenMenu(null);
      setSuppressedFallbackKey(null);
      setSettingsRevision((revision) => revision + 1);
    }
  }
  const activeDrawingTool = isDrawingToolId(props.activeTool)
    ? props.activeTool
    : null;
  const clearCollapseTimer = useCallback(() => {
    if (collapseTimeoutRef.current !== null) {
      window.clearTimeout(collapseTimeoutRef.current);
      collapseTimeoutRef.current = null;
    }
  }, []);

  const collapseDock = useCallback(() => {
    clearCollapseTimer();
    pointerDownRef.current = false;
    collapseAfterPointerReleaseRef.current = false;
    setOpenMenu(null);
    setDockExpanded(false);
  }, [clearCollapseTimer]);

  const scheduleCollapse = useCallback(() => {
    clearCollapseTimer();
    // Mouse-hovered tools stay open until the pointer actually leaves the dock.
    if (pointerDownRef.current || hoveringMouseRef.current) return;
    collapseTimeoutRef.current = window.setTimeout(() => {
      collapseTimeoutRef.current = null;
      // Never interrupt text entry or a slider controlled with the keyboard.
      const focused = document.activeElement;
      if (
        focused instanceof HTMLElement &&
        rootRef.current?.contains(focused) &&
        focused.matches("input, textarea, select, [contenteditable='true']")
      ) {
        return;
      }
      setOpenMenu(null);
      setDockExpanded(false);
    }, dockCollapseIdleMs);
  }, [clearCollapseTimer]);

  const expandDock = useCallback(() => {
    setDockExpanded(true);
    scheduleCollapse();
  }, [scheduleCollapse]);

  useEffect(() => {
    if (dockExpanded) scheduleCollapse();
  }, [dockExpanded, inspectorRequest, scheduleCollapse]);

  useEffect(() => {
    const releasePointer = () => {
      if (!pointerDownRef.current) return;
      pointerDownRef.current = false;
      if (collapseAfterPointerReleaseRef.current) {
        collapseDock();
      } else {
        scheduleCollapse();
      }
    };
    window.addEventListener("pointerup", releasePointer);
    window.addEventListener("pointercancel", releasePointer);
    return () => {
      clearCollapseTimer();
      window.removeEventListener("pointerup", releasePointer);
      window.removeEventListener("pointercancel", releasePointer);
    };
  }, [clearCollapseTimer, collapseDock, scheduleCollapse]);

  const handleKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" && openMenu === null) {
      event.preventDefault();
      collapseDock();
      dockToggleRef.current?.focus();
      return;
    }
    if (
      ![
        "ArrowUp",
        "ArrowDown",
        "ArrowLeft",
        "ArrowRight",
        "Home",
        "End",
      ].includes(event.key)
    )
      return;
    const buttons = [
      ...(toolbarRef.current?.querySelectorAll<HTMLButtonElement>(
        "button:not(:disabled)",
      ) ?? []),
    ];
    if (buttons.length === 0) return;
    event.preventDefault();
    const current = Math.max(
      0,
      buttons.indexOf(document.activeElement as HTMLButtonElement),
    );
    // Preserve the previous horizontal keys as aliases for existing workflows.
    const forward = event.key === "ArrowDown" || event.key === "ArrowRight";
    const index =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? buttons.length - 1
          : (current + (forward ? 1 : -1) + buttons.length) % buttons.length;
    buttons[index]?.focus();
  };
  const imageChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.currentTarget.files ?? [])];
    if (files.length > 0) props.onImageFiles(files);
    event.currentTarget.value = "";
  };
  const allowFill =
    activeDrawingTool === "drawing.rectangle" ||
    activeDrawingTool === "drawing.ellipse" ||
    activeDrawingTool === "drawing.polygon";

  useEffect(() => {
    if (openMenu === null) return;
    const closeFromOutside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !rootRef.current?.contains(event.target)
      ) {
        setOpenMenu(null);
      }
    };
    const closeFromEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setOpenMenu(null);
      menuTriggerRef.current?.focus();
    };
    window.addEventListener("pointerdown", closeFromOutside);
    window.addEventListener("keydown", closeFromEscape, true);
    return () => {
      window.removeEventListener("pointerdown", closeFromOutside);
      window.removeEventListener("keydown", closeFromEscape, true);
    };
  }, [openMenu]);

  const dismissMenu = () => {
    setOpenMenu(null);
    setSuppressedFallbackKey(fallbackKey);
  };
  const toggleMenu = (menu: DockMenuId) => {
    setSuppressedFallbackKey(null);
    const trigger = document.activeElement;
    menuTriggerRef.current =
      trigger instanceof HTMLButtonElement ? trigger : null;
    setOpenMenu((current) => (current === menu ? null : menu));
  };
  const chooseTool = (tool: string) => {
    setSuppressedFallbackKey(null);
    if (tool === props.activeTool) {
      setSettingsRevision((current) => current + 1);
    }
    if (props.geometryOpen) props.onGeometryToggle();
    props.onActivate(tool);
    setOpenMenu(null);
  };
  const tool = (id: DrawingToolId) =>
    props.drawingTools.find((candidate) => candidate.id === id);
  const drawingActive = [
    "drawing.pen",
    "drawing.line",
    "drawing.text",
    eraserToolId,
  ].includes(props.activeTool);
  const aiActive =
    props.activeTool === "drawing.smart-ink" ||
    props.activeTool === "math.handwritten-function" ||
    props.geometryOpen;
  const exportAvailable =
    props.onExportPdfSnapshot !== undefined ||
    props.onExportPngSnapshot !== undefined ||
    props.onExportSvgSnapshot !== undefined;

  const drawingMenuItems = [
    tool("drawing.pen"),
    tool("drawing.line"),
    tool("drawing.text"),
  ].filter((item): item is DrawingToolDefinition => item !== undefined);

  return (
    <div
      className="board-tool-dock-shell"
      onPointerEnter={(event) => {
        if (event.pointerType !== "mouse") return;
        hoveringMouseRef.current = true;
        collapseAfterPointerReleaseRef.current = false;
        expandDock();
      }}
      onPointerLeave={(event) => {
        if (event.pointerType !== "mouse") return;
        hoveringMouseRef.current = false;
        if (pointerDownRef.current) {
          // Finish a drag even if it releases beyond the toolbar boundary.
          collapseAfterPointerReleaseRef.current = true;
        } else {
          collapseDock();
        }
      }}
      onBlurCapture={() => {
        if (dockExpanded) scheduleCollapse();
      }}
      onClickCapture={() => {
        if (dockExpanded) scheduleCollapse();
      }}
      onFocusCapture={() => {
        if (dockExpanded) scheduleCollapse();
      }}
      onInputCapture={() => {
        if (dockExpanded) scheduleCollapse();
      }}
      onKeyDownCapture={() => {
        if (dockExpanded) scheduleCollapse();
      }}
      onPointerDownCapture={() => {
        pointerDownRef.current = true;
        clearCollapseTimer();
      }}
      onPointerMoveCapture={() => {
        if (dockExpanded) scheduleCollapse();
      }}
      onWheelCapture={() => {
        if (dockExpanded) scheduleCollapse();
      }}
      ref={rootRef}
    >
      {dockExpanded && openMenu === "export" ? (
        <ToolSettingsVisibility
          className="dock-menu"
          key="menu:export"
          label="Форматы экспорта"
          onDismiss={dismissMenu}
          role="menu"
        >
          {props.onExportPngSnapshot === undefined ? null : (
            <ActionMenuItem
              icon="▧"
              label="PNG — изображение"
              onClick={() => {
                props.onExportPngSnapshot?.();
                setOpenMenu(null);
              }}
            />
          )}
          {props.onExportPdfSnapshot === undefined ? null : (
            <ActionMenuItem
              icon="▤"
              label="PDF — документ"
              onClick={() => {
                props.onExportPdfSnapshot?.();
                setOpenMenu(null);
              }}
            />
          )}
          {props.onExportSvgSnapshot === undefined ? null : (
            <ActionMenuItem
              icon="◇"
              label="SVG — вектор"
              onClick={() => {
                props.onExportSvgSnapshot?.();
                setOpenMenu(null);
              }}
            />
          )}
        </ToolSettingsVisibility>
      ) : dockExpanded && openMenu === "favorites" ? (
        <ToolSettingsVisibility
          className="dock-menu"
          key="menu:favorites"
          label="Меню избранных инструментов"
          onDismiss={dismissMenu}
          role="menu"
        >
          <p className="dock-menu-hint">
            Закрепите до {maxFavoriteTools} инструментов — выбор сохранится на
            этом устройстве.
          </p>
          {availableFavoriteTools.map((item) => {
            const checked = props.favoriteTools.includes(item.id);
            return (
              <button
                aria-checked={checked}
                className={
                  checked ? "dock-menu-item is-active" : "dock-menu-item"
                }
                disabled={
                  !checked && props.favoriteTools.length >= maxFavoriteTools
                }
                key={item.id}
                onClick={() => props.onToggleFavorite(item.id)}
                role="menuitemcheckbox"
                type="button"
              >
                <span aria-hidden="true">{checked ? "★" : "☆"}</span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </ToolSettingsVisibility>
      ) : dockExpanded && openMenu === "selection" ? (
        <ToolSettingsVisibility
          className="dock-menu"
          key="menu:selection"
          label="Меню выделения"
          onDismiss={dismissMenu}
          role="menu"
        >
          <MenuItem
            active={props.activeTool === selectionToolId}
            icon={selectionTool.icon}
            label={`${selectionTool.label} (${shortcutLabelForTool(selectionToolId)})`}
            onClick={() => chooseTool(selectionToolId)}
          />
          <MenuItem
            active={props.activeTool === lassoSelectionToolId}
            icon={lassoSelectionTool.icon}
            label={`${lassoSelectionTool.label} (${shortcutLabelForTool(lassoSelectionToolId)})`}
            onClick={() => chooseTool(lassoSelectionToolId)}
          />
        </ToolSettingsVisibility>
      ) : dockExpanded && openMenu === "drawing" ? (
        <ToolSettingsVisibility
          className="dock-menu"
          key="menu:drawing"
          label="Меню рисования"
          onDismiss={dismissMenu}
          role="menu"
        >
          {drawingMenuItems.map((item) => (
            <MenuItem
              active={props.activeTool === item.id}
              disabled={props.readOnly}
              icon={item.icon}
              key={item.id}
              label={`${item.label} (${shortcutLabelForTool(item.id)})`}
              onClick={() => chooseTool(item.id)}
            />
          ))}
          <MenuItem
            active={props.activeTool === eraserToolId}
            disabled={props.readOnly}
            icon="⌫"
            label={`Ластик (${shortcutLabelForTool(eraserToolId)})`}
            onClick={() => chooseTool(eraserToolId)}
          />
        </ToolSettingsVisibility>
      ) : dockExpanded && openMenu === "math" ? (
        <ToolSettingsVisibility
          className="dock-menu"
          key="menu:math"
          label="Меню математики"
          onDismiss={dismissMenu}
          role="menu"
        >
          <MenuItem
            disabled={props.readOnly}
            icon="📈"
            label={`Координатная плоскость (${shortcutLabel("plot.create")})`}
            onClick={() => {
              props.onCreatePlot();
              setOpenMenu(null);
            }}
          />
        </ToolSettingsVisibility>
      ) : dockExpanded && openMenu === "ai" ? (
        <ToolSettingsVisibility
          className="dock-menu"
          key="menu:ai"
          label="Меню ИИ"
          onDismiss={dismissMenu}
          role="menu"
        >
          {tool("drawing.smart-ink") === undefined ? null : (
            <MenuItem
              active={props.activeTool === "drawing.smart-ink"}
              disabled={props.readOnly}
              icon="✦"
              label={`Smart Ink (${shortcutLabel("tool.smart-ink")})`}
              onClick={() => chooseTool("drawing.smart-ink")}
            />
          )}
          {props.handwrittenFunctionsEnabled ? (
            <MenuItem
              active={props.activeTool === "math.handwritten-function"}
              disabled={props.readOnly}
              icon="ƒ"
              label={`Рукописная функция (${shortcutLabel("tool.handwritten-function")})`}
              onClick={() => chooseTool("math.handwritten-function")}
            />
          ) : null}
          {props.geometryAvailable ? (
            <MenuItem
              active={props.geometryOpen}
              icon="✧"
              label="Построение по тексту"
              onClick={() => {
                props.onGeometryToggle();
                setOpenMenu(null);
              }}
            />
          ) : null}
        </ToolSettingsVisibility>
      ) : dockExpanded && openMenu === "media" ? (
        <ToolSettingsVisibility
          className="dock-menu"
          key="menu:media"
          label="Меню медиа"
          onDismiss={dismissMenu}
          role="menu"
        >
          <label
            className={
              props.readOnly || props.imageUploading
                ? "dock-menu-file is-disabled"
                : "dock-menu-file"
            }
          >
            <span aria-hidden="true">▧</span>
            <span>Изображение или GIF</span>
            <input
              accept={props.imageAccept}
              aria-label="Вставить изображения"
              disabled={props.readOnly || props.imageUploading}
              multiple
              onChange={(event) => {
                imageChange(event);
                setOpenMenu(null);
              }}
              type="file"
            />
          </label>
          {props.onCreateHtmlWidget === undefined || props.readOnly ? null : (
            <ActionMenuItem
              icon="</>"
              label={`HTML-виджет / SVG (${shortcutLabel("widget.html.create")})`}
              onClick={() => {
                props.onCreateHtmlWidget?.();
                setOpenMenu(null);
              }}
            />
          )}
          <p className="dock-menu-hint">
            {props.imageUploading
              ? "Загружаем изображения…"
              : props.imageAssetImportEnabled
                ? "PNG, JPEG и GIF до 32 МБ — в хранилище доски; SVG до 8 МБ — локально."
                : "PNG, JPEG, SVG и анимированные GIF до 8 МБ."}
          </p>
        </ToolSettingsVisibility>
      ) : hideFallback ? null : props.selectionInspectorOpen &&
        props.selectedStyle !== undefined ? (
        <ToolSettingsVisibility
          className="dock-primary-settings dock-primary-settings--selection"
          key={`selection:${props.selectionKey ?? props.selectedCount}:${settingsRevision}`}
          label="Первичные настройки выделения"
        >
          <div className="dock-primary-heading">
            <strong>Выделено: {props.selectedCount}</strong>
            <div>
              <button
                onClick={() =>
                  props.onSelectionLockChange(!props.selectedLocked)
                }
                type="button"
              >
                {props.selectedLocked ? "Разблокировать" : "Заблокировать"}
              </button>
              <button onClick={props.onDeleteSelection} type="button">
                Удалить
              </button>
            </div>
            {props.canOpenSolid3D ? (
              <button
                className="dock-solid-3d-action"
                onClick={props.onOpenSolid3D}
                type="button"
              >
                Открыть в 3D
              </button>
            ) : null}
          </div>
          {props.generatedFigureLabelsVisible === null ? null : (
            <div className="dock-generated-label-controls">
              <label className="dock-check-control">
                <input
                  checked={props.generatedFigureLabelsVisible}
                  onChange={(event) =>
                    props.onGeneratedFigureLabelsChange(
                      event.currentTarget.checked,
                    )
                  }
                  type="checkbox"
                />
                <span>Автоматически называть вершины</span>
              </label>
              <div aria-label="Положение названий вершин" role="group">
                <span>Сдвиг подписей</span>
                <button
                  aria-label="Сдвинуть названия вершин влево"
                  onClick={() =>
                    props.onGeneratedFigureLabelsMove({ x: -6, y: 0 })
                  }
                  type="button"
                >
                  ←
                </button>
                <button
                  aria-label="Сдвинуть названия вершин вверх"
                  onClick={() =>
                    props.onGeneratedFigureLabelsMove({ x: 0, y: -6 })
                  }
                  type="button"
                >
                  ↑
                </button>
                <button
                  aria-label="Сдвинуть названия вершин вниз"
                  onClick={() =>
                    props.onGeneratedFigureLabelsMove({ x: 0, y: 6 })
                  }
                  type="button"
                >
                  ↓
                </button>
                <button
                  aria-label="Сдвинуть названия вершин вправо"
                  onClick={() =>
                    props.onGeneratedFigureLabelsMove({ x: 6, y: 0 })
                  }
                  type="button"
                >
                  →
                </button>
              </div>
            </div>
          )}
          {props.selectedVertexName === null ||
          props.vertexConstructions.length === 0 ? null : (
            <div
              aria-label={`Построения из вершины ${props.selectedVertexName}`}
              className="dock-vertex-actions"
              role="group"
            >
              <strong>Из вершины {props.selectedVertexName}</strong>
              <div>
                {props.vertexConstructions.map((kind) => (
                  <button
                    key={kind}
                    onClick={() => props.onVertexConstruction(kind)}
                    type="button"
                  >
                    {kind === "altitude"
                      ? "Высота"
                      : kind === "median"
                        ? "Медиана"
                        : "Биссектриса"}
                  </button>
                ))}
              </div>
            </div>
          )}
          {props.selectedText === null ? null : (
            <label className="dock-text-control">
              <span>Текст или формула</span>
              <SelectedTextEditor
                onCommit={props.onSelectedTextCommit}
                value={props.selectedText}
              />
            </label>
          )}
          {props.selectedText === null ? null : (
            <TextTypographyControls
              onChange={props.onSelectionStyleChange}
              style={props.selectedStyle}
            />
          )}
          {props.canTransformSelection ? (
            <div className="dock-transform-actions">
              <button
                aria-label="Уменьшить выделение на 10%"
                onClick={() => props.onTransformSelection(0.9, 0)}
                type="button"
              >
                −10%
              </button>
              <button
                aria-label="Увеличить выделение на 10%"
                onClick={() => props.onTransformSelection(1.1, 0)}
                type="button"
              >
                +10%
              </button>
              <button
                aria-label="Повернуть выделение против часовой стрелки на 15 градусов"
                onClick={() => props.onTransformSelection(1, -15)}
                type="button"
              >
                ↺ 15°
              </button>
              <button
                aria-label="Повернуть выделение на 15 градусов"
                onClick={() => props.onTransformSelection(1, 15)}
                type="button"
              >
                ↻ 15°
              </button>
            </div>
          ) : null}
          <StyleControls
            allowFill
            onChange={props.onSelectionStyleChange}
            style={props.selectedStyle}
          />
        </ToolSettingsVisibility>
      ) : props.activeTool === "presentation.laser" ? (
        <ToolSettingsVisibility
          className="dock-primary-settings"
          key={`laser:${settingsRevision}`}
          label="Настройки лазерной указки"
        >
          <div className="dock-primary-heading">
            <strong>Лазерная указка</strong>
          </div>
          <button
            onClick={() => chooseTool("presentation.spotlight")}
            type="button"
          >
            Включить фонарь (Shift+K)
          </button>
        </ToolSettingsVisibility>
      ) : props.activeTool === "presentation.spotlight" ? (
        <ToolSettingsVisibility
          className="dock-primary-settings"
          key={`spotlight:${settingsRevision}`}
          label="Настройки фонаря"
        >
          <div className="dock-primary-heading">
            <strong>Фонарь</strong>
          </div>
          <label className="dock-range-control">
            <span>Диаметр света · {props.spotlightRadiusPx * 2} px</span>
            <input
              aria-label="Диаметр фонаря"
              max="320"
              min="60"
              onChange={(event) =>
                props.onSpotlightRadiusChange(event.currentTarget.valueAsNumber)
              }
              step="10"
              type="range"
              value={props.spotlightRadiusPx}
            />
          </label>
          <label className="dock-range-control">
            <span>Затемнение · {props.spotlightDimPercent}%</span>
            <input
              aria-label="Затемнение фонаря"
              max="90"
              min="30"
              onChange={(event) =>
                props.onSpotlightDimChange(event.currentTarget.valueAsNumber)
              }
              step="5"
              type="range"
              value={props.spotlightDimPercent}
            />
          </label>
        </ToolSettingsVisibility>
      ) : props.activeTool === eraserToolId ? (
        <ToolSettingsVisibility
          className="dock-primary-settings"
          key={`eraser:${settingsRevision}`}
          label="Первичные настройки ластика"
        >
          <div className="dock-primary-heading">
            <strong>Ластик</strong>
          </div>
          <label className="dock-range-control">
            <span>Размер · {props.eraserDiameterPx} px</span>
            <input
              aria-label="Размер ластика"
              max="96"
              min="8"
              onChange={(event) =>
                props.onEraserDiameterChange(event.currentTarget.valueAsNumber)
              }
              step="4"
              type="range"
              value={props.eraserDiameterPx}
            />
          </label>
        </ToolSettingsVisibility>
      ) : activeDrawingTool !== null && props.activeStyle !== null ? (
        <ToolSettingsVisibility
          key={`${activeDrawingTool}:${settingsRevision}`}
        >
          <div className="dock-primary-heading">
            <strong>
              {props.drawingTools.find(({ id }) => id === activeDrawingTool)
                ?.label ?? "Инструмент"}
            </strong>
          </div>
          {activeDrawingTool === "drawing.text" ? (
            <label className="dock-text-control">
              <span>Текст</span>
              <input
                aria-label="Содержимое текста"
                maxLength={100_000}
                onChange={(event) =>
                  props.onTextDraftChange(event.currentTarget.value)
                }
                value={props.textDraft}
              />
            </label>
          ) : null}
          {activeDrawingTool === "drawing.text" ? (
            <TextTypographyControls
              onChange={(patch) =>
                props.onStyleChange(activeDrawingTool, patch)
              }
              style={props.activeStyle}
            />
          ) : null}
          <StyleControls
            allowFill={allowFill}
            onChange={(patch) => props.onStyleChange(activeDrawingTool, patch)}
            style={props.activeStyle}
          />
          {activeDrawingTool === "drawing.pen" && !props.readOnly ? (
            <div
              className="dock-preset-save-controls"
              role="group"
              aria-label="Сохранить текущий стиль пера"
            >
              <span>Сохранить как</span>
              <button onClick={() => props.onSavePenPreset(0)} type="button">
                Стиль А
              </button>
              <button onClick={() => props.onSavePenPreset(1)} type="button">
                Стиль Б
              </button>
              <button onClick={() => props.onSavePenPreset(2)} type="button">
                Стиль В
              </button>
            </div>
          ) : null}
          {activeDrawingTool === "drawing.pen" && !props.readOnly ? (
            <label className="dock-check-control">
              <input
                aria-label="Кнопка стилуса временно включает ластик"
                checked={props.stylusEraserEnabled}
                onChange={(event) =>
                  props.onStylusEraserEnabledChange(event.currentTarget.checked)
                }
                type="checkbox"
              />
              <span>Ластик кнопкой стилуса</span>
            </label>
          ) : null}
        </ToolSettingsVisibility>
      ) : null}
      <button
        aria-controls="board-tool-dock-toolbar"
        aria-expanded={dockExpanded}
        aria-label={
          dockExpanded ? "Свернуть инструменты" : "Развернуть инструменты"
        }
        className="board-tool-dock-toggle"
        onClick={(event) => {
          // Mouse interaction is hover-driven; keep keyboard/touch toggling.
          if (event.detail > 0 && hoveringMouseRef.current) return;
          if (dockExpanded) collapseDock();
          else expandDock();
        }}
        ref={dockToggleRef}
        title={dockExpanded ? "Свернуть инструменты" : "Инструменты доски"}
        type="button"
      >
        <span aria-hidden="true">☷</span>
      </button>
      <div
        id="board-tool-dock-toolbar"
        aria-label="Инструменты доски"
        aria-orientation="vertical"
        className="board-tool-dock"
        hidden={!dockExpanded}
        inert={!dockExpanded}
        onKeyDown={handleKeys}
        ref={toolbarRef}
        role="toolbar"
      >
        <div className="dock-fixed-group">
          <ToolButton
            disabled={!props.canUndo}
            icon="↶"
            label="Отменить (Ctrl+Z)"
            onClick={props.onUndo}
          />
          <ToolButton
            disabled={!props.canRedo}
            icon="↷"
            label="Повторить (Ctrl+Shift+Z)"
            onClick={props.onRedo}
          />
        </div>
        <span aria-hidden="true" className="dock-divider" />
        <div className="dock-scroll-group">
          <ToolButton
            active={props.activeTool === "navigation.pan"}
            icon="✋"
            label={`Перемещение (${shortcutLabel("tool.pan")})`}
            onClick={() => props.onActivate("navigation.pan")}
          />
          <ToolButton
            active={isSelectionToolId(props.activeTool)}
            expanded={openMenu === "selection"}
            hasPopup="menu"
            icon="⌖"
            label="Выделение"
            onClick={() => toggleMenu("selection")}
          />
          <span aria-hidden="true" className="dock-divider" />
          {props.favoriteTools.map((id) => {
            const favorite = availableFavoriteTools.find(
              (item) => item.id === id,
            );
            if (favorite === undefined) return null;
            return (
              <ToolButton
                active={props.activeTool === id}
                disabled={props.readOnly && favorite.requiresWrite}
                icon={favorite.icon}
                key={id}
                label={`Избранное: ${favorite.label} (${shortcutLabelForTool(id)})`}
                onClick={() => chooseTool(id)}
              />
            );
          })}
          <ToolButton
            expanded={openMenu === "favorites"}
            hasPopup="menu"
            icon="☆"
            label="Избранное"
            onClick={() => toggleMenu("favorites")}
          />
          <span aria-hidden="true" className="dock-divider" />
          <ToolButton
            active={drawingActive}
            disabled={props.readOnly}
            expanded={openMenu === "drawing"}
            hasPopup="menu"
            icon="✎"
            label="Рисование"
            onClick={() => toggleMenu("drawing")}
          />
          <ToolButton
            expanded={openMenu === "math"}
            hasPopup="menu"
            icon="∑"
            label="Математика"
            onClick={() => toggleMenu("math")}
          />
          <ToolButton
            active={aiActive}
            expanded={openMenu === "ai"}
            hasPopup="menu"
            icon="✦"
            label="ИИ-инструменты"
            onClick={() => toggleMenu("ai")}
          />
          <ToolButton
            expanded={openMenu === "media"}
            hasPopup="menu"
            icon="▧"
            label="Медиа"
            onClick={() => toggleMenu("media")}
          />
          <ToolButton
            active={
              props.activeTool === "presentation.laser" ||
              props.activeTool === "presentation.spotlight"
            }
            icon={props.activeTool === "presentation.spotlight" ? "◉" : "●"}
            label={
              props.activeTool === "presentation.spotlight"
                ? `Фонарь (${shortcutLabel("tool.spotlight")})`
                : `Лазерная указка (${shortcutLabel("tool.laser")})`
            }
            onClick={() =>
              chooseTool(
                props.activeTool === "presentation.laser"
                  ? "presentation.spotlight"
                  : "presentation.laser",
              )
            }
          />
          <span aria-hidden="true" className="dock-divider" />
          {([0, 1, 2] as const).map((slot) => {
            const preset = props.penPresets[slot];
            const active =
              props.activeTool === "drawing.pen" &&
              props.activeStyle !== null &&
              penPresetMatchesStyle(preset, props.activeStyle);
            return (
              <button
                aria-label={`Применить стиль пера ${slot === 0 ? "А" : slot === 1 ? "Б" : "В"}`}
                aria-pressed={active}
                className={
                  active ? "dock-preset-tool is-active" : "dock-preset-tool"
                }
                disabled={props.readOnly}
                key={slot}
                onClick={() => {
                  setOpenMenu(null);
                  setSuppressedFallbackKey(null);
                  setSettingsRevision((current) => current + 1);
                  props.onApplyPenPreset(slot);
                }}
                title={`Перо ${penPresetDescriptions[slot]} — ${preset.strokeWidth} px`}
                type="button"
              >
                <span
                  aria-hidden="true"
                  className="dock-preset-swatch"
                  style={{ backgroundColor: preset.stroke ?? "#111827" }}
                />
                <span>{slot === 0 ? "А" : slot === 1 ? "Б" : "В"}</span>
              </button>
            );
          })}
          <ToolButton
            disabled={props.readOnly}
            icon="⇄"
            label="Сменить стиль пера (Shift+P)"
            onClick={() => {
              setSuppressedFallbackKey(null);
              setSettingsRevision((current) => current + 1);
              props.onApplyPenPreset(props.lastSelectedPenPreset === 0 ? 1 : 0);
            }}
          />
        </div>
        <span aria-hidden="true" className="dock-divider" />
        <div className="dock-fixed-group">
          {exportAvailable ? (
            <ToolButton
              expanded={openMenu === "export"}
              hasPopup="menu"
              icon="⇩"
              label="Экспорт доски"
              onClick={() => toggleMenu("export")}
            />
          ) : null}
          <ToolButton
            disabled={!props.lessonModeAvailable}
            icon="▣"
            label="Режим занятия"
            onClick={props.onEnterLessonMode}
          />
          <ToolButton
            active={props.settingsOpen}
            icon="⚙"
            label="Настройки доски"
            onClick={() => {
              setOpenMenu(null);
              props.onOpenSettings();
            }}
          />
        </div>
      </div>
    </div>
  );
}
