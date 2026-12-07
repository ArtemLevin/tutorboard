import { expect, test, type Locator } from "@playwright/test";

import { revealBoardToolDock } from "./board-tool-dock.js";

async function bounds(locator: Locator) {
  const box = await locator.boundingBox();
  if (box === null) throw new Error("Expected visible dock surface");
  return box;
}

for (const viewport of [
  { width: 1280, height: 720 },
  { width: 390, height: 760 },
  { width: 760, height: 390 },
  { width: 320, height: 320 },
]) {
  test(`@smoke right vertical dock fits ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    const toggle = page.getByRole("button", {
      name: /^(Развернуть|Свернуть) инструменты$/u,
    });
    const before = await bounds(toggle);
    expect(viewport.width - before.x - before.width).toBeLessThanOrEqual(16);

    await revealBoardToolDock(page);
    const toolbar = page.getByRole("toolbar", { name: "Инструменты доски" });
    await expect(toolbar).toHaveAttribute("aria-orientation", "vertical");
    await expect(toolbar).toHaveCSS("flex-direction", "column");
    const rail = await bounds(toolbar);
    expect(rail.x).toBe(before.x);
    expect(rail.y).toBeGreaterThanOrEqual(0);
    expect(rail.y + rail.height).toBeLessThanOrEqual(before.y + 1);
    expect(await bounds(toggle)).toEqual(before);

    const drawing = toolbar.getByRole("button", { name: "Рисование" });
    await drawing.click();
    const menu = page.getByRole("menu", { name: "Меню рисования" });
    await expect(menu).toBeVisible();
    const panel = await bounds(menu);
    expect(panel.x).toBeGreaterThanOrEqual(0);
    expect(panel.y).toBeGreaterThanOrEqual(0);
    expect(panel.x + panel.width).toBeLessThanOrEqual(rail.x + 1);
    expect(panel.y + panel.height).toBeLessThanOrEqual(viewport.height);
    await menu.getByRole("menuitemradio", { name: /^Перо/ }).click();
    await expect(
      page.getByRole("region", { name: "Первичные настройки инструмента" }),
    ).toBeVisible();
    expect(await bounds(toggle)).toEqual(before);

    // All actions must remain reachable even on a short landscape viewport.
    const settings = toolbar.getByRole("button", { name: "Настройки доски" });
    await settings.scrollIntoViewIfNeeded();
    await settings.click();
    await expect(
      page.getByRole("button", { name: "Закрыть настройки доски" }),
    ).toBeVisible();
  });
}
