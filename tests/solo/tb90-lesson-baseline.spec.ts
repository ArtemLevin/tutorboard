import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { revealBoardToolDock } from "../e2e/board-tool-dock.js";
import { createTb90SmallLesson } from "../fixtures/tb90-small-lesson.js";

// Solo-profile baseline, uses the real browser/application and only synthetic data.
// Measurements use the current (pre-scenes) UI, independent of future scene APIs.
const names = ["Разминка", "Разбор", "Практика", "ДЗ"] as const;

async function openSettings(page: Page) {
  await revealBoardToolDock(page);
  await page.getByRole("button", { name: "Настройки доски" }).click();
}

async function openBookmarks(page: Page) {
  await revealBoardToolDock(page);
  await page.getByRole("button", { name: "Закладки областей" }).click();
}

async function exportJson(page: Page) {
  await openSettings(page);
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Экспорт JSON" }).click();
  const data = await readFile(await (await pending).path());
  await page.getByRole("button", { name: "Закрыть настройки доски" }).click();
  return data;
}

async function draw(page: Page, x: number, y: number, count: number) {
  await page.getByTestId("board-stage").focus();
  await page.keyboard.press("p");
  await page.mouse.move(x, y);
  const start = performance.now();
  await page.mouse.down();
  await page.mouse.move(x + 80, y + 40, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByTestId("object-count")).toHaveText(count + " объекта");
  const committedMs = performance.now() - start;
  await expect(page.getByTestId("persistence-status")).toHaveText(
    "Сохранено локально",
  );
  return { committedMs, durableLabelMs: performance.now() - start };
}

