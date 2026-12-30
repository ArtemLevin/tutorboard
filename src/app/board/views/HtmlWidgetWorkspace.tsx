import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  boardObjectId,
  maximumHtmlWidgetSourceLength,
  worldToScreen,
  type BoardObjectId,
  type BoardRenderItem,
  type BoardSceneReadModel,
  type HtmlWidgetObject,
  type Vec2,
  type ViewportState,
} from "../../../core/public";
import type { BoardDocumentController } from "../controllers/useBoardDocumentController";
import type { BoardSelectionController } from "../controllers/useBoardSelectionController";
import { htmlWidgetPlacement, type Placement } from "../html-widget-placement";
import {
  readWidgetFile,
  svgWidgetRootOffset,
  widgetSourceError,
  type WidgetFileResult,
} from "../html-widget-source";
import { generateAiSource, type AiRequest } from "../html-widget-ai";
import { AiWidgetForm } from "./AiWidgetForm";
import snapshotRenderer from "html-to-image/dist/html-to-image.js?raw";
import type { HtmlWidgetSnapshotRegistry } from "../html-widget-snapshot";
import type { HtmlWidgetViewportStore } from "../html-widget-viewport";
import "./HtmlWidgetWorkspace.css";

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
  | { readonly kind: "edit" | "revise"; readonly original: HtmlWidgetObject };

function Editor({
  draft,
  onCancel,
  onSave,
  onGenerate,
  aiPending,
}: {
  readonly draft: Draft;
  readonly onCancel: () => void;
  readonly onSave: (source: string) => string | null;
  readonly onGenerate?: (
    request: AiRequest,
    token: string,
    autoRun: boolean,
  ) => void;
  readonly aiPending: boolean;
}) {
  const [aiMode, setAiMode] = useState(draft.kind === "revise");
  const [source, setSource] = useState(
    draft.kind !== "new" ? draft.original.html : "",
  );
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const fileRequest = useRef({ generation: 0 });
  const sourceError = widgetSourceError(source);
  const format =
    sourceError === null
      ? svgWidgetRootOffset(source) === null
        ? "HTML"
        : "SVG"
      : null;
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
    const requests = fileRequest.current;
    return () => {
      requests.generation++;
    };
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
      {onGenerate && draft.kind !== "revise" ? (
        <div className="html-widget-ai-tabs">
          <button
            type="button"
            aria-pressed={!aiMode}
            onClick={() => setAiMode(false)}
          >
            HTML / SVG
          </button>
          <button
            type="button"
            aria-pressed={aiMode}
            onClick={() => setAiMode(true)}
          >
            AI-генерация
          </button>
        </div>
      ) : null}
      {aiMode && onGenerate ? (
        <AiWidgetForm
          onGenerate={onGenerate}
          onCancel={onCancel}
          pending={aiPending}
          {...(draft.kind === "revise"
            ? {
                revisionFormat:
                  svgWidgetRootOffset(draft.original.html) === null
                    ? "html"
                    : "svg",
              }
            : {})}
        />
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (reading || sourceError !== null) return;
            setError(onSave(source));
          }}
        >
          <h2>HTML / SVG-виджет</h2>
          <p>
            Вставьте автономный HTML или SVG. Запускайте только доверенный код.
            Внешние ресурсы ограничены.
          </p>
          <div className="html-widget-source-tools">
            <label className="html-widget-file">
              <span>Загрузить файл</span>
              <input
                type="file"
                aria-label="Загрузить HTML или SVG"
                accept=".html,.htm,.svg,text/html,image/svg+xml"
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  if (file === undefined) return;
                  const request = ++fileRequest.current.generation;
                  setReading(true);
                  setError(null);
                  const finish = (result: WidgetFileResult) => {
                    if (request !== fileRequest.current.generation) return;
                    setReading(false);
                    if (result.ok) setSource(result.source);
                    else setError(result.error);
                  };
                  void readWidgetFile(file).then(finish, () =>
                    finish({ ok: false, error: "Не удалось прочитать файл." }),
                  );
                }}
              />
            </label>
            <span role="status">
              {reading
                ? "Чтение файла…"
                : format === null
                  ? "HTML или SVG"
                  : `Формат: ${format}`}
            </span>
          </div>
          <textarea
            autoFocus
            aria-label="HTML-код"
            value={source}
            spellCheck={false}
            placeholder="<!doctype html>… или <svg viewBox=…>…</svg>"
            onChange={(event) => {
              fileRequest.current.generation++;
              setReading(false);
              setSource(event.currentTarget.value);
              setError(null);
            }}
          />
          {error !== null || (source.length > 0 && sourceError !== null) ? (
            <p role="alert">{error ?? sourceError}</p>
          ) : null}
          <div className="html-widget-editor-actions">
            <button type="button" onClick={onCancel}>
              Отмена
            </button>
            <button type="submit" disabled={reading || sourceError !== null}>
              Сохранить и запустить
            </button>
          </div>
        </form>
      )}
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
  const fourth = { x: x.x + y.x - origin.x, y: x.y + y.y - origin.y };
  const corners = [origin, x, y, fourth];
  const left = Math.min(...corners.map((corner) => corner.x));
  const top = Math.min(...corners.map((corner) => corner.y));
  const right = Math.max(...corners.map((corner) => corner.x));
  const bottom = Math.max(...corners.map((corner) => corner.y));
  return {
    frame: {
      left: origin.x,
      top: origin.y,
      width: layoutWidth,
      height: layoutHeight,
      transform: `matrix(${(x.x - origin.x) / layoutWidth},${(x.y - origin.y) / layoutWidth},${(y.x - origin.x) / layoutHeight},${(y.y - origin.y) / layoutHeight},0,0)`,
      opacity: object.style.opacity,
    },
    actions:
      right < 0 || bottom < 0
        ? null
        : {
            left: Math.max(4, left),
            top: Math.max(4, top - 32),
          },
  };
}

