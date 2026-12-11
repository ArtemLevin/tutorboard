import { expect, test } from "@playwright/test";
import { revealBoardToolDock } from "./board-tool-dock.js";

test("supports keyboard movement, shortcut help and focus restoration", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByTestId("viewport-zoom")).toHaveText("800%");
  await page.getByRole("button", { name: "Развернуть инструменты" }).hover();
  await expect(
    page.getByRole("toolbar", { name: "Инструменты доски" }),
  ).toBeVisible();

  await page.keyboard.press("r");
  const bounds = await page.getByTestId("board-stage").boundingBox();
  expect(bounds).not.toBeNull();
  if (bounds === null) throw new Error("Canvas has no bounds.");
  await page.mouse.move(bounds.x + 300, bounds.y + 200);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 400, bounds.y + 300);
  await page.mouse.up();
  await page.keyboard.press("v");
  await page.mouse.click(bounds.x + 300, bounds.y + 250);

  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Shift+ArrowDown");
  await expect(page.getByTestId("first-object-position")).toHaveText(
    "Объект: 38.5, 35",
  );

  await revealBoardToolDock(page);
  await page.getByRole("button", { name: "Настройки доски" }).click();
  const settings = page.getByRole("dialog", { name: "Настройки доски" });
  const shortcuts = settings.getByRole("button", { name: "Горячие клавиши" });
  await shortcuts.click();
  await expect(
    page.getByRole("dialog", { name: "Горячие клавиши" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("dialog", { name: "Горячие клавиши" }),
  ).toBeHidden();
  await expect(settings).toBeVisible();
  await expect(shortcuts).toBeFocused();
});
