import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  boardObjectId,
  maximumHtmlWidgetDimension,
  maximumHtmlWidgetSourceLength,
  screenToWorld,
  worldToScreen,
  type BoardObjectId,
  type BoardRenderItem,
  type BoardSceneReadModel,
  type HtmlWidgetObject,
  type Size2,
  type Vec2,
  type ViewportState,
} from "../../../core/public";
import type { BoardDocumentController } from "../controllers/useBoardDocumentController";
import type { BoardSelectionController } from "../controllers/useBoardSelectionController";
import "./HtmlWidgetWorkspace.css";

interface Placement {
  readonly position: Vec2;
  readonly size: Size2;
}

export function htmlWidgetPlacement(
  start: Vec2,
  finish: Vec2,
  viewport: ViewportState,
): Placement | null {
  if (Math.abs(start.x - finish.x) < 48 || Math.abs(start.y - finish.y) < 48)
    return null;
  const position = screenToWorld(
    { x: Math.min(start.x, finish.x), y: Math.min(start.y, finish.y) },
    viewport,
  );
  const end = screenToWorld(
    { x: Math.max(start.x, finish.x), y: Math.max(start.y, finish.y) },
    viewport,
  );
  const size = { width: end.x - position.x, height: end.y - position.y };
  return size.width > maximumHtmlWidgetDimension ||
    size.height > maximumHtmlWidgetDimension
    ? null
    : { position, size };
}

function PlacementSurface({
  viewport,
  onCancel,
  onPlaced,
}: {
  readonly viewport: ViewportState;
  readonly onCancel: () => void;
  readonly onPlaced: (placement: Placement) => void;
}) {
  const gesture = useRef<{
    pointerId: number;
    start: Vec2;
    viewport: ViewportState;
  } | null>(null);
  const [preview, setPreview] = useState<{ start: Vec2; end: Vec2 } | null>(
    null,
  );
  const reset = () => {
    gesture.current = null;
    setPreview(null);
  };
  useEffect(() => {
    const cancel = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener("keydown", cancel, true);
    window.addEventListener("blur", onCancel);
    return () => {
      window.removeEventListener("keydown", cancel, true);
      window.removeEventListener("blur", onCancel);
    };
  }, [onCancel]);
  const point = (event: ReactPointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  return (
    <div
      aria-label="Выделение области HTML-виджета"
      className="html-widget-placement"
      onPointerDown={(event) => {
        if (event.button !== 0 || !event.isPrimary || gesture.current !== null)
          return;
        event.preventDefault();
        const start = point(event);
        gesture.current = { pointerId: event.pointerId, start, viewport };
        event.currentTarget.setPointerCapture(event.pointerId);
        setPreview({ start, end: start });
      }}
      onPointerMove={(event) => {
        if (gesture.current?.pointerId === event.pointerId)
          setPreview({ start: gesture.current.start, end: point(event) });
      }}
      onPointerUp={(event) => {
        const active = gesture.current;
        if (active?.pointerId !== event.pointerId) return;
        reset();
        const placement =
          active.viewport === viewport
            ? htmlWidgetPlacement(active.start, point(event), active.viewport)
            : null;
        if (placement !== null) onPlaced(placement);
      }}
      onPointerCancel={reset}
      onLostPointerCapture={reset}
    >
      <div className="html-widget-placement-hint">
        <span>Выделите прямоугольную область (от 48 × 48 px)</span>
        <button
          type="button"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={onCancel}
        >
          Отмена
        </button>
      </div>
      {preview === null ? null : (
        <div
          className="html-widget-placement-preview"
          style={{
            left: Math.min(preview.start.x, preview.end.x),
            top: Math.min(preview.start.y, preview.end.y),
            width: Math.abs(preview.start.x - preview.end.x),
            height: Math.abs(preview.start.y - preview.end.y),
          }}
        />
      )}
    </div>
  );
}

type Draft =
  | { readonly kind: "new"; readonly placement: Placement }
  | { readonly kind: "edit"; readonly original: HtmlWidgetObject };

function Editor({
  draft,
  onCancel,
  onSave,
}: {
  readonly draft: Draft;
  readonly onCancel: () => void;
  readonly onSave: (source: string) => string | null;
}) {
  const [source, setSource] = useState(
    draft.kind === "edit" ? draft.original.html : "",
  );
  const [error, setError] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="html-widget-editor"
      aria-label="Редактор HTML-виджета"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!source.trim()) return;
          setError(onSave(source));
        }}
      >
        <h2>HTML-виджет</h2>
        <p>
          Вставьте автономную HTML-страницу с CSS и JavaScript. Запускайте
          только доверенный код. Внешние ресурсы ограничены.
        </p>
        <textarea
          autoFocus
          aria-label="HTML-код"
          value={source}
          maxLength={maximumHtmlWidgetSourceLength}
          spellCheck={false}
          placeholder="<!doctype html>..."
          onChange={(event) => {
            setSource(event.currentTarget.value);
            setError(null);
          }}
        />
        {error === null ? null : <p role="alert">{error}</p>}
        <div className="html-widget-editor-actions">
          <button type="button" onClick={onCancel}>
            Отмена
          </button>
          <button type="submit" disabled={!source.trim()}>
            Сохранить и запустить
          </button>
        </div>
      </form>
    </dialog>
  );
}

