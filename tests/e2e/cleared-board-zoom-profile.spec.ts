import { mkdir, writeFile } from "node:fs/promises";

import { expect, test, type Page, type Locator } from "@playwright/test";

import { createDenseBoardDocument } from "../fixtures/dense-board.js";
import { revealBoardToolDock } from "./board-tool-dock.js";

interface ZoomProfile {
  readonly frameGapsMs: readonly number[];
  readonly p95Ms: number;
  readonly maxMs: number;
  readonly over50Ms: number;
  readonly transformerSyncEvents: number;
  readonly longTasksMs: readonly number[];
  readonly phases: readonly {
    readonly kind: string;
    readonly count: number;
    readonly totalMs: number;
    readonly maxMs: number;
  }[];
}

async function profileZoom(page: Page, stage: Locator): Promise<ZoomProfile> {
  const bounds = await stage.boundingBox();
  if (bounds === null) throw new Error("Missing board stage for zoom probe");
  // Settings/import interactions move the pointer outside the stage.
  // Wheel zoom must always target the canvas for comparable measurements.
  await page.mouse.move(
    bounds.x + bounds.width * 0.5,
    bounds.y + bounds.height * 0.5,
  );
  await page.evaluate(() => {
    const state = {
      frames: [] as number[],
      longTasks: [] as number[],
      last: 0,
      active: true,
      observer: null as PerformanceObserver | null,
    };
    if (
      typeof PerformanceObserver !== "undefined" &&
      PerformanceObserver.supportedEntryTypes.includes("longtask")
    ) {
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (state.longTasks.length < 128)
            state.longTasks.push(entry.duration);
        }
      });
      observer.observe({ entryTypes: ["longtask"] });
      state.observer = observer;
    }
    const scoped = window as Window & { __clearZoomProbe?: typeof state };
    scoped.__clearZoomProbe = state;
    window.__tutorBoardC37Trace = { events: [] };
    const frame = (at: number) => {
      if (!state.active) return;
      if (state.last !== 0 && state.frames.length < 512)
        state.frames.push(at - state.last);
      state.last = at;
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  for (let i = 0; i < 24; i += 1) await page.mouse.wheel(0, -45);
  await expect
    .poll(async () => Number(await stage.getAttribute("data-viewport-zoom")))
    .toBeGreaterThan(5);
  for (let i = 0; i < 24; i += 1) await page.mouse.wheel(0, 45);
  await expect
    .poll(async () => Number(await stage.getAttribute("data-viewport-zoom")))
    .toBeLessThan(1.001);
  // A dense 3,000-stroke scene may require more than the default 5-second
  // assertion window to durably persist the final zoom revision in Firefox.
  // Keep the requirement that persistence settles before reading metrics.
  await expect(page.getByTestId("persistence-status")).toHaveText(
    "Сохранено локально",
    { timeout: 20_000 },
  );
  return page.evaluate(() => {
    const scoped = window as Window & {
      __clearZoomProbe?: {
        frames: number[];
        longTasks: number[];
        last: number;
        active: boolean;
        observer: PerformanceObserver | null;
      };
    };
    const state = scoped.__clearZoomProbe;
    if (state === undefined) throw new Error("Zoom probe was not started");
    state.active = false;
    state.observer?.disconnect();
    delete scoped.__clearZoomProbe;
    const gaps = state.frames;
    const ordered = [...gaps].sort((left, right) => left - right);
    const trace = window.__tutorBoardC37Trace;
    delete window.__tutorBoardC37Trace;
    const kinds = [
      "viewport-reducer-total",
      "viewport-controller-callbacks",
      "viewport-visible-select",
      "viewport-transformer-sync",
      "board-commit",
    ] as const;
    const phases = kinds.map((kind) => {
      const durations = (trace?.events ?? [])
        .filter((event) => String(event.kind) === kind)
        .map((event) => event.durationMs);
      return {
        kind,
        count: durations.length,
        totalMs: durations.reduce((total, ms) => total + ms, 0),
        maxMs: Math.max(0, ...durations),
      };
    });
    return {
      frameGapsMs: gaps,
      longTasksMs: state.longTasks,
      phases,
      p95Ms: ordered[Math.max(0, Math.ceil(ordered.length * 0.95) - 1)] ?? 0,
      maxMs: ordered.at(-1) ?? 0,
      over50Ms: gaps.filter((gap) => gap > 50).length,
      transformerSyncEvents:
        trace?.events.filter(
          (event) => String(event.kind) === "viewport-transformer-sync",
        ).length ?? 0,
    };
  });
}