test("TB90 small lesson: current navigation, history, offline local restore and PDF", async ({
  page,
  context,
  browser,
}, testInfo) => {
  test.setTimeout(120_000);
  page.setDefaultTimeout(10_000);
  await page.setViewportSize({ width: 1240, height: 820 });
  const external: string[] = [];
  const api: string[] = [];
  const origin = new URL(
    testInfo.project.use.baseURL ?? "http://127.0.0.1:4178",
  ).origin;
  // A local HTTP server must remain available, including during reload.
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "http:" || url.protocol === "https:") {
      if (url.origin !== origin) {
        external.push(url.origin);
        await route.abort();
        return;
      }
      if (url.pathname.startsWith("/api/")) api.push(url.pathname);
    }
    await route.continue();
  });
  const started = performance.now();
  await page.goto("/");
  const stage = page.getByTestId("board-stage");
  await expect(stage).toBeVisible();
  await expect(page.getByTestId("persistence-status")).toHaveText(
    "Сохранено локально",
  );
  const startupMs = performance.now() - started;
  const { seed, labels } = createTb90SmallLesson();
  const fixture = Buffer.from(JSON.stringify(seed));
  await openSettings(page);
  await page.getByLabel("Импорт документа JSON").setInputFiles({
    name: "tb90-seed.json",
    mimeType: "application/json",
    buffer: fixture,
  });
  await expect(page.getByTestId("object-count")).toHaveText("102 объекта");
  await testInfo.attach("tb90-lesson-seed.json", {
    body: fixture,
    contentType: "application/json",
  });

  await openSettings(page);
  await page
    .getByRole("checkbox", {
      name: "Показывать закладки областей",
    })
    .check();
  await page.getByRole("button", { name: "Закрыть настройки доски" }).click();
  const cameras: {
    name: string;
    zoom: string | null;
    offset: string | null;
  }[] = [];
  for (const [index, name] of names.entries()) {
    if (index > 0) {
      const zoom = await page.getByTestId("viewport-zoom").textContent();
      await page.mouse.move(600, 400);
      await page.mouse.wheel(0, 180);
      await expect(page.getByTestId("viewport-zoom")).not.toHaveText(
        zoom ?? "",
      );
    }
    cameras.push({
      name,
      zoom: await page.getByTestId("viewport-zoom").textContent(),
      offset: await page.getByTestId("viewport-offset").textContent(),
    });
    await openBookmarks(page);
    await page
      .getByRole("textbox", { name: "Название новой области" })
      .fill(name);
    await page.getByRole("button", { name: "Сохранить область" }).click();
    await page.getByRole("button", { name: "Закладки областей" }).click();
  }
  await revealBoardToolDock(page);
  await page.getByRole("button", { name: "Режим занятия" }).click();
  const bookmarksInLessonMode = await page
    .getByRole("button", { name: "Закладки областей" })
    .count();
  await page.getByRole("button", { name: "Завершить режим занятия" }).click();

  const first = await draw(page, 700, 600, 103);
  const second = await draw(page, 750, 650, 104);
  await page.keyboard.press("Control+z");
  await expect(page.getByTestId("object-count")).toHaveText("103 объекта");
  const historyBefore = await page.getByTestId("history-depth").textContent();
  const transitions: { name: string; elapsedMs: number }[] = [];
  for (const camera of cameras) {
    const start = performance.now();
    await openBookmarks(page);
    await page.getByRole("button", { name: "Перейти: " + camera.name }).click();
    await expect(page.getByTestId("viewport-zoom")).toHaveText(
      camera.zoom ?? "",
    );
    await expect(page.getByTestId("viewport-offset")).toHaveText(
      camera.offset ?? "",
    );
    transitions.push({
      name: camera.name,
      elapsedMs: performance.now() - start,
    });
  }
  const historyAfter = await page.getByTestId("history-depth").textContent();
  await page.keyboard.press("Control+Shift+z");
  const countAfterRedo = await page.getByTestId("object-count").textContent();
  const beforeReload = await exportJson(page);
  const beforeDocument = JSON.parse(beforeReload.toString("utf8")) as {
    order: string[];
    objects: Record<string, unknown>;
  };
  const beforeOrder = beforeDocument.order;
  expect(["103 объекта", "104 объекта"]).toContain(countAfterRedo);
  expect(beforeOrder).toHaveLength(Number(countAfterRedo?.split(" ")[0]));
  expect(beforeOrder.slice(0, seed.order.length)).toEqual(seed.order);
  for (const label of labels) {
    expect(beforeDocument.objects[label.id]).toMatchObject({
      kind: label.kind,
      text: label.text,
    });
  }
  await expect(page.getByTestId("persistence-status")).toHaveText(
    "Сохранено локально",
  );

  const reload = performance.now();
  await page.reload();
  await expect(page.getByTestId("object-count")).toHaveText(
    beforeOrder.length + " объекта",
  );
  // A restored document can start with the idle local-storage label. The
  // exported document equality below checks durable content directly.
  const restoreStatus = await page
    .getByTestId("persistence-status")
    .textContent();
  const reloadMs = performance.now() - reload;
  const afterReload = await exportJson(page);
  const afterDocument: unknown = JSON.parse(afterReload.toString("utf8"));
  expect(afterDocument).toEqual(beforeDocument);

  await stage.focus();
  const pdfStart = performance.now();
  // PDF rasterizes the full document and lazily loads the PDF module. The
  // 30-second operational deadline is separate from the reported latency.
  const pendingPdf = page.waitForEvent("download", { timeout: 30_000 });
  await page.keyboard.press("Shift+S");
  const pdf = await readFile(await (await pendingPdf).path());
  const pdfPages = (await PDFDocument.load(pdf)).getPageCount();
  expect(pdfPages).toBeGreaterThan(0);
  const report = {
    sourceSha: process.env.GITHUB_SHA ?? "local",
    fixtureSha256: createHash("sha256").update(fixture).digest("hex"),
    browser: browser.version(),
    viewport: { width: 1240, height: 820 },
    startupMs,
    first,
    second,
    cameras,
    transitions,
    bookmarksInLessonMode,
    historyBefore,
    historyAfter,
    countAfterRedo,
    redoPreserved: countAfterRedo === "104 объекта",
    reloadMs,
    restoreStatus,
    restoredObjects: beforeOrder.length,
    pdfMs: performance.now() - pdfStart,
    pdfPages,
    pdfBytes: pdf.length,
    external,
    api,
  };
  console.info("TB90_LESSON_BASELINE " + JSON.stringify(report));
  await testInfo.attach("tb90-small-lesson-report.json", {
    body: Buffer.from(JSON.stringify(report, null, 2)),
    contentType: "application/json",
  });
  expect(external).toEqual([]);
  expect(api).toEqual([]);
});