/** Maps object-local corners through the scene's existing world transforms. */
function frameGeometry(item: BoardRenderItem, viewport: ViewportState) {
  if (item.object.kind !== "widget.html") return null;
  const object = item.object;
  const transforms = [
    ...item.transforms,
    {
      rotation: object.rotation,
      scale: object.scale,
      translation: object.position,
    },
  ];
  const project = (point: Vec2) =>
    worldToScreen(
      [...transforms].reverse().reduce((p, t) => {
        const angle = (t.rotation * Math.PI) / 180;
        return {
          x:
            t.translation.x +
            p.x * t.scale.x * Math.cos(angle) -
            p.y * t.scale.y * Math.sin(angle),
          y:
            t.translation.y +
            p.x * t.scale.x * Math.sin(angle) +
            p.y * t.scale.y * Math.cos(angle),
        };
      }, point),
      viewport,
    );
  const origin = project({ x: 0, y: 0 });
  const x = project({ x: object.size.width, y: 0 });
  const y = project({ x: 0, y: object.size.height });
  const width = Math.hypot(x.x - origin.x, x.y - origin.y);
  const height = Math.hypot(y.x - origin.x, y.y - origin.y);
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width < 1 ||
    height < 1
  )
    return null;
  // Bound viewport allocation even after an extreme zoom or object resize.
  const layoutWidth = Math.min(width, 2048);
  const layoutHeight = Math.min(height, 2048);
  return {
    left: origin.x,
    top: origin.y,
    width: layoutWidth,
    height: layoutHeight,
    transform: `matrix(${(x.x - origin.x) / layoutWidth},${(x.y - origin.y) / layoutWidth},${(y.x - origin.x) / layoutHeight},${(y.y - origin.y) / layoutHeight},0,0)`,
    opacity: object.style.opacity,
  };
}

function RunningFrame({
  source,
  item,
  viewport,
  onClose,
}: {
  readonly source: string;
  readonly item: BoardRenderItem;
  readonly viewport: ViewportState;
  readonly onClose: () => void;
}) {
  const sent = useRef(false);
  const geometry = frameGeometry(item, viewport);
  if (geometry === null) return null;
  return (
    <div
      className="html-widget-running"
      aria-label="Интерактивный режим HTML-виджета"
    >
      <div className="html-widget-running-actions">
        <span>HTML · интерактивный режим</span>
        <button type="button" onClick={onClose}>
          Выйти из виджета
        </button>
      </div>
      <iframe
        title="Работающая HTML-страница"
        className="html-widget-frame"
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
        src={`${import.meta.env.BASE_URL}assets/html-widget-runner.html`}
        style={geometry}
        onLoad={(event) => {
          // A self-navigation must never receive the source again.
          if (sent.current) return;
          sent.current = true;
          event.currentTarget.contentWindow?.postMessage(
            { kind: "tutorboard.html-widget.run", html: source },
            "*",
          );
        }}
      />
    </div>
  );
}

