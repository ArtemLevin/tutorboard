import { expect, test, type Page } from "@playwright/test";
import { revealBoardToolDock } from "./board-tool-dock.js";

async function openPlacement(page: Page) {
  await revealBoardToolDock(page);
  await page.getByRole("button", { name: "Медиа" }).click();
  await page.getByRole("menuitem", { name: "HTML-виджет" }).click();
  await expect(page.getByLabel("Выделение области HTML-виджета")).toBeVisible();
}

test("@smoke creates an isolated live HTML frame, edits and persists its source", async ({
  page,
}) => {
  await page.goto("/");
  await openPlacement(page);
  const bounds = await page
    .getByLabel("Выделение области HTML-виджета")
    .boundingBox();
  if (bounds === null) throw new Error("Missing placement surface");
  const x = bounds.x + 180;
  const y = bounds.y + 150;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 350, y + 230, { steps: 4 });
  await page.mouse.up();
  const editor = page.getByRole("dialog", { name: "Редактор HTML-виджета" });
  await expect(editor).toBeVisible();
  await editor.getByLabel("HTML-код")
    .fill(`<!doctype html><button id="counter">0</button><output id="isolation"></output><script>
    document.querySelector('#counter').onclick = () => document.querySelector('#counter').textContent = '1';
    try { parent.document.body.dataset.widgetEscape = 'bad'; } catch { document.querySelector('#isolation').textContent = 'isolated'; }
    fetch('/healthz').then(() => document.querySelector('#isolation').textContent = 'network allowed').catch(() => document.querySelector('#isolation').textContent += ' blocked');
  </script>`);
  await editor.getByRole("button", { name: "Сохранить и запустить" }).click();
  const frame = page.frameLocator('iframe[title="Работающая HTML-страница"]');
  await expect(frame.locator("#isolation")).toHaveText("isolated blocked");
  await frame.getByRole("button", { name: "0" }).click();
  await expect(frame.getByRole("button", { name: "1" })).toBeVisible();
  await expect(page.locator("body")).not.toHaveAttribute(
    "data-widget-escape",
    "bad",
  );
  await page.getByRole("button", { name: "Выйти из виджета" }).click();
  await expect(page.locator("iframe")).toHaveCount(0);
  await page.getByRole("button", { name: "Редактировать HTML" }).click();
  await editor.getByLabel("HTML-код").fill("<h1>Updated lesson</h1>");
  await editor.getByRole("button", { name: "Сохранить и запустить" }).click();
  await expect(
    frame.getByRole("heading", { name: "Updated lesson" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Выйти из виджета" }).click();
  await expect(page.getByTestId("persistence-status")).toHaveText(
    "Сохранено локально",
  );
  await page.reload();
  await expect(page.getByTestId("object-count")).toHaveText("1 объекта");
  await expect(page.locator("iframe")).toHaveCount(0);
  await page.keyboard.press("v");
  await page.mouse.click(x + 100, y + 70);
  await page.getByRole("button", { name: "Запустить HTML" }).click();
  await expect(
    frame.getByRole("heading", { name: "Updated lesson" }),
  ).toBeVisible();
});

test("@smoke cancelled placement does not add an object", async ({ page }) => {
  await page.goto("/");
  await openPlacement(page);
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Выделение области HTML-виджета")).toHaveCount(
    0,
  );
  await expect(page.getByTestId("object-count")).toHaveText("0 объекта");
});
