import {
  cleanup,
  fireEvent,
  render as reactRender,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import generateSuccessJson from "../../contracts/geometryos/fixtures/generate-success.response.json?raw";
import layoutSuccessJson from "../../contracts/geometryos/fixtures/layout-success.response.json?raw";
import {
  discardClearedBoardEmbeddedImages,
  type BoardStageProps,
  type SelectionPointerStartSample,
  type WorldPointerSample,
} from "../adapters/canvas-konva/public";
import { createGeometryOsHttpClient } from "../adapters/geometryos-http/public";
import {
  actorId,
  boardObjectId,
  createVectorInkData,
  geometryOsRequestId,
  type BoardDocument,
  type BoardObject,
} from "../core/public";
import {
  createFakeMathInkRecognizer,
  mathInkRecognitionResultSchemaVersion,
} from "../modules/handwritten-function/public";
import { App, createInitialDocument } from "./App";
import { undoHistoryLimitStorageKey } from "./board-chrome/undo-history-preferences";

function expandToolbar(): void {
  const toggle = screen.queryByRole("button", {
    name: "Развернуть инструменты",
  });
  if (toggle !== null) {
    fireEvent.pointerEnter(toggle, { pointerType: "mouse" });
  }
}

function render(...args: Parameters<typeof reactRender>) {
  const view = reactRender(...args);
  expandToolbar();
  return view;
}

function enableBookmarksForTest(): void {
  if (screen.queryByRole("button", { name: "Закладки областей" })) return;
  fireEvent.click(screen.getByRole("button", { name: "Настройки доски" }));
  fireEvent.click(
    screen.getByRole("checkbox", { name: "Показывать закладки областей" }),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Закрыть настройки доски" }),
  );
}

function requestUrl(input: RequestInfo | URL): string {
  return typeof input === "string"
    ? input
    : input instanceof URL
      ? input.href
      : input.url;
}

vi.mock("../adapters/canvas-konva/public", () => ({
  BoardStage: (props: BoardStageProps) => {
    const start: WorldPointerSample = {
      point: { x: 10, y: 20 },
      pointerId: 1,
      pressure: 0.5,
    };
    const finish: WorldPointerSample = {
      point: { x: 70, y: 80 },
      pointerId: 1,
      pressure: 0.5,
    };
    const selectionStart: SelectionPointerStartSample = {
      additive: false,
      objectId: props.scene.items[0]?.object.id ?? null,
      point: { x: 80, y: 80 },
      pointerId: 2,
      pressure: 0,
    };
    const selectionFinish: WorldPointerSample = {
      point: { x: 100, y: 90 },
      pointerId: 2,
      pressure: 0,
    };
    return (
      <div
        aria-label="Бесконечное полотно TutorBoard"
        data-laser-active={props.laserActive}
        data-laser-point={
          props.laserPoint === null || props.laserPoint === undefined
            ? "none"
            : `${props.laserPoint.x},${props.laserPoint.y}`
        }
        data-laser-trail-opacity={props.laserTrailOpacity}
        data-laser-trail-points={props.laserTrailPoints?.length ?? 0}
        role="application"
      >
        <output data-testid="mock-stage-camera">
          {`${props.scene.viewport.offset.x},${props.scene.viewport.offset.y},${props.scene.viewport.zoom}`}
        </output>
        <button
          onClick={() =>
            props.onViewportCommit({
              offset: { x: 321, y: -200 },
              zoom: 2,
            })
          }
          type="button"
        >
          Переместить камеру тест
        </button>
        <button
          onClick={() =>
            props.onViewportCommit({
              offset: { x: 850, y: -15 },
              zoom: 1.25,
            })
          }
          type="button"
        >
          Изменить камеру тест
        </button>
        <button
          onClick={() => props.onWorldPointerHover?.(finish.point)}
          type="button"
        >
          Навести указку
        </button>
        <button
          onClick={() => {
            props.onWorldPointerStart(start);
            props.onWorldPointerMove(finish);
          }}
          type="button"
        >
          Провести указкой
        </button>
        <button
          onClick={() => props.onWorldPointerFinish(finish)}
          type="button"
        >
          Отпустить указку
        </button>
        <button
          onClick={() => props.onWorldPointerCancel(start.pointerId)}
          type="button"
        >
          Сбросить указку
        </button>
        <button
          onClick={() => {
            props.onWorldPointerStart(start);
            props.onWorldPointerMove(finish);
            props.onWorldPointerFinish(finish);
          }}
          type="button"
        >
          Завершить жест
        </button>
        <button
          onClick={() => {
            props.onSelectionPointerStart(selectionStart);
            props.onSelectionPointerMove(selectionFinish);
            props.onSelectionPointerFinish(selectionFinish);
          }}
          type="button"
        >
          Переместить выделение
        </button>
        <button
          onClick={() => {
            const objectId = props.scene.items[0]?.object.id;
            if (objectId !== undefined) {
              props.onObjectSettingsRequest?.(objectId);
            }
          }}
          type="button"
        >
          Открыть настройки объекта
        </button>
        <button
          onClick={() =>
            props.onCanvasContextMenuRequest?.({
              clientPoint: { x: 180, y: 140 },
              objectId: null,
              worldPoint: { x: 42, y: 56 },
            })
          }
          type="button"
        >
          Открыть меню холста
        </button>
        <button
          onClick={() => {
            const objectId = props.scene.items.find(
              ({ object }) => object.kind === "math.coordinate-plot",
            )?.object.id;
            if (objectId !== undefined) {
              props.coordinatePlotInteraction?.onViewportCommit?.(objectId, {
                equalScale: true,
                xMax: 8,
                xMin: -12,
                yMax: 11,
                yMin: -9,
              });
            }
          }}
          type="button"
        >
          Переместить график
        </button>
      </div>
    );
  },
  clearCoordinatePlotSamplingCache: vi.fn(),
  discardClearedBoardEmbeddedImages: vi.fn(),
  createDefaultKonvaRendererRegistry: () => ({
    reconcileMediaAssets: vi.fn(),
    dispose: vi.fn(),
  }),
}));

afterEach(cleanup);

function chooseTool(menu: string, tool: string): void {
  fireEvent.click(screen.getByRole("button", { name: menu }));
  fireEvent.click(screen.getByRole("menuitemradio", { name: tool }));
}

describe("App", () => {
  it("opens a new board at maximum zoom and allows manual zoom changes", () => {
    render(<App />);
    expect(screen.getByTestId("mock-stage-camera")).toHaveTextContent("0,0,8");
    fireEvent.click(
      screen.getByRole("button", { name: "Переместить камеру тест" }),
    );
    expect(screen.getByTestId("mock-stage-camera")).toHaveTextContent(
      "321,-200,2",
    );
  });

  it("preserves the viewport of a supplied board even when it is empty", () => {
    const initialDocument = {
      ...createInitialDocument(),
      viewport: { offset: { x: 12, y: -34 }, zoom: 1.5 },
    };
    render(<App initialDocument={initialDocument} />);
    expect(screen.getByTestId("mock-stage-camera")).toHaveTextContent(
      "12,-34,1.5",
    );
  });

  it("composes the infinite canvas workspace", () => {
    render(<App />);

    expect(
      screen.getByRole("heading", { level: 1, name: "TutorBoard" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Рабочая область доски" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("application", {
        name: "Бесконечное полотно TutorBoard",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Перемещение/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByText("BoardDocument 1.6")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Фигуры" }),
    ).not.toBeInTheDocument();
  });

  it("keeps the lesson mode button stable during a stroke and blocks premature entry", () => {
    render(<App />);
    fireEvent.keyDown(window, { code: "KeyP", key: "p" });

    const lessonModeButton = screen.getByRole("button", {
      name: "Режим занятия",
    });
    expect(lessonModeButton).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "Провести указкой" }));
    expect(lessonModeButton).toBeEnabled();
    fireEvent.click(lessonModeButton);
    expect(
      screen.queryByRole("toolbar", { name: "Инструменты режима занятия" }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Отпустить указку" }));
    expect(lessonModeButton).toBeEnabled();
    fireEvent.click(lessonModeButton);
    expect(
      screen.getByRole("toolbar", { name: "Инструменты режима занятия" }),
    ).toBeInTheDocument();
  });

  it("keeps the lesson mode local and restores the active tool after Escape", async () => {
    const onCommandCommitted = vi.fn();
    render(<App onCommandCommitted={onCommandCommitted} />);
    enableBookmarksForTest();

    fireEvent.click(screen.getByRole("button", { name: "Режим занятия" }));
    expect(
      screen.getByRole("toolbar", { name: "Инструменты режима занятия" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Перо — режим занятия" }),
    ).toHaveFocus();
    expect(
      screen.queryByRole("toolbar", { name: "Инструменты доски" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Закладки областей" }),
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Перо — режим занятия" }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Ластик — режим занятия" }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Лазерная указка — режим занятия" }),
    );
    expect(
      screen.getByRole("button", { name: "Лазерная указка — режим занятия" }),
    ).toHaveAttribute("aria-pressed", "true");
    fireEvent.keyDown(window, { key: "Escape" });
    expandToolbar();
    expect(
      screen.queryByRole("toolbar", { name: "Инструменты режима занятия" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Лазерная указка (K)" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("button", { name: "Закладки областей" }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Режим занятия" }),
      ).toHaveFocus(),
    );
    expect(onCommandCommitted).not.toHaveBeenCalled();
    expect(screen.getByTestId("history-depth")).toHaveTextContent("0/0");
  });

  it("preserves selection and document history when entering or exiting", () => {
    const onCommandCommitted = vi.fn();
    render(<App onCommandCommitted={onCommandCommitted} />);

    fireEvent.keyDown(window, { key: "r" });
    fireEvent.click(screen.getByRole("button", { name: "Завершить жест" }));
    fireEvent.keyDown(window, { key: "v" });
    fireEvent.click(
      screen.getByRole("button", { name: "Переместить выделение" }),
    );
    expect(screen.getByTestId("selection-count")).toHaveTextContent(
      "1 выбрано",
    );
    const commandsBefore = onCommandCommitted.mock.calls.length;
    const historyBefore = screen.getByTestId("history-depth").textContent;

    fireEvent.click(screen.getByRole("button", { name: "Режим занятия" }));
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.getByTestId("selection-count")).toHaveTextContent(
      "1 выбрано",
    );
    expect(screen.getByTestId("history-depth")).toHaveTextContent(
      historyBefore ?? "",
    );
    expect(onCommandCommitted).toHaveBeenCalledTimes(commandsBefore);
  });

  it("closes modal help before leaving the lesson mode", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Режим занятия" }));
    fireEvent.keyDown(window, { key: "?", code: "Slash", shiftKey: true });
    expect(
      screen.getByRole("dialog", { name: "Горячие клавиши" }),
    ).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(
      screen.queryByRole("dialog", { name: "Горячие клавиши" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("toolbar", { name: "Инструменты режима занятия" }),
    ).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expandToolbar();
    expect(
      screen.getByRole("button", { name: "Режим занятия" }),
    ).toBeInTheDocument();
  });

  it("closes lesson mode on permission loss, re-grant, and window blur", () => {
    const { rerender } = render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Режим занятия" }));

    rerender(<App readOnly />);
    expandToolbar();
    expect(
      screen.queryByRole("toolbar", { name: "Инструменты режима занятия" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Режим занятия" }),
    ).toBeDisabled();

    rerender(<App />);
    expandToolbar();
    expect(
      screen.queryByRole("toolbar", { name: "Инструменты режима занятия" }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Режим занятия" }));
    fireEvent(window, new Event("blur"));
    expect(
      screen.queryByRole("toolbar", { name: "Инструменты режима занятия" }),
    ).not.toBeInTheDocument();
  });

  it("continues lesson mode when fullscreen is unavailable", () => {
    const onCommandCommitted = vi.fn();
    render(<App onCommandCommitted={onCommandCommitted} />);
    fireEvent.click(screen.getByRole("button", { name: "Режим занятия" }));
    fireEvent.click(screen.getByRole("button", { name: "На весь экран" }));

    expect(
      screen.getByRole("toolbar", { name: "Инструменты режима занятия" }),
    ).toBeInTheDocument();
    expect(onCommandCommitted).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: "Завершить режим занятия" }),
    );
    expandToolbar();
    expect(
      screen.getByRole("button", { name: "Режим занятия" }),
    ).toBeInTheDocument();
  });

  it("erases multiple pen strokes as one undoable history entry", () => {
    render(<App />);

    fireEvent.keyDown(window, { code: "KeyP", key: "p" });
    fireEvent.click(screen.getByRole("button", { name: "Завершить жест" }));
    fireEvent.click(screen.getByRole("button", { name: "Завершить жест" }));
    expect(screen.getByTestId("object-count")).toHaveTextContent("2 объекта");
    expect(screen.getByTestId("history-depth")).toHaveTextContent("2/0");

    fireEvent.keyDown(window, { code: "KeyX", key: "x" });
    fireEvent.click(screen.getByRole("button", { name: "Завершить жест" }));
    expect(screen.getByTestId("object-count")).toHaveTextContent("0 объекта");
    expect(screen.getByTestId("history-depth")).toHaveTextContent("3/0");

    fireEvent.keyDown(window, { ctrlKey: true, key: "z" });
    expect(screen.getByTestId("object-count")).toHaveTextContent("2 объекта");
    expect(screen.getByTestId("history-depth")).toHaveTextContent("2/1");
  });

  it("commits mixed erasing through the App controller and restores it with one undo", () => {
    const base = createInitialDocument();
    const strokeId = boardObjectId("object:eraser-mixed-stroke");
    const textId = boardObjectId("object:eraser-mixed-text");
    const lockedId = boardObjectId("object:eraser-mixed-locked");
    const samples = Array.from({ length: 11 }, (_value, index) => ({
      point: { x: index * 10, y: 50 },
      pressure: 0.5,
      timestampMs: index * 8,
    }));
    const stroke: BoardObject = {
      groupId: null,
      id: strokeId,
      ink: createVectorInkData(samples, false),
      kind: "drawing.pen-stroke",
      locked: false,
      points: samples.map(({ point }) => point),
      position: { x: 0, y: 0 },
      rotation: 0,
      scale: { x: 1, y: 1 },
      source: { kind: "user" },
      style: {
        fill: null,
        opacity: 1,
        stroke: "#111827",
        strokeWidth: 3,
      },
      visible: true,
    };
    const text: BoardObject = {
      groupId: null,
      id: textId,
      kind: "drawing.text",
      locked: false,
      position: { x: 38, y: 38 },
      rotation: 0,
      scale: { x: 1, y: 1 },
      source: { kind: "user" },
      style: {
        fill: null,
        opacity: 1,
        stroke: "#111827",
        strokeWidth: 2,
      },
      text: "Удалить",
      visible: true,
    };
    const locked: BoardObject = {
      ...text,
      id: lockedId,
      locked: true,
      position: { x: 48, y: 48 },
      text: "Оставить",
    };
    const initialDocument = {
      ...base,
      objects: {
        [lockedId]: locked,
        [strokeId]: stroke,
        [textId]: text,
      },
      order: [strokeId, textId, lockedId],
    };
    const onDocumentChange = vi.fn<(document: BoardDocument) => void>();

    render(
      <App
        initialDocument={initialDocument}
        onDocumentChange={onDocumentChange}
      />,
    );

    fireEvent.keyDown(window, { code: "KeyX", key: "x" });
    fireEvent.click(screen.getByRole("button", { name: "Завершить жест" }));

    const erased = onDocumentChange.mock.calls.at(-1)?.[0];
    expect(erased?.objects[textId]).toBeUndefined();
    expect(erased?.objects[lockedId]).toMatchObject({
      id: lockedId,
      locked: true,
    });
    expect(
      erased?.order.filter(
        (id) => erased.objects[id]?.kind === "drawing.pen-stroke",
      ),
    ).toHaveLength(2);
    expect(screen.getByTestId("history-depth")).toHaveTextContent("1/0");

    fireEvent.keyDown(window, { ctrlKey: true, key: "z" });

    const restored = onDocumentChange.mock.calls.at(-1)?.[0];
    expect(restored?.objects[textId]).toMatchObject({ id: textId });
    expect(restored?.objects[lockedId]).toMatchObject({
      id: lockedId,
      locked: true,
    });
    expect(
      restored?.order.filter(
        (id) => restored.objects[id]?.kind === "drawing.pen-stroke",
      ),
    ).toEqual([strokeId]);
    expect(screen.getByTestId("history-depth")).toHaveTextContent("0/1");
  });

  it("exposes board export through a dedicated toolbar icon", () => {
    const onExportPdfSnapshot = vi.fn();
    const onExportPngSnapshot = vi.fn();
    const onExportSvgSnapshot = vi.fn();
    render(
      <App
        onExportPdfSnapshot={onExportPdfSnapshot}
        onExportPngSnapshot={onExportPngSnapshot}
        onExportSvgSnapshot={onExportSvgSnapshot}
      />,
    );

    const exportButton = screen.getByRole("button", { name: "Экспорт доски" });
    expect(exportButton).toHaveAttribute("aria-haspopup", "menu");
    fireEvent.click(exportButton);

    expect(
      screen.getByRole("menu", { name: "Форматы экспорта" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "PNG — изображение" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "PDF — документ" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "SVG — вектор" }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("menuitem", { name: "PNG — изображение" }),
    );
    expect(onExportPngSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({ id: "document:local-board" }),
    );
    expect(
      screen.queryByRole("menu", { name: "Форматы экспорта" }),
    ).not.toBeInTheDocument();
  });

  it("exports the latest committed board as PDF with the physical Shift+S chord", () => {
    const onExportPdfSnapshot = vi.fn<(document: BoardDocument) => void>();
    const onDocumentChange = vi.fn<(document: BoardDocument) => void>();
    render(
      <App
        onDocumentChange={onDocumentChange}
        onExportPdfSnapshot={onExportPdfSnapshot}
      />,
    );

    fireEvent.keyDown(window, { code: "KeyL", key: "l" });
    fireEvent.click(screen.getByRole("button", { name: "Завершить жест" }));
    const chord = { code: "KeyS", key: "Ы", shiftKey: true };
    expect(fireEvent.keyDown(window, chord)).toBe(false);
    expect(onExportPdfSnapshot).toHaveBeenCalledTimes(1);
    const latestDocument = onDocumentChange.mock.calls.at(-1)?.[0];
    expect(latestDocument?.order).toHaveLength(1);
    expect(onExportPdfSnapshot).toHaveBeenCalledWith(latestDocument);
    fireEvent.keyDown(window, { ...chord, repeat: true });
    fireEvent.keyDown(window, { ...chord, isComposing: true });
    fireEvent.keyDown(
      screen.getByRole("spinbutton", { name: "Толщина инструмента" }),
      chord,
    );
    expect(onExportPdfSnapshot).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: "?", shiftKey: true });
    expect(screen.getByText("Shift+S")).toBeInTheDocument();
    fireEvent.keyDown(window, chord);
    expect(onExportPdfSnapshot).toHaveBeenCalledTimes(1);
  });

  it("only exports from a read-only board when the export capability is provided", () => {
    const onExportPdfSnapshot = vi.fn();
    const { rerender } = render(
      <App readOnly onExportPdfSnapshot={onExportPdfSnapshot} />,
    );
    const chord = { code: "KeyS", key: "S", shiftKey: true };
    expect(fireEvent.keyDown(window, chord)).toBe(false);
    expect(onExportPdfSnapshot).toHaveBeenCalledTimes(1);

    rerender(<App readOnly />);
    expect(fireEvent.keyDown(window, chord)).toBe(true);
    expect(onExportPdfSnapshot).toHaveBeenCalledTimes(1);
  });

  it("composes a drawing gesture into one document command", () => {
    render(<App />);

    fireEvent.keyDown(window, { key: "r" });
    fireEvent.click(screen.getByRole("button", { name: "Завершить жест" }));

    expect(screen.getByTestId("object-count")).toHaveTextContent("1 объекта");
    expect(screen.getByTestId("interaction-state")).toHaveTextContent("idle");
  });

  it("publishes pen motion as imperative ephemeral deltas before the durable command", async () => {
    const onInkPreviewChange = vi.fn();
    render(<App onInkPreviewChange={onInkPreviewChange} />);

    fireEvent.keyDown(window, { key: "p" });
    fireEvent.click(screen.getByRole("button", { name: "Провести указкой" }));
    await waitFor(() =>
      expect(onInkPreviewChange).toHaveBeenCalledWith(
        expect.objectContaining({
          phase: "start",
          points: [{ x: 10, y: 20 }],
        }),
      ),
    );
    await waitFor(() =>
      expect(onInkPreviewChange).toHaveBeenCalledWith(
        expect.objectContaining({
          phase: "update",
          points: [{ x: 70, y: 80 }],
        }),
      ),
    );
    expect(screen.getByTestId("object-count")).toHaveTextContent("0 объекта");

    fireEvent.click(screen.getByRole("button", { name: "Отпустить указку" }));
    await waitFor(() =>
      expect(onInkPreviewChange).toHaveBeenLastCalledWith(
        expect.objectContaining({ phase: "end" }),
      ),
    );
    expect(screen.getByTestId("object-count")).toHaveTextContent("1 объекта");
  });

  it("publishes cancellation for an aborted imperative pen preview", async () => {
    const onInkPreviewChange = vi.fn();
    render(<App onInkPreviewChange={onInkPreviewChange} />);

    fireEvent.keyDown(window, { key: "p" });
    fireEvent.click(screen.getByRole("button", { name: "Провести указкой" }));
    await waitFor(() =>
      expect(onInkPreviewChange).toHaveBeenCalledWith(
        expect.objectContaining({ phase: "start" }),
      ),
    );

    fireEvent.click(screen.getByRole("button", { name: "Сбросить указку" }));
    await waitFor(() =>
      expect(onInkPreviewChange).toHaveBeenLastCalledWith(
        expect.objectContaining({ phase: "cancel" }),
      ),
    );
    expect(screen.getByTestId("object-count")).toHaveTextContent("0 объекта");
  });

  it("exposes a vertical toolbar and navigates its actions with arrow keys", () => {
    render(<App />);

    const toolbar = screen.getByRole("toolbar", { name: "Инструменты доски" });
    expect(toolbar).toHaveAttribute("aria-orientation", "vertical");
    const pan = screen.getByRole("button", { name: /^Перемещение/ });
    const selection = screen.getByRole("button", { name: "Выделение" });
    const settings = screen.getByRole("button", { name: "Настройки доски" });

    pan.focus();
    fireEvent.keyDown(pan, { key: "ArrowDown" });
    expect(selection).toHaveFocus();
    fireEvent.keyDown(selection, { key: "ArrowUp" });
    expect(pan).toHaveFocus();
    fireEvent.keyDown(pan, { key: "End" });
    expect(settings).toHaveFocus();
    fireEvent.keyDown(settings, { key: "Home" });
    expect(pan).toHaveFocus();
    fireEvent.keyDown(pan, { key: "Escape" });
    expect(
      screen.getByRole("button", { name: "Развернуть инструменты" }),
    ).toHaveFocus();
  });

  it("opens every compact tool menu exclusively and closes it with Escape", () => {
    render(<App />);

    const expected = [
      ["Выделение", "Меню выделения"],
      ["Рисование", "Меню рисования"],
      ["Математика", "Меню математики"],
      ["ИИ-инструменты", "Меню ИИ"],
      ["Медиа", "Меню медиа"],
    ] as const;
    for (const [trigger, menu] of expected) {
      fireEvent.click(screen.getByRole("button", { name: trigger }));
      expect(screen.getByRole("menu", { name: menu })).toBeInTheDocument();
      expect(screen.getAllByRole("menu")).toHaveLength(1);
    }
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("keeps regular polygons available through their keyboard shortcut", () => {
    const onCommandCommitted = vi.fn();
    render(<App onCommandCommitted={onCommandCommitted} />);

    fireEvent.keyDown(window, { key: "n" });
    fireEvent.click(screen.getByRole("button", { name: "Завершить жест" }));
    const firstCommand = onCommandCommitted.mock.calls[0]?.[0] as {
      readonly objects: readonly {
        readonly kind: string;
        readonly points: readonly unknown[];
      }[];
    };
    expect(firstCommand.objects[0]).toMatchObject({
      kind: "drawing.pen-stroke",
    });
    expect(firstCommand.objects[0]?.points).toHaveLength(6);
  });

  it("applies physical stroke-style shortcuts to the next drawing", () => {
    const onCommandCommitted = vi.fn();
    render(<App onCommandCommitted={onCommandCommitted} />);

    fireEvent.keyDown(window, { code: "KeyL", key: "l" });
    fireEvent.keyDown(window, {
      code: "Digit2",
      key: "@",
      shiftKey: true,
    });
    fireEvent.click(screen.getByRole("button", { name: "Завершить жест" }));
    expect(onCommandCommitted.mock.calls.at(-1)?.[0]).toMatchObject({
      objects: [{ style: { strokeStyle: "dashed", strokeWidth: 1 } }],
    });

    fireEvent.keyDown(window, { code: "Digit7", key: "?", shiftKey: true });
    expect(
      screen.queryByRole("dialog", { name: "Горячие клавиши" }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Завершить жест" }));
    expect(onCommandCommitted.mock.calls.at(-1)?.[0]).toMatchObject({
      objects: [{ style: { strokeStyle: "hand-pen" } }],
    });

    const width = screen.getByRole("spinbutton", {
      name: "Толщина инструмента",
    });
    fireEvent.keyDown(width, { code: "Digit5", key: "%", shiftKey: true });
    fireEvent.click(screen.getByRole("button", { name: "Завершить жест" }));
    expect(onCommandCommitted.mock.calls.at(-1)?.[0]).toMatchObject({
      objects: [{ style: { strokeStyle: "hand-pen" } }],
    });
  });

  it("uses an ephemeral laser pointer without changing the document", () => {
    render(<App />);
    const canvas = screen.getByRole("application", {
      name: "Бесконечное полотно TutorBoard",
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Лазерная указка (K)" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Навести указку" }));
    expect(canvas).toHaveAttribute("data-laser-active", "true");
    expect(canvas).toHaveAttribute("data-laser-point", "70,80");
    fireEvent.click(screen.getByRole("button", { name: "Провести указкой" }));
    expect(canvas).toHaveAttribute("data-laser-trail-points", "2");
    expect(canvas).toHaveAttribute("data-laser-trail-opacity", "1");
    fireEvent.click(screen.getByRole("button", { name: "Отпустить указку" }));
    expect(canvas).toHaveAttribute("data-laser-trail-points", "2");
    expect(screen.getByTestId("object-count")).toHaveTextContent("0 объекта");

    fireEvent.keyDown(window, { key: "h" });
    expect(canvas).toHaveAttribute("data-laser-active", "false");
    expect(canvas).toHaveAttribute("data-laser-point", "none");
    expect(canvas).toHaveAttribute("data-laser-trail-points", "0");
  });

  it("exposes PDF export and board sharing from document settings", () => {
    const onExportPdfSnapshot = vi.fn();
    const onShareBoard = vi.fn();
    render(
      <App
        onExportPdfSnapshot={onExportPdfSnapshot}
        onShareBoard={onShareBoard}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Настройки доски" }));
    fireEvent.click(screen.getByRole("button", { name: "Сохранить PDF" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Копировать ссылку на доску" }),
    );
    expect(onExportPdfSnapshot).toHaveBeenCalledTimes(1);
    expect(onShareBoard).toHaveBeenCalledTimes(1);
  });

  it("emits successful mutations with the authenticated command actor", () => {
    const onCommandCommitted = vi.fn();
    render(
      <App
        commandActorId={actorId("user:server-tutor")}
        historyEnabled={false}
        onCommandCommitted={onCommandCommitted}
      />,
    );

    fireEvent.keyDown(window, { key: "r" });
    fireEvent.click(screen.getByRole("button", { name: "Завершить жест" }));

    expect(onCommandCommitted).toHaveBeenCalledTimes(1);
    expect(onCommandCommitted.mock.calls[0]?.[0]).toMatchObject({
      actorId: "user:server-tutor",
      kind: "core.objects.add",
    });
    expect(screen.getByRole("button", { name: /Отменить/ })).toBeDisabled();
  });

  it("undoes and redoes one completed gesture as one history item", () => {
    render(<App />);

    fireEvent.keyDown(window, { key: "r" });
    fireEvent.click(screen.getByRole("button", { name: "Завершить жест" }));
    expect(screen.getByTestId("history-depth")).toHaveTextContent("1/0");

    fireEvent.click(screen.getByRole("button", { name: /Отменить/ }));
    expect(screen.getByTestId("object-count")).toHaveTextContent("0 объекта");
    expect(screen.getByTestId("history-depth")).toHaveTextContent("0/1");

    fireEvent.keyDown(window, { ctrlKey: true, key: "z", shiftKey: true });
    expect(screen.getByTestId("object-count")).toHaveTextContent("1 объекта");
    expect(screen.getByTestId("history-depth")).toHaveTextContent("1/0");
  });

  it("undoes through focused settings controls", () => {
    render(<App />);
    fireEvent.keyDown(window, { key: "r" });
    fireEvent.click(screen.getByRole("button", { name: "Завершить жест" }));
    expect(screen.getByTestId("history-depth")).toHaveTextContent("1/0");

    fireEvent.click(screen.getByRole("button", { name: "Настройки доски" }));
    const dialog = screen.getByRole("dialog", { name: "Настройки доски" });
    const select = screen.getByRole("combobox", {
      name: "Количество сохраняемых действий Undo",
    });
    select.focus();

    expect(fireEvent.keyDown(select, { key: "z", ctrlKey: true })).toBe(false);
    expect(screen.getByTestId("history-depth")).toHaveTextContent("0/1");
    expect(screen.getByTestId("object-count")).toHaveTextContent("0 объекта");
    expect(dialog).toBeInTheDocument();
    expect(select).toHaveFocus();

    const redoHandled = fireEvent.keyDown(select, {
      key: "Z",
      ctrlKey: true,
      shiftKey: true,
    });
    expect(redoHandled).toBe(false);
    expect(screen.getByTestId("history-depth")).toHaveTextContent("1/0");
    expect(screen.getByTestId("object-count")).toHaveTextContent("1 объекта");
    expect(dialog).toBeInTheDocument();
  });

  it("undoes through the shortcuts dialog", () => {
    render(<App />);
    fireEvent.keyDown(window, { key: "p" });
    fireEvent.click(screen.getByRole("button", { name: "Завершить жест" }));

    fireEvent.keyDown(window, { key: "?", shiftKey: true });
    const dialog = screen.getByRole("dialog", { name: "Горячие клавиши" });
    const close = screen.getByRole("button", {
      name: "Закрыть горячие клавиши",
    });
    close.focus();

    expect(fireEvent.keyDown(close, { key: "z", metaKey: true })).toBe(false);
    expect(screen.getByTestId("object-count")).toHaveTextContent("0 объекта");
    expect(dialog).toBeInTheDocument();
    expect(fireEvent.keyDown(close, { key: "y", ctrlKey: true })).toBe(false);
    expect(screen.getByTestId("object-count")).toHaveTextContent("1 объекта");
    expect(dialog).toBeInTheDocument();
  });

  it("undoes from a focused inline text editor", () => {
    render(<App />);
    fireEvent.click(
      screen.getByRole("button", { name: "Открыть меню холста" }),
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "Текст" }));
    const editor = screen.getByRole("textbox", {
      name: "Редактор текста на доске",
    });
    fireEvent.change(editor, { target: { value: "Заметка" } });
    fireEvent.blur(editor);
    expect(screen.getByTestId("history-depth")).toHaveTextContent("1/0");

    const selectedEditor = screen.getByRole("textbox", {
      name: "Редактор выбранного текста",
    });
    selectedEditor.focus();
    const undoHandled = fireEvent.keyDown(selectedEditor, {
      key: "z",
      ctrlKey: true,
    });
    expect(undoHandled).toBe(false);
    expect(screen.getByTestId("history-depth")).toHaveTextContent("0/1");
    expect(screen.getByTestId("object-count")).toHaveTextContent("0 объекта");
  });

  it("defaults to five Undo actions, applies a smaller limit immediately and persists it", () => {
    window.localStorage.removeItem(undoHistoryLimitStorageKey);
    try {
      render(<App />);
      fireEvent.keyDown(window, { key: "r" });
      for (let step = 0; step < 8; step += 1) {
        fireEvent.click(screen.getByRole("button", { name: "Завершить жест" }));
      }
      expect(screen.getByTestId("history-depth")).toHaveTextContent("5/0");

      fireEvent.click(screen.getByRole("button", { name: "Настройки доски" }));
      const select = screen.getByRole("combobox", {
        name: "Количество сохраняемых действий Undo",
      });
      expect(select).toHaveValue("5");
      fireEvent.change(select, { target: { value: "3" } });
      expect(select).toHaveValue("3");
      expect(screen.getByTestId("history-depth")).toHaveTextContent("3/0");
      expect(screen.getByTestId("object-count")).toHaveTextContent("8 объекта");
      expect(window.localStorage.getItem(undoHistoryLimitStorageKey)).toBe("3");
      fireEvent.click(
        screen.getByRole("button", { name: "Закрыть настройки доски" }),
      );

      for (let step = 0; step < 3; step += 1) {
        fireEvent.click(screen.getByRole("button", { name: /Отменить/ }));
      }
      expect(screen.getByTestId("history-depth")).toHaveTextContent("0/3");
      expect(screen.getByTestId("object-count")).toHaveTextContent("5 объекта");
    } finally {
      window.localStorage.removeItem(undoHistoryLimitStorageKey);
    }
  });

  it("automatically accepts and atomically undoes a recognized Smart Ink figure", () => {
    render(<App />);

    chooseTool("ИИ-инструменты", "Smart Ink (I)");
    fireEvent.click(screen.getByRole("button", { name: "Завершить жест" }));

    expect(
      screen.queryByRole("complementary", {
        name: "Предложение Smart Ink",
      }),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("object-count")).toHaveTextContent("1 объекта");
    expect(screen.getByText("drawing.line")).toBeInTheDocument();
    expect(screen.getByTestId("history-depth")).toHaveTextContent("2/0");

    fireEvent.keyDown(window, { ctrlKey: true, key: "z" });
    expect(screen.getByText("drawing.pen-stroke")).toBeInTheDocument();
    expect(screen.getByTestId("history-depth")).toHaveTextContent("1/1");
  });

  it("captures, recognizes, builds and atomically undoes a handwritten function", async () => {
    const onCommandCommitted = vi.fn();
    const recognizer = createFakeMathInkRecognizer({
      result: {
        candidates: [
          {
            confidence: 0.98,
            expression: "x^2-1",
            format: "plot-expression",
          },
        ],
        diagnostics: [],
        recognizerId: "test.handwriting",
        recognizerVersion: "1",
        schemaVersion: mathInkRecognitionResultSchemaVersion,
        status: "recognized",
      },
    });
    render(
      <App
        mathInkRecognizer={recognizer}
        onCommandCommitted={onCommandCommitted}
      />,
    );

    chooseTool("ИИ-инструменты", "Рукописная функция (F)");
    fireEvent.click(screen.getByRole("button", { name: "Завершить жест" }));
    fireEvent.click(screen.getByRole("button", { name: "Завершить жест" }));
    expect(screen.getByText("Штрихов: 2")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Распознать" }));
    await waitFor(() =>
      expect(screen.getByRole("textbox", { name: "Функция y =" })).toHaveValue(
        "x^2-1",
      ),
    );
    expect(screen.getByTestId("object-count")).toHaveTextContent("2 объекта");
    expect(recognizer.getRequests()).toHaveLength(1);

    fireEvent.change(screen.getByRole("textbox", { name: "Функция y =" }), {
      target: { value: "a*x^2+b" },
    });
    expect(screen.getByText("a, b")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Построить график" }));

    expect(screen.getByTestId("object-count")).toHaveTextContent("1 объекта");
    expect(screen.getByText("math.coordinate-plot")).toBeInTheDocument();
    expect(onCommandCommitted.mock.calls.at(-1)?.[0]).toMatchObject({
      kind: "core.objects.replace",
    });
    expect(screen.getByTestId("history-depth")).toHaveTextContent("2/0");

    fireEvent.keyDown(window, { ctrlKey: true, key: "z" });
    expect(screen.getByTestId("object-count")).toHaveTextContent("2 объекта");
    expect(screen.getAllByText("drawing.pen-stroke")).toHaveLength(2);
    expect(screen.getByTestId("history-depth")).toHaveTextContent("1/1");
  });

  it("copies, pastes and cuts a deterministic selection closure", () => {
    render(<App />);

    fireEvent.keyDown(window, { key: "r" });
    fireEvent.click(screen.getByRole("button", { name: "Завершить жест" }));
    chooseTool("Выделение", "Выделение (V)");
    fireEvent.click(
      screen.getByRole("button", { name: "Переместить выделение" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Настройки доски" }));
    fireEvent.click(screen.getByRole("button", { name: "Копировать" }));
    fireEvent.click(screen.getByRole("button", { name: "Вставить" }));

    expect(screen.getByTestId("object-count")).toHaveTextContent("2 объекта");
    expect(screen.getByText("Вставлено: 1")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Вырезать" }));
    expect(screen.getByTestId("object-count")).toHaveTextContent("1 объекта");
  });

  it("creates text, pastes and clears the board from the canvas menu", () => {
    render(<App />);

    fireEvent.click(
      screen.getByRole("button", { name: "Открыть меню холста" }),
    );
    const menu = screen.getByRole("menu", { name: "Меню холста" });
    expect(menu).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Вставить" })).toBeDisabled();
    expect(
      screen.getByRole("menuitem", { name: "Очистить холст" }),
    ).toBeEnabled();

    fireEvent.click(screen.getByRole("menuitem", { name: "Текст" }));
    expect(screen.getByTestId("object-count")).toHaveTextContent("0 объекта");
    const textEditor = screen.getByRole("textbox", {
      name: "Редактор текста на доске",
    });
    expect(textEditor).toHaveValue("Новый текст");
    fireEvent.change(textEditor, { target: { value: "Новая заметка" } });
    expect(screen.getByTestId("object-count")).toHaveTextContent("0 объекта");
    fireEvent.blur(textEditor);
    expect(screen.getByTestId("object-count")).toHaveTextContent("1 объекта");
    expect(screen.getByText("drawing.text")).toBeInTheDocument();

    fireEvent.keyDown(window, { ctrlKey: true, key: "c" });
    fireEvent.click(
      screen.getByRole("button", { name: "Открыть меню холста" }),
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "Вставить" }));
    expect(screen.getByTestId("object-count")).toHaveTextContent("2 объекта");

    fireEvent.click(
      screen.getByRole("button", { name: "Открыть меню холста" }),
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "Очистить холст" }));
    const dialog = screen.getByRole("alertdialog", { name: "Очистить холст?" });
    expect(dialog).toHaveTextContent("Будут удалены все объекты (2)");
    fireEvent.click(screen.getByRole("button", { name: "Отмена" }));
    expect(screen.getByTestId("object-count")).toHaveTextContent("2 объекта");

    fireEvent.click(
      screen.getByRole("button", { name: "Открыть меню холста" }),
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "Очистить холст" }));
    fireEvent.click(screen.getByRole("radio", { name: /Обычная очистка/ }));
    fireEvent.click(screen.getByRole("button", { name: /^Очистить$/ }));
    expect(screen.getByTestId("object-count")).toHaveTextContent("0 объекта");
    fireEvent.keyDown(window, { ctrlKey: true, key: "z" });
    expect(screen.getByTestId("object-count")).toHaveTextContent("2 объекта");
  });

  it("refuses shared reversible clear before mutation if atomic Undo is unavailable", () => {
    const onCommitted = vi.fn();
    const canRestoreClear = vi.fn(() => false);
    render(
      <App
        historyEnabled={false}
        canRestoreClear={canRestoreClear}
        onCommandCommitted={onCommitted}
      />,
    );
    fireEvent.keyDown(window, { code: "KeyR", key: "r" });
    fireEvent.click(screen.getByRole("button", { name: "Завершить жест" }));
    expect(screen.getByTestId("object-count")).toHaveTextContent("1 объекта");

    fireEvent.click(
      screen.getByRole("button", { name: "Открыть меню холста" }),
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "Очистить холст" }));
    fireEvent.click(screen.getByRole("radio", { name: /Обычная очистка/ }));
    onCommitted.mockClear();
    fireEvent.click(screen.getByRole("button", { name: /^Очистить$/ }));
    expect(canRestoreClear).toHaveBeenCalledOnce();
    expect(onCommitted).not.toHaveBeenCalled();
    expect(screen.getByTestId("object-count")).toHaveTextContent("1 объекта");
    expect(screen.getByRole("alertdialog")).toHaveTextContent(
      "Невозможно гарантировать Undo для этой очистки.",
    );

    fireEvent.click(screen.getByRole("radio", { name: /Полный сброс/ }));
    fireEvent.click(screen.getByRole("button", { name: /^Очистить$/ }));
    expect(screen.getByTestId("object-count")).toHaveTextContent("0 объекта");
    expect(onCommitted).toHaveBeenCalledTimes(1);
  });

  it("full reset discards Undo and works on empty boards", () => {
    vi.mocked(discardClearedBoardEmbeddedImages).mockClear();
    const onFullResetCommitted = vi.fn();
    render(<App onFullResetCommitted={onFullResetCommitted} />);
    fireEvent.keyDown(window, { code: "KeyR", key: "r" });
    fireEvent.click(screen.getByRole("button", { name: "Завершить жест" }));
    expect(screen.getByTestId("object-count")).toHaveTextContent("1 объекта");
    expect(screen.getByTestId("history-depth")).toHaveTextContent("1/0");

    fireEvent.click(
      screen.getByRole("button", { name: "Открыть меню холста" }),
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "Очистить холст" }));
    expect(
      screen.getByRole("radio", { name: /Полный сброс \(по умолчанию\)/ }),
    ).toBeChecked();
    expect(screen.getByRole("alertdialog")).toHaveTextContent(
      "Восстановить удалённые объекты через Undo нельзя",
    );
    fireEvent.click(screen.getByRole("button", { name: "Очистить" }));
    expect(screen.getByTestId("object-count")).toHaveTextContent("0 объекта");
    expect(screen.getByTestId("history-depth")).toHaveTextContent("0/0");
    expect(onFullResetCommitted).toHaveBeenCalledTimes(1);
    expect(discardClearedBoardEmbeddedImages).toHaveBeenCalledWith(new Set());
    fireEvent.keyDown(window, { ctrlKey: true, key: "z" });
    expect(screen.getByTestId("object-count")).toHaveTextContent("0 объекта");

    // A reversible clear can leave heavy Undo snapshots behind.
    fireEvent.keyDown(window, { code: "KeyR", key: "r" });
    fireEvent.click(screen.getByRole("button", { name: "Завершить жест" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Открыть меню холста" }),
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "Очистить холст" }));
    fireEvent.click(screen.getByRole("radio", { name: /Обычная очистка/ }));
    fireEvent.click(screen.getByRole("button", { name: "Очистить" }));
    expect(screen.getByTestId("object-count")).toHaveTextContent("0 объекта");
    expect(screen.getByTestId("history-depth")).not.toHaveTextContent("0/0");

    // Full reset remains available on the empty board and releases its history.
    const oldStage = screen.getByRole("application", {
      name: "Бесконечное полотно TutorBoard",
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Открыть меню холста" }),
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "Очистить холст" }));
    expect(
      screen.getByRole("radio", { name: /Обычная очистка/ }),
    ).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Очистить" }));
    expect(onFullResetCommitted).toHaveBeenCalledTimes(2);
    expect(
      screen.getByRole("application", {
        name: "Бесконечное полотно TutorBoard",
      }),
    ).not.toBe(oldStage);
    expect(screen.getByTestId("history-depth")).toHaveTextContent("0/0");
  });

  it("restores read-only guest bookmarks through local camera without document mutations", () => {
    const onCommandCommitted = vi.fn();
    const onDocumentChange = vi.fn();
    render(
      <App
        commandActorId={actorId("actor:bookmark-guest")}
        onCommandCommitted={onCommandCommitted}
        onDocumentChange={onDocumentChange}
        readOnly
      />,
    );
    enableBookmarksForTest();
    fireEvent.click(
      screen.getByRole("button", { name: "Переместить камеру тест" }),
    );
    expect(screen.getByTestId("mock-stage-camera")).toHaveTextContent(
      "321,-200,2",
    );
    fireEvent.click(screen.getByRole("button", { name: "Закладки областей" }));
    fireEvent.change(
      screen.getByRole("textbox", { name: "Название новой области" }),
      {
        target: { value: "Задача 1" },
      },
    );
    fireEvent.click(screen.getByRole("button", { name: "Сохранить область" }));
    fireEvent.click(screen.getByRole("button", { name: "Закладки областей" }));

    fireEvent.click(
      screen.getByRole("button", { name: "Изменить камеру тест" }),
    );
    expect(screen.getByTestId("mock-stage-camera")).toHaveTextContent(
      "850,-15,1.25",
    );
    fireEvent.click(screen.getByRole("button", { name: "Закладки областей" }));
    fireEvent.click(screen.getByRole("button", { name: "Перейти: Задача 1" }));

    expect(screen.getByTestId("mock-stage-camera")).toHaveTextContent(
      "321,-200,2",
    );
    fireEvent.click(screen.getByRole("button", { name: "Настройки доски" }));
    expect(screen.getByText("200%")).toBeInTheDocument();
    expect(onCommandCommitted).not.toHaveBeenCalled();
    expect(onDocumentChange).toHaveBeenCalledTimes(1);
  });

  it("cancels an active text draft when write access becomes read-only", async () => {
    const { rerender } = render(<App />);

    fireEvent.click(
      screen.getByRole("button", { name: "Открыть меню холста" }),
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "Текст" }));
    const editor = screen.getByRole("textbox", {
      name: "Редактор текста на доске",
    });
    fireEvent.change(editor, { target: { value: "Несохранённый черновик" } });
    expect(screen.getByTestId("object-count")).toHaveTextContent("0 объекта");

    rerender(<App readOnly />);

    await waitFor(() =>
      expect(
        screen.queryByRole("textbox", { name: "Редактор текста на доске" }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByTestId("object-count")).toHaveTextContent("0 объекта");
    expect(screen.getByTestId("history-depth")).toHaveTextContent("0/0");
  });

  it("drops an unsaved selected-text draft when write access becomes read-only", async () => {
    const onDocumentChange = vi.fn<(document: BoardDocument) => void>();
    const { rerender } = render(<App onDocumentChange={onDocumentChange} />);

    fireEvent.click(
      screen.getByRole("button", { name: "Открыть меню холста" }),
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "Текст" }));
    const placementEditor = screen.getByRole("textbox", {
      name: "Редактор текста на доске",
    });
    fireEvent.change(placementEditor, {
      target: { value: "Сохранённый текст" },
    });
    fireEvent.blur(placementEditor);
    expect(screen.getByTestId("history-depth")).toHaveTextContent("1/0");

    const selectedEditor = screen.getByRole("textbox", {
      name: "Редактор выбранного текста",
    });
    fireEvent.change(selectedEditor, {
      target: { value: "Несохранённое изменение" },
    });
    expect(selectedEditor).toHaveValue("Несохранённое изменение");

    rerender(<App onDocumentChange={onDocumentChange} readOnly />);

    await waitFor(() =>
      expect(
        screen.queryByRole("textbox", { name: "Редактор выбранного текста" }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByTestId("history-depth")).toHaveTextContent("1/0");
    const latestDocument = onDocumentChange.mock.calls.at(-1)?.[0];
    expect(
      Object.values(latestDocument?.objects ?? {}).find(
        (object) => object?.kind === "drawing.text",
      ),
    ).toMatchObject({ text: "Сохранённый текст" });
  });

  it("reports document changes and visible persistence status", () => {
    const onDocumentChange = vi.fn();
    render(
      <App
        onDocumentChange={onDocumentChange}
        persistenceStatus={{ kind: "saved", label: "Сохранено локально" }}
      />,
    );

    expect(onDocumentChange).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("persistence-status")).toHaveTextContent(
      "Сохранено локально",
    );
  });

  it("applies a synchronized document without remounting transient UI", async () => {
    const initialDocument = createInitialDocument();
    const synchronizedDocument = {
      ...initialDocument,
      title: "Remote lesson title",
      updatedAt: new Date(
        Date.parse(initialDocument.updatedAt) + 1_000,
      ).toISOString(),
    };
    const onDocumentChange = vi.fn();
    const { rerender } = render(
      <App
        historyEnabled={false}
        initialDocument={initialDocument}
        onDocumentChange={onDocumentChange}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Настройки доски" }));
    expect(
      screen.getByRole("dialog", { name: "Настройки доски" }),
    ).toBeInTheDocument();

    rerender(
      <App
        historyEnabled={false}
        initialDocument={synchronizedDocument}
        onDocumentChange={onDocumentChange}
      />,
    );

    await waitFor(() =>
      expect(onDocumentChange).toHaveBeenLastCalledWith(synchronizedDocument),
    );
    expect(
      screen.getByRole("dialog", { name: "Настройки доски" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Remote lesson title")).toBeInTheDocument();
  });

  it("releases renderer resources on a remote clear while keeping workspace UI and restore usable", async () => {
    vi.mocked(discardClearedBoardEmbeddedImages).mockClear();
    const base = createInitialDocument();
    const textId = boardObjectId("object:remote-clear");
    const text: BoardObject = {
      groupId: null,
      id: textId,
      kind: "drawing.text",
      locked: false,
      position: { x: 45, y: 60 },
      rotation: 0,
      scale: { x: 1, y: 1 },
      source: { kind: "user" },
      style: {
        fill: null,
        opacity: 1,
        stroke: "#111827",
        strokeWidth: 2,
      },
      text: "Remote content",
      visible: true,
    };
    const populated: BoardDocument = {
      ...base,
      objects: { [textId]: text },
      order: [textId],
    };
    const cleared: BoardDocument = {
      ...populated,
      objects: {},
      order: [],
    };
    const view = render(
      <App historyEnabled={false} initialDocument={populated} />,
    );
    const originalStage = screen.getByRole("application", {
      name: "Бесконечное полотно TutorBoard",
    });
    fireEvent.click(screen.getByRole("button", { name: "Настройки доски" }));

    view.rerender(<App historyEnabled={false} initialDocument={cleared} />);
    await waitFor(() =>
      expect(screen.getByTestId("object-count")).toHaveTextContent("0 объекта"),
    );
    expect(discardClearedBoardEmbeddedImages).toHaveBeenCalledWith(new Set());
    await waitFor(() =>
      expect(
        screen.getByRole("application", {
          name: "Бесконечное полотно TutorBoard",
        }),
      ).not.toBe(originalStage),
    );
    expect(
      screen.getByRole("dialog", { name: "Настройки доски" }),
    ).toBeInTheDocument();
    const emptyStage = screen.getByRole("application", {
      name: "Бесконечное полотно TutorBoard",
    });

    // Reintroducing content (remote restore/Undo) uses the fresh scene.
    view.rerender(<App historyEnabled={false} initialDocument={populated} />);
    await waitFor(() =>
      expect(screen.getByTestId("object-count")).toHaveTextContent("1 объекта"),
    );
    expect(
      screen.getByRole("application", {
        name: "Бесконечное полотно TutorBoard",
      }),
    ).toBe(emptyStage);
  });

  it("inserts a safe SVG as one selected embedded image", async () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Медиа" }));
    const file = new File(
      [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 40"><rect width="80" height="40" /></svg>',
      ],
      "shape.svg",
      { type: "image/svg+xml" },
    );

    fireEvent.change(screen.getByLabelText("Вставить изображения"), {
      target: { files: [file] },
    });

    await waitFor(() =>
      expect(screen.getByTestId("object-count")).toHaveTextContent("1 объекта"),
    );
    expect(screen.getByText("image.embedded")).toBeInTheDocument();
    expect(screen.getByTestId("selection-count")).toHaveTextContent(
      "1 выбрано",
    );
  });

  it("scales selected images around their shared center with Undo", async () => {
    const onDocumentChange = vi.fn<(document: BoardDocument) => void>();
    const { rerender } = render(<App onDocumentChange={onDocumentChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Медиа" }));
    const first = new File(
      [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 40"><rect width="80" height="40" /></svg>',
      ],
      "first.svg",
      { type: "image/svg+xml" },
    );
    const second = new File(
      [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 60"><circle cx="30" cy="30" r="30" /></svg>',
      ],
      "second.svg",
      { type: "image/svg+xml" },
    );

    fireEvent.change(screen.getByLabelText("Вставить изображения"), {
      target: { files: [first, second] },
    });
    await waitFor(() =>
      expect(screen.getByTestId("object-count")).toHaveTextContent("2 объекта"),
    );
    expect(screen.getByTestId("selection-count")).toHaveTextContent(
      "2 выбрано",
    );
    expect(screen.getByTestId("history-depth")).toHaveTextContent("1/0");
    await waitFor(() =>
      expect(onDocumentChange.mock.calls.at(-1)?.[0].order).toHaveLength(2),
    );

    const before = onDocumentChange.mock.calls
      .at(-1)?.[0]
      .order.map((id) => onDocumentChange.mock.calls.at(-1)?.[0].objects[id])
      .filter((object) => object?.kind === "image.embedded");
    expect(before).toHaveLength(2);
    const beforePositions = before?.map((object) => object.position);

    fireEvent.keyDown(window, { code: "Equal", key: "+", shiftKey: true });
    expect(screen.getByTestId("history-depth")).toHaveTextContent("2/0");

    const scaledDocument = onDocumentChange.mock.calls.at(-1)?.[0];
    const scaled = scaledDocument?.order
      .map((id) => scaledDocument.objects[id])
      .filter((object) => object?.kind === "image.embedded");
    expect(scaled?.map((object) => object.scale)).toEqual([
      { x: 1.1, y: 1.1 },
      { x: 1.1, y: 1.1 },
    ]);
    const afterPositions = scaled?.map((object) => object.position);
    expect(afterPositions).not.toEqual(beforePositions);

    fireEvent.keyDown(window, { ctrlKey: true, key: "z" });
    expect(screen.getByTestId("history-depth")).toHaveTextContent("1/1");
    const restoredDocument = onDocumentChange.mock.calls.at(-1)?.[0];
    expect(
      restoredDocument?.order
        .map((id) => restoredDocument.objects[id])
        .filter((object) => object?.kind === "image.embedded")
        .map((object) => object.scale),
    ).toEqual([
      { x: 1, y: 1 },
      { x: 1, y: 1 },
    ]);

    rerender(<App onDocumentChange={onDocumentChange} readOnly />);
    fireEvent.keyDown(window, { code: "Equal", key: "+", shiftKey: true });
    expect(screen.getByTestId("history-depth")).toHaveTextContent("1/1");
  });

  it("selects and moves one object through one document command", () => {
    render(<App />);

    fireEvent.keyDown(window, { key: "r" });
    fireEvent.click(screen.getByRole("button", { name: "Завершить жест" }));
    chooseTool("Выделение", "Выделение (V)");
    fireEvent.click(
      screen.getByRole("button", { name: "Переместить выделение" }),
    );

    expect(screen.getByTestId("selection-count")).toHaveTextContent(
      "1 выбрано",
    );
    expect(screen.getByTestId("first-object-position")).toHaveTextContent(
      "Объект: 30, 30",
    );
    expect(
      screen.queryByRole("region", { name: "Первичные настройки выделения" }),
    ).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Открыть настройки объекта" }),
    );
    expect(
      screen.getByRole("region", { name: "Первичные настройки выделения" }),
    ).toBeInTheDocument();
  });

  it("creates a graph without opening its editor and opens it on settings request", () => {
    render(<App />);
    enableBookmarksForTest();
    expect(
      screen.getByRole("button", { name: "Закладки областей" }),
    ).toBeInTheDocument();

    chooseTool("Математика", "Координатная плоскость (G)");
    expect(
      screen.queryByRole("complementary", {
        name: "Редактор координатной плоскости",
      }),
    ).not.toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Enter" });
    expect(
      screen.queryByRole("complementary", {
        name: "Редактор координатной плоскости",
      }),
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Открыть настройки объекта" }),
    );
    expect(
      screen.getByRole("complementary", {
        name: "Редактор координатной плоскости",
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Закладки областей" }),
    ).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Закрыть редактор графика" }),
    );
    expect(
      screen.getByRole("button", { name: "Закладки областей" }),
    ).toBeInTheDocument();
  });

  it("commits a closed coordinate plot pan as one semantic history item", () => {
    const onCommandCommitted = vi.fn();
    render(<App onCommandCommitted={onCommandCommitted} />);

    chooseTool("Математика", "Координатная плоскость (G)");
    fireEvent.click(screen.getByRole("button", { name: "Переместить график" }));

    expect(onCommandCommitted).toHaveBeenCalledTimes(2);
    expect(onCommandCommitted.mock.calls[1]?.[0]).toMatchObject({
      kind: "core.coordinate-plot.update",
      replacement: {
        coordinateViewport: { xMin: -12, xMax: 8, yMin: -9, yMax: 11 },
      },
    });
    expect(screen.getByTestId("history-depth")).toHaveTextContent("2/0");
  });

  it("moves a selection by keyboard and closes shortcut help with Escape", () => {
    render(<App />);

    fireEvent.keyDown(window, { key: "r" });
    fireEvent.click(screen.getByRole("button", { name: "Завершить жест" }));
    chooseTool("Выделение", "Выделение (V)");
    fireEvent.click(
      screen.getByRole("button", { name: "Переместить выделение" }),
    );
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByTestId("first-object-position")).toHaveTextContent(
      "Объект: 31, 30",
    );

    fireEvent.click(screen.getByRole("button", { name: "Настройки доски" }));
    const trigger = screen.getByRole("button", { name: "Горячие клавиши" });
    trigger.focus();
    fireEvent.click(trigger);
    expect(
      screen.getByRole("dialog", { name: "Горячие клавиши" }),
    ).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(
      screen.queryByRole("dialog", { name: "Горячие клавиши" }),
    ).not.toBeInTheDocument();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("runs the GeometryOS vertical flow and selects one atomic import", async () => {
    const requestId = geometryOsRequestId("tutorboard-request:unit");
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = requestUrl(input);
      if (url.endsWith("/ready")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              checks: [
                { name: "lifecycle", status: "pass" },
                { name: "executor", status: "pass" },
              ],
              status: "ready",
            }),
            {
              headers: {
                "Content-Type": "application/json",
                "X-Request-ID": requestId,
              },
              status: 200,
            },
          ),
        );
      }
      if (url.endsWith("/api/v1/generate")) {
        return Promise.resolve(
          new Response(generateSuccessJson, {
            headers: {
              "Content-Type": "application/json",
              "X-Request-ID": requestId,
            },
            status: 200,
          }),
        );
      }
      if (url.endsWith("/api/v1/layout")) {
        return Promise.resolve(
          new Response(layoutSuccessJson, {
            headers: {
              "Content-Type": "application/json",
              "X-Request-ID": requestId,
            },
            status: 200,
          }),
        );
      }
      return Promise.resolve(new Response("not found", { status: 404 }));
    });
    const client = createGeometryOsHttpClient({
      baseUrl: "https://geometryos.example.test",
      createRequestId: () => requestId,
      fetch: fetchMock,
    });
    render(<App geometryOsClient={client} />);

    chooseTool("ИИ-инструменты", "Построение по тексту");
    fireEvent.change(screen.getByLabelText("Текст построения"), {
      target: { value: "Построй треугольник ABC" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Выбрать для размещения" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Провести указкой" }));

    await waitFor(() =>
      expect(screen.getByTestId("object-count")).toHaveTextContent(
        "12 объекта",
      ),
    );
    expect(screen.getByTestId("geometry-import-count")).toHaveTextContent(
      "1 построений",
    );
    expect(screen.getByTestId("selection-count")).toHaveTextContent(
      "12 выбрано",
    );
  });
});