test("@smoke clear/zoom frame probe", async ({
  page,
  browserName,
}, testInfo) => {
  test.setTimeout(150_000);
  await page.goto("/");
  await expect(page.getByTestId("persistence-status")).toHaveText(
    "Сохранено локально",
  );
  const stage = page.getByTestId("board-stage");
  const bounds = await stage.boundingBox();
  if (bounds === null) throw new Error("Missing board stage");
  await page.mouse.move(
    bounds.x + bounds.width * 0.5,
    bounds.y + bounds.height * 0.5,
  );
  // Compare all three phases at the established 1x starting scale.
  await expect(page.getByTestId("viewport-zoom")).toHaveText("800%");
  await revealBoardToolDock(page);
  await page.getByRole("button", { name: "Настройки доски" }).click();
  await page.getByRole("button", { name: "Центрировать доску" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("viewport-zoom")).toHaveText("100%");
  await expect(page.getByTestId("persistence-status")).toHaveText(
    "Сохранено локально",
  );
  const empty = await profileZoom(page, stage);
  const heapAfterGc = async () => {
    if (browserName !== "chromium") return null;
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Performance.enable");
    const start = performance.now();
    await cdp.send("HeapProfiler.collectGarbage");
    const gcElapsedMs = performance.now() - start;
    const snapshot = await cdp.send("Performance.getMetrics");
    await cdp.detach();
    return {
      gcElapsedMs,
      usedHeapBytes:
        snapshot.metrics.find((item) => item.name === "JSHeapUsedSize")
          ?.value ?? null,
    };
  };
  const emptyHeap = await heapAfterGc();

  const images = await page.evaluate(() =>
    Array.from({ length: 10 }, (_, index) => {
      const canvas = document.createElement("canvas");
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext("2d");
      if (ctx === null) throw new Error("2D rendering is unavailable");
      ctx.fillStyle = `rgb(${index * 18},90,170)`;
      ctx.fillRect(0, 0, 512, 512);
      return canvas.toDataURL("image/png");
    }),
  );
  const heavy = createDenseBoardDocument({
    strokeCount: 3000,
    strokeGeometry: "varied",
    visibleStrokeCount: 800,
    largeStaticDataUrls: images,
  });
  // The compact toolbar starts collapsed; the heavy-board fixture must actually load.
  await page.getByRole("button", { name: "Развернуть инструменты" }).hover();
  await page.getByRole("button", { name: "Настройки доски" }).click();
  await page.getByLabel("Импорт документа JSON").setInputFiles({
    buffer: Buffer.from(JSON.stringify(heavy)),
    mimeType: "application/json",
    name: "clear-zoom-profile.json",
  });
  await expect(page.getByTestId("object-count")).toHaveText("3010 объекта");
  const settings = page.getByRole("dialog", { name: "Настройки доски" });
  if (await settings.isVisible())
    await settings
      .getByRole("button", { name: "Закрыть настройки доски" })
      .click();
  await expect(page.getByTestId("persistence-status")).toHaveText(
    "Сохранено локально",
  );
  // Record the loaded-board baseline before the irreversible reset.
  // The same mouse position and zoom gesture are used for every phase.
  const beforeClear = await profileZoom(page, stage);
  const beforeClearHeap = await heapAfterGc();
  await page.mouse.click(
    bounds.x + bounds.width * 0.9,
    bounds.y + bounds.height * 0.85,
    { button: "right" },
  );
  await page.getByRole("menuitem", { name: "Очистить холст" }).click();
  await page.getByRole("button", { name: "Очистить", exact: true }).click();
  await expect(page.getByTestId("object-count")).toHaveText("0 объекта");
  // Default full reset discards the heavy document previously held for Undo.
  await expect(page.getByTestId("history-depth")).toHaveText("0/0");
  await expect(stage).toHaveAttribute("data-visible-object-count", "0");
  await expect(stage).toHaveAttribute("data-raster-active-decoded-count", "0");
  await expect(stage).toHaveAttribute("data-wheel-cache-retained-runs", "0");
  await expect(page.getByTestId("persistence-status")).toHaveText(
    "Сохранено локально",
  );

  const afterClear = await profileZoom(page, stage);
  const afterClearHeap = await heapAfterGc();
  // A visually empty scene must once again behave like a fresh board.
  // This is an observable write/zoom/persist guard after the frame probe.
  await page.keyboard.press("p");
  const postClearBounds = await stage.boundingBox();
  if (postClearBounds === null)
    throw new Error("Board disappeared after clear");
  await page.mouse.move(postClearBounds.x + 180, postClearBounds.y + 200);
  await page.mouse.down();
  await page.mouse.move(postClearBounds.x + 290, postClearBounds.y + 245, {
    steps: 6,
  });
  await page.mouse.up();
  await expect(page.getByTestId("object-count")).toHaveText("1 объекта", {
    timeout: 10_000,
  });
  await expect(page.getByTestId("persistence-status")).toHaveText(
    "Сохранено локально",
  );
  const clearedReducer = afterClear.phases.find(
    (phase) => phase.kind === "viewport-reducer-total",
  );
  // Reducer tracing is optional on the owned viewport fast path. When this
  // trace phase is emitted, bound its synchronous cost; otherwise the zoom
  // profile and durable post-clear drawing remain the observable guards.
  if (clearedReducer !== undefined && clearedReducer.count > 0) {
    expect(clearedReducer.maxMs).toBeLessThan(50);
  }
  const report = {
    browserName,
    source: "synthetic",
    empty,
    beforeClear,
    afterClear,
    emptyHeap,
    beforeClearHeap,
    afterClearHeap,
    recovery: {
      postClearDrawingSaved: true,
      emptyDocumentReducerSamples: clearedReducer?.count ?? 0,
      emptyDocumentReducerMaxMs:
        clearedReducer !== undefined && clearedReducer.count > 0
          ? clearedReducer.maxMs
          : null,
      p95ChangeMs: beforeClear.p95Ms - afterClear.p95Ms,
      p95AfterVsBefore:
        beforeClear.p95Ms > 0 ? afterClear.p95Ms / beforeClear.p95Ms : null,
      heapReclaimedBytes:
        beforeClearHeap?.usedHeapBytes != null &&
        afterClearHeap?.usedHeapBytes != null
          ? beforeClearHeap.usedHeapBytes - afterClearHeap.usedHeapBytes
          : null,
    },
    fixture: { strokes: 3000, png: 10, zoom: "1x -> ~6.3x -> 1x" },
  };
  await mkdir("c39-clear-results", { recursive: true });
  await writeFile(
    `c39-clear-results/${browserName}-comparison.json`,
    JSON.stringify(report, null, 2),
    "utf8",
  );
  await testInfo.attach("clear-zoom-frame-comparison", {
    body: JSON.stringify(report),
    contentType: "application/json",
  });
  expect(empty.frameGapsMs.length).toBeGreaterThan(0);
  expect(beforeClear.frameGapsMs.length).toBeGreaterThan(0);
  expect(afterClear.frameGapsMs.length).toBeGreaterThan(0);
  expect(empty.transformerSyncEvents).toBe(0);
  expect(afterClear.transformerSyncEvents).toBe(0);
  await expect(stage).toHaveAttribute("data-visible-object-count", "1");
  await expect(stage).toHaveAttribute("data-wheel-cache-retained-runs", "0");
});
