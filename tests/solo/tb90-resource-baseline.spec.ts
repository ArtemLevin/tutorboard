import { expect, test, type Page } from "@playwright/test";
import { revealBoardToolDock } from "../e2e/board-tool-dock.js";
import { createTb90SmallLesson } from "../fixtures/tb90-small-lesson.js";

async function heap(page: Page): Promise<number | null> {
  // Chromium exposes an approximate JS heap counter. It does not account
  // for all iframe, raster, native or GPU memory.
  return page.evaluate(() => {
    const value: unknown = Reflect.get(performance, "memory");
    if (typeof value !== "object" || value === null) return null;
    const bytes: unknown = Reflect.get(value, "usedJSHeapSize");
    return typeof bytes === "number" && Number.isFinite(bytes) ? bytes : null;
  });
}

async function widget(page: Page, index: number) {
  const stage = page.getByTestId("board-stage");
  await stage.focus();
  await page.keyboard.press("w");
  const area = page.getByLabel("Выделение области HTML-виджета");
  await expect(area).toBeVisible();
  const bounds = await area.boundingBox();
  if (bounds === null) throw new Error("Missing placement surface");
  // Keep the frame toolbars separate: overlapping toolbars are a distinct
  // interaction issue documented in the TB90 evidence.
  const x = bounds.x + (index === 1 ? 580 : 80);
  const y = bounds.y + (index === 2 ? 370 : 110);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 220, y + 145, { steps: 4 });
  await page.mouse.up();
  const editor = page.getByRole("dialog", { name: "Редактор HTML-виджета" });
  await editor
    .getByLabel("HTML-код")
    .fill(
      '<button onclick="this.textContent=String(Number(this.textContent)+1)">0</button>',
    );
  await editor.getByRole("button", { name: "Сохранить и запустить" }).click();
}

async function measureStroke(page: Page, count: number) {
  const stage = page.getByTestId("board-stage");
  await stage.focus();
  await page.keyboard.press("p");
  await expect(stage).toHaveAttribute("data-drawing-mode", "drawing.pen");
  await page.mouse.move(160, 600);
  const started = performance.now();
  await page.mouse.down();
  await page.mouse.move(280, 640, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByTestId("object-count")).toHaveText(count + " объекта");
  const committedMs = performance.now() - started;
  const latency = await stage.getAttribute("data-wet-ink-latency-p95-ms");
  const frames = Number(await stage.getAttribute("data-wet-ink-frame-count"));
  await expect(page.getByTestId("persistence-status")).toHaveText(
    "Сохранено локально",
  );
  return {
    committedMs,
    penP95Ms:
      frames > 0 && latency !== null && Number.isFinite(Number(latency))
        ? Number(latency)
        : null,
    sampledPenFrames: frames,
    heapBytes: await heap(page),
  };
}

test("TB90 0, 1 and 3 live widget frames preserve board input and retire on close", async ({
  page,
  browser,
}, testInfo) => {
  test.setTimeout(120_000);
  page.setDefaultTimeout(10_000);
  await page.setViewportSize({ width: 1240, height: 820 });
  await page.goto("/");
  await expect(page.getByTestId("persistence-status")).toHaveText(
    "Сохранено локально",
  );
  const { seed } = createTb90SmallLesson();
  await revealBoardToolDock(page);
  await page.getByRole("button", { name: "Настройки доски" }).click();
  await page.getByLabel("Импорт документа JSON").setInputFiles({
    name: "tb90-seed.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(seed)),
  });
  await expect(page.getByTestId("object-count")).toHaveText("102 объекта");
  const frames = page.locator('iframe[title="Работающая HTML-страница"]');
  const results = [];
  let count = seed.order.length;
  for (const [before, target] of [
    [0, 0],
    [0, 1],
    [1, 3],
  ] as const) {
    for (let i = before; i < target; i++) {
      await widget(page, i);
      await expect(frames).toHaveCount(i + 1);
      const frame = page
        .frameLocator('iframe[title="Работающая HTML-страница"]')
        .nth(i);
      await frame.getByRole("button", { name: "0" }).click();
      await expect(frame.getByRole("button", { name: "1" })).toBeVisible();
      count++;
    }
    await expect(frames).toHaveCount(target);
    results.push({ frames: target, ...(await measureStroke(page, ++count)) });
    for (let i = 0; i < target; i++)
      await expect(
        page
          .frameLocator('iframe[title="Работающая HTML-страница"]')
          .nth(i)
          .getByRole("button", { name: "1" }),
      ).toBeVisible();
  }
  for (let i = 3; i > 0; i--) {
    await page
      .getByRole("button", { name: "Выйти из виджета" })
      .first()
      .click();
    await expect(frames).toHaveCount(i - 1);
  }
  const afterClose = await measureStroke(page, ++count);
  await page.reload();
  await expect(page.getByTestId("object-count")).toHaveText(count + " объекта");
  await expect(frames).toHaveCount(0);
  const afterReloadHeapBytes = await heap(page);
  const report = {
    sourceSha: process.env.GITHUB_SHA ?? "local",
    browser: browser.version(),
    fixtureObjects: seed.order.length,
    results,
    afterClose,
    afterReloadHeapBytes,
    remainingFrames: await frames.count(),
    restoredObjects: count,
  };
  console.info("TB90_RESOURCE_BASELINE " + JSON.stringify(report));
  await testInfo.attach("tb90-resource-baseline.json", {
    body: Buffer.from(JSON.stringify(report, null, 2)),
    contentType: "application/json",
  });
});