export function HtmlWidgetWorkspace({
  creationOpen,
  onCloseCreation,
  scene,
  documentController,
  selection,
  enabled,
  readOnly,
}: {
  readonly creationOpen: boolean;
  readonly onCloseCreation: () => void;
  readonly scene: BoardSceneReadModel;
  readonly documentController: BoardDocumentController;
  readonly selection: BoardSelectionController;
  readonly enabled: boolean;
  readonly readOnly: boolean;
}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [running, setRunning] = useState<{
    id: BoardObjectId;
    source: string;
  } | null>(null);
  const selected =
    selection.selectedObjects.length === 1
      ? selection.selectedObjects[0]
      : undefined;
  const widget =
    selected?.kind === "widget.html" && selected.visible ? selected : null;
  const runningItem =
    running === null
      ? undefined
      : scene.items.find(
          ({ object }) =>
            object.id === running.id &&
            object.visible &&
            object.kind === "widget.html" &&
            object.html === running.source,
        );
  // Revoked access, undo/delete, or a concurrent source edit invalidates drafts/runtime.
  if (running !== null && (runningItem === undefined || creationOpen))
    setRunning(null);
  if (
    draft !== null &&
    (readOnly ||
      !enabled ||
      (draft.kind === "edit" && widget !== draft.original))
  )
    setDraft(null);
  const save = (html: string): string | null => {
    if (
      readOnly ||
      !enabled ||
      draft === null ||
      !html.trim() ||
      html.length > maximumHtmlWidgetSourceLength
    )
      return "Некорректный HTML или запись недоступна.";
    const object: HtmlWidgetObject =
      draft.kind === "edit"
        ? { ...draft.original, html }
        : {
            id: boardObjectId(`object:${crypto.randomUUID()}`),
            kind: "widget.html",
            html,
            ...draft.placement,
            groupId: null,
            locked: false,
            visible: true,
            source: { kind: "user" },
            rotation: 0,
            scale: { x: 1, y: 1 },
            style: {
              fill: "#ffffff",
              stroke: "#87908b",
              opacity: 1,
              strokeWidth: 0,
            },
          };
    const metadata = documentController.createCommandMetadata();
    const result = documentController.commitCommand(
      draft.kind === "edit"
        ? {
            ...metadata,
            kind: "core.objects.replace",
            originals: [draft.original],
            replacements: [object],
          }
        : { ...metadata, kind: "core.objects.add", objects: [object] },
    );
    if (!result.ok) return result.error.message;
    selection.selectObject(object.id);
    setDraft(null);
    setRunning({ id: object.id, source: html });
    return null;
  };
  return (
    <>
      {creationOpen && enabled && !readOnly ? (
        <PlacementSurface
          viewport={scene.viewport}
          onCancel={onCloseCreation}
          onPlaced={(placement) => {
            onCloseCreation();
            setDraft({ kind: "new", placement });
            setRunning(null);
          }}
        />
      ) : null}
      {!creationOpen &&
      draft === null &&
      running === null &&
      widget !== null ? (
        <div className="html-widget-toolbar">
          <button
            type="button"
            onClick={() => setRunning({ id: widget.id, source: widget.html })}
          >
            Запустить HTML
          </button>
          {!readOnly &&
          enabled &&
          !selection.selectedLocked &&
          widget.groupId === null ? (
            <button
              type="button"
              onClick={() => setDraft({ kind: "edit", original: widget })}
            >
              Редактировать HTML
            </button>
          ) : null}
        </div>
      ) : null}
      {draft === null || readOnly || !enabled ? null : (
        <Editor draft={draft} onCancel={() => setDraft(null)} onSave={save} />
      )}
      {running !== null && runningItem !== undefined && !creationOpen ? (
        <RunningFrame
          key={running.id}
          source={running.source}
          item={runningItem}
          viewport={scene.viewport}
          onClose={() => setRunning(null)}
        />
      ) : null}
    </>
  );
}
