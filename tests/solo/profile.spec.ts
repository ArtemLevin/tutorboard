import { expect, test } from "@playwright/test";
import { revealBoardToolDock } from "../e2e/board-tool-dock.js";

test("Solo never uses lesson sync and exports an HTML widget for another browser", async ({
  page,
  browser,
}) => {
  const apiRequests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.startsWith("/api/"))
      apiRequests.push(request.url());
  });
  await page.goto("/?lessonId=example-lesson&documentId=example-board#/board");
  await revealBoardToolDock(page);
  await page.getByRole("button", { name: "Медиа" }).click();
  await page.getByRole("menuitem", { name: "HTML-виджет" }).click();
  const placement = page.getByLabel("Выделение области HTML-виджета");
  await expect(placement).toBeVisible();
  const bounds = await placement.boundingBox();
  if (bounds === null) throw new Error("Missing placement surface");
  const x = bounds.x + 180;
  const y = bounds.y + 150;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 350, y + 230, { steps: 4 });
  await page.mouse.up();
  const html = "<h1>Portable lesson</h1>";
  await page.getByLabel("HTML-код").fill(html);
  await page.getByRole("button", { name: "Сохранить и запустить" }).click();
  await expect(
    page
      .frameLocator('iframe[title="Работающая HTML-страница"]')
      .getByRole("heading", {
        name: "Portable lesson",
      }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Выйти из виджета" }).click();
  await expect(page.getByTestId("persistence-status")).toHaveText(
    "Сохранено локально",
  );
  await revealBoardToolDock(page);
  await page.getByRole("button", { name: "Настройки доски" }).click();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Экспорт JSON" }).click();
  const download = await downloadPromise;
  const json = await download.path();
  expect(apiRequests).toEqual([]);

  const context = await browser.newContext();
  try {
    const imported = await context.newPage();
    await imported.goto("http://127.0.0.1:4178/");
    await revealBoardToolDock(imported);
    await imported.getByRole("button", { name: "Настройки доски" }).click();
    await imported.getByLabel("Импорт документа JSON").setInputFiles(json);
    await expect(imported.getByTestId("object-count")).toHaveText("1 объекта");
    await expect(imported.locator("iframe")).toHaveCount(0);
    const close = imported.getByRole("button", {
      name: "Закрыть настройки доски",
    });
    if (await close.isVisible()) await close.click();
    await imported.keyboard.press("v");
    // Match the source page viewport for the imported widget's world rectangle.
    await imported.mouse.click(x + 100, y + 70);
    await imported.getByRole("button", { name: "Запустить HTML" }).click();
    await expect(
      imported
        .frameLocator('iframe[title="Работающая HTML-страница"]')
        .getByRole("heading", {
          name: "Portable lesson",
        }),
    ).toBeVisible();
  } finally {
    await context.close();
  }
});