function RunningFrame({
  source,
  item,
  viewport,
  onClose,
  onFocusBoard,
  onRevise,
  aiPending,
  snapshotRegistry,
}: {
  readonly snapshotRegistry: HtmlWidgetSnapshotRegistry;
  readonly source: string;
  readonly item: BoardRenderItem;
  readonly viewport: ViewportState;
  readonly onClose: () => void;
  readonly onFocusBoard: () => void;
  readonly onRevise?: () => void;
  readonly aiPending: boolean;
}) {
  const svgStart = useMemo(() => svgWidgetRootOffset(source), [source]);
  const sent = useRef(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const [keyboardMode, setKeyboardMode] = useState(false);
  const geometry = frameGeometry(item, viewport);
  useEffect(() => {
    const current = frame.current;
    if (current !== null)
      return snapshotRegistry.register(item.object.id, source, current);
  }, [snapshotRegistry, item.object.id, source]);
  useEffect(() => {
    let pendingFocus: number | null = null;
    const handoff = (current: HTMLIFrameElement) => {
      current.blur();
      onFocusBoard();
      // Firefox may still be completing a native range-control click. Retry
      // at the next rendered frame only if this iframe still owns focus.
      if (pendingFocus !== null) window.cancelAnimationFrame(pendingFocus);
      pendingFocus = window.requestAnimationFrame(() => {
        pendingFocus = null;
        if (frame.current === current && document.activeElement === current) {
          current.blur();
          onFocusBoard();
        }
      });
    };
    const releaseFocus = (event: MessageEvent<unknown>) => {
      const current = frame.current;
      if (
        current === null ||
        event.source !== current.contentWindow ||
        event.origin !== "null" ||
        document.activeElement !== current ||
        typeof event.data !== "object" ||
        event.data === null ||
        !("kind" in event.data) ||
        event.data.kind !== "tutorboard.html-widget.focus-board" ||
        !("reason" in event.data)
      )
        return;
      // An untrusted document may request that its *own* focused frame lose
      // focus. It must never be able to dispatch a shortcut or board command.
      if (event.data.reason === "escape") {
        setKeyboardMode(false);
        handoff(current);
      } else if (event.data.reason === "pointer" && !keyboardMode) {
        handoff(current);
      }
    };
    window.addEventListener("message", releaseFocus);
    return () => {
      window.removeEventListener("message", releaseFocus);
      if (pendingFocus !== null) window.cancelAnimationFrame(pendingFocus);
    };
  }, [keyboardMode, onFocusBoard]);
  return (
    <div
      className="html-widget-running"
      aria-label="Интерактивный режим HTML-виджета"
    >
      {geometry?.actions == null ? null : (
        <div className="html-widget-running-actions" style={geometry.actions}>
          <button
            type="button"
            aria-pressed={keyboardMode}
            onClick={() => {
              if (keyboardMode) onFocusBoard();
              else frame.current?.focus({ preventScroll: true });
              setKeyboardMode(!keyboardMode);
            }}
            title="Передать клавиатуру HTML-странице; Escape возвращает фокус доске"
          >
            Клавиатура HTML
          </button>
          {onRevise ? (
            <button type="button" disabled={aiPending} onClick={onRevise}>
              Доработать ИИ
            </button>
          ) : null}
          <button
            type="button"
            aria-label="Выйти из виджета"
            onClick={onClose}
            title="Остановить HTML и вернуться к рамке"
          >
            Остановить HTML
          </button>
        </div>
      )}
      <iframe
        ref={frame}
        title="Работающая HTML-страница"
        className="html-widget-frame"
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
        src={`${import.meta.env.BASE_URL}assets/html-widget-runner.html`}
        // Keep the same browsing context even when zoom temporarily makes the
        // frame too small to display. Runtime state must not be re-injected.
        style={geometry?.frame ?? { display: "none" }}
        onLoad={(event) => {
          // A self-navigation must never receive the source again.
          if (sent.current) return;
          sent.current = true;
          event.currentTarget.contentWindow?.postMessage(
            {
              kind: "tutorboard.html-widget.run",
              html: source,
              svgStart,
              snapshotRenderer,
            },
            "*",
          );
        }}
      />
    </div>
  );
}

interface RunningWidget {
  readonly id: BoardObjectId;
  readonly source: string;
  readonly session: string;
}

function editableWidget(
  object: BoardRenderItem["object"] | undefined,
): object is HtmlWidgetObject {
  return (
    object?.kind === "widget.html" &&
    object.visible &&
    !object.locked &&
    object.groupId === null &&
    object.source.kind === "user"
  );
}

const noViewportSubscription = () => () => undefined;
const noViewportSnapshot = () => null;

export function HtmlWidgetWorkspace({
  creationOpen,
  onCloseCreation,
  onFocusBoard,
  scene,
  viewportStore,
  snapshotRegistry,
  documentController,
  selection,
  selectionActive,
  enabled,
  readOnly,
}: {
  readonly creationOpen: boolean;
  readonly onCloseCreation: () => void;
  readonly onFocusBoard: () => void;
  readonly scene: BoardSceneReadModel;
  readonly viewportStore: HtmlWidgetViewportStore;
  readonly snapshotRegistry: HtmlWidgetSnapshotRegistry;
  readonly documentController: BoardDocumentController;
  readonly selection: BoardSelectionController;
  readonly selectionActive: boolean;
  readonly enabled: boolean;
  readonly readOnly: boolean;
}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [running, setRunning] = useState<readonly RunningWidget[]>([]);
  const boardId = documentController.document.id;
  const [aiNotice, setAiNotice] = useState<{
    boardId: typeof boardId;
    pending: boolean;
    message: string;
    targetId?: BoardObjectId;
  } | null>(null);
  const activeAi = useRef<AbortController | null>(null);
  const latestCommit = useRef<
    | ((
        target: Draft,
        html: string,
        autoRun: boolean,
        select: boolean,
      ) => string | null)
    | null
  >(null);
  useLayoutEffect(
    () => () => {
      activeAi.current?.abort();
      activeAi.current = null;
    },
    [boardId, enabled, readOnly],
  );
  if (
    aiNotice !== null &&
    (aiNotice.boardId !== boardId ||
      (aiNotice.pending && (!enabled || readOnly)))
  )
    setAiNotice(null);
  useEffect(() => {
    if (creationOpen && (!selectionActive || !enabled || readOnly)) {
      onCloseCreation();
    }
  }, [creationOpen, selectionActive, enabled, readOnly, onCloseCreation]);
  const observesViewport = creationOpen || running.length > 0;
  const previewViewport = useSyncExternalStore(
    observesViewport ? viewportStore.subscribe : noViewportSubscription,
    observesViewport ? viewportStore.getSnapshot : noViewportSnapshot,
  );
  const viewport = previewViewport ?? scene.viewport;
  const hasRunning = running.length > 0;
  const items = useMemo(
    () =>
      new Map(
        hasRunning
          ? scene.items
              .filter(
                ({ object }) => object.kind === "widget.html" && object.visible,
              )
              .map((item) => [item.object.id, item])
          : [],
      ),
    [hasRunning, scene.items],
  );
  const selected =
    selection.selectedObjects.length === 1
      ? selection.selectedObjects[0]
      : undefined;
  const widget =
    selected?.kind === "widget.html" && selected.visible ? selected : null;
  const live = running.flatMap((session) => {
    const item = items.get(session.id);
    return item?.object.kind === "widget.html" &&
      item.object.html === session.source
      ? [{ session, item }]
      : [];
  });
  // Only an explicit run creates an execution session. Deletion, hiding or
  // changing source retires that session; undo/import never re-executes it.
  if (live.length !== running.length)
    setRunning(live.map(({ session }) => session));
  const run = (id: BoardObjectId, source: string) => {
    const session = { id, source, session: crypto.randomUUID() };
    setRunning((current) => [
      ...current.filter((entry) => entry.id !== id),
      session,
    ]);
  };
  const stop = (id: BoardObjectId) => {
    setRunning((current) => current.filter((entry) => entry.id !== id));
  };
  if (
    draft !== null &&
    (readOnly ||
      !enabled ||
      (draft.kind !== "revise" && !selectionActive) ||
      (draft.kind === "edit" && widget !== draft.original) ||
      (draft.kind === "revise" &&
        documentController.document.objects[draft.original.id] !==
          draft.original))
  )
    setDraft(null);
  const commit = (
    target: Draft,
    html: string,
    autoRun: boolean,
    select: boolean,
  ): string | null => {
    if (
      readOnly ||
      !enabled ||
      !html.trim() ||
      html.length > maximumHtmlWidgetSourceLength
    )
      return "Некорректный HTML/SVG-код или запись недоступна.";
    const object: HtmlWidgetObject =
      target.kind !== "new"
        ? { ...target.original, html }
        : {
            id: boardObjectId(`object:${crypto.randomUUID()}`),
            kind: "widget.html",
            html,
            ...target.placement,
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
      target.kind !== "new"
        ? {
            ...metadata,
            kind: "core.objects.replace",
            originals: [target.original],
            replacements: [object],
          }
        : { ...metadata, kind: "core.objects.add", objects: [object] },
    );
    if (!result.ok) return result.error.message;
    if (select) selection.selectObject(object.id);
    if (autoRun) run(object.id, html);
    return null;
  };
  useLayoutEffect(() => {
    latestCommit.current = commit;
  });
  const save = (html: string): string | null => {
    if (draft === null) return "Редактор закрыт.";
    const error = commit(draft, html, true, true);
    if (error === null) setDraft(null);
    return error;
  };
  const cancelAi = () => {
    activeAi.current?.abort();
    activeAi.current = null;
    setAiNotice(null);
  };
  const startAi = (request: AiRequest, token: string, autoRun: boolean) => {
    if (
      draft === null ||
      draft.kind === "edit" ||
      activeAi.current ||
      readOnly ||
      !enabled
    )
      return;
    const target = draft;
    if (
      target.kind === "revise" &&
      documentController.getDocument().objects[target.original.id] !==
        target.original
    ) {
      setDraft(null);
      setAiNotice({
        boardId,
        pending: false,
        message: "Виджет изменился. Откройте доработку повторно.",
      });
      return;
    }
    const controller = new AbortController();
    activeAi.current = controller;
    setDraft(null);
    setAiNotice({
      boardId,
      pending: true,
      message:
        target.kind === "revise"
          ? "ИИ дорабатывает виджет. Можно продолжать работу."
          : "ИИ генерирует виджет. Можно продолжать работу.",
      ...(target.kind === "revise" ? { targetId: target.original.id } : {}),
    });
    const finish = (message: string) => {
      if (activeAi.current !== controller) return;
      activeAi.current = null;
      setAiNotice({ boardId, pending: false, message });
    };
    const task =
      target.kind === "revise"
        ? { ...request, contextSource: target.original.html }
        : request;
    void generateAiSource(task, token, controller.signal).then(
      (html) => {
        if (activeAi.current !== controller || controller.signal.aborted)
          return;
        if (
          documentController.getDocument().id !== boardId ||
          latestCommit.current === null
        ) {
          finish("Доска изменилась. Результат не размещён.");
          return;
        }
        try {
          let destination = target;
          if (target.kind === "revise") {
            const current =
              documentController.getDocument().objects[target.original.id];
            if (
              !editableWidget(current) ||
              current.html !== target.original.html
            ) {
              finish(
                "Виджет удалён, защищён или его код изменён. Результат не применён.",
              );
              return;
            }
            if (html === current.html) {
              finish("Модель вернула исходный код без изменений.");
              return;
            }
            // Only replace the source. Keep newer placement, size and style.
            destination = { kind: "revise", original: current };
          }
          const error = latestCommit.current(destination, html, autoRun, false);
          finish(
            error ??
              (target.kind === "revise"
                ? autoRun
                  ? "AI-виджет обновлён и запущен."
                  : "AI-виджет обновлён. Выберите рамку для запуска."
                : autoRun
                  ? "AI-виджет размещён и запущен."
                  : "AI-виджет размещён. Выберите рамку для запуска."),
          );
        } catch {
          finish("Не удалось разместить виджет.");
        }
      },
      (error: unknown) =>
        finish(
          error instanceof Error ? error.message : "Генерация не удалась.",
        ),
    );
  };
  const aiEnabled =
    import.meta.env.VITE_FEATURE_WIDGET_AI === "true" && enabled && !readOnly;
  const aiBusy = aiNotice?.pending === true;
  const openRevision = (object: HtmlWidgetObject) => {
    if (
      !aiEnabled ||
      aiBusy ||
      activeAi.current ||
      draft !== null ||
      creationOpen
    )
      return;
    const current = documentController.getDocument().objects[object.id];
    if (editableWidget(current))
      setDraft({ kind: "revise", original: current });
  };
  return (
    <>
      {aiNotice !== null && aiNotice.boardId === boardId ? (
        <div
          className="html-widget-ai-notice"
          onKeyDown={(event) => event.stopPropagation()}
        >
          <span role="status">{aiNotice.message}</span>
          <button type="button" onClick={cancelAi}>
            {aiNotice.pending
              ? aiNotice.targetId
                ? "Отменить доработку"
                : "Отменить размещение"
              : "Закрыть"}
          </button>
        </div>
      ) : null}
      {creationOpen && selectionActive && enabled && !readOnly ? (
        <PlacementSurface
          viewport={viewport}
          onCancel={onCloseCreation}
          onPlaced={(placement) => {
            onCloseCreation();
            setDraft({ kind: "new", placement });
          }}
        />
      ) : null}
      {!creationOpen && draft === null && selectionActive && widget !== null ? (
        <div className="html-widget-toolbar">
          {live.some(({ session }) => session.id === widget.id) ? (
            <button type="button" onClick={() => stop(widget.id)}>
              Остановить выбранный HTML
            </button>
          ) : (
            <button type="button" onClick={() => run(widget.id, widget.html)}>
              Запустить HTML
            </button>
          )}
          {!readOnly &&
          enabled &&
          !selection.selectedLocked &&
          widget.groupId === null ? (
            <button
              type="button"
              disabled={aiBusy && aiNotice?.targetId === widget.id}
              onClick={() => setDraft({ kind: "edit", original: widget })}
            >
              Редактировать HTML
            </button>
          ) : null}
          {aiEnabled &&
          editableWidget(widget) &&
          !live.some(({ session }) => session.id === widget.id) ? (
            <button
              type="button"
              disabled={aiBusy}
              onClick={() => openRevision(widget)}
            >
              Доработать ИИ
            </button>
          ) : null}
        </div>
      ) : null}
      {draft === null || readOnly || !enabled ? null : (
        <Editor
          draft={draft}
          onCancel={() => setDraft(null)}
          onSave={save}
          aiPending={aiNotice?.pending === true}
          {...(aiEnabled && draft.kind !== "edit"
            ? { onGenerate: startAi }
            : {})}
        />
      )}
      {live.map(({ session, item }) => (
        <RunningFrame
          key={session.session}
          source={session.source}
          snapshotRegistry={snapshotRegistry}
          item={item}
          viewport={viewport}
          onFocusBoard={onFocusBoard}
          onClose={() => stop(session.id)}
          aiPending={aiBusy || draft !== null || creationOpen}
          {...(aiEnabled && editableWidget(item.object)
            ? {
                onRevise: () => {
                  if (editableWidget(item.object)) openRevision(item.object);
                },
              }
            : {})}
        />
      ))}
    </>
  );
}
