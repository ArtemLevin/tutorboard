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

async function placeFromShortcut(
  page: Page,
  point: { x: number; y: number },
  html: string,
) {
  await expect(page.getByTestId("persistence-status")).toHaveText(
    "Сохранено локально",
  );
  await page.getByTestId("board-stage").focus();
  await page.keyboard.press("w");
  const surface = page.getByLabel("Выделение области HTML-виджета");
  await expect(surface).toBeVisible();
  const bounds = await surface.boundingBox();
  if (bounds === null) throw new Error("Missing placement surface");
  await page.mouse.move(bounds.x + point.x, bounds.y + point.y);
  await page.mouse.down();
  await page.mouse.move(bounds.x + point.x + 280, bounds.y + point.y + 180, {
    steps: 4,
  });
  await page.mouse.up();
  const editor = page.getByRole("dialog", { name: "Редактор HTML-виджета" });
  await expect(editor).toBeVisible();
  await editor.getByLabel("HTML-код").fill(html);
  await editor.getByRole("button", { name: "Сохранить и запустить" }).click();
}

test("@smoke W creates a widget, but is a regular character in the HTML editor", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByTestId("persistence-status")).toHaveText(
    "Сохранено локально",
  );
  await page.getByTestId("board-stage").focus();
  await page.keyboard.press("Shift+w");
  await expect(page.getByLabel("Выделение области HTML-виджета")).toHaveCount(
    0,
  );
  await expect(page.getByTestId("persistence-status")).toHaveText(
    "Сохранено локально",
  );
  await page.getByTestId("board-stage").focus();
  await page.keyboard.press("w");
  const surface = page.getByLabel("Выделение области HTML-виджета");
  await expect(surface).toBeVisible();
  const bounds = await surface.boundingBox();
  if (bounds === null) throw new Error("Missing placement surface");
  await page.mouse.move(bounds.x + 120, bounds.y + 120);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 320, bounds.y + 280);
  await page.mouse.up();
  const editor = page.getByRole("dialog", { name: "Редактор HTML-виджета" });
  const textarea = editor.getByLabel("HTML-код");
  await textarea.fill("<p>");
  await textarea.press("End");
  await textarea.press("w");
  await expect(textarea).toHaveValue("<p>w");
  await expect(surface).toHaveCount(0);
  await editor.getByRole("button", { name: "Отмена" }).click();
  await expect(page.getByTestId("object-count")).toHaveText("0 объекта");
});

test("@smoke live HTML widgets preserve state while drawing, placing another widget and panning", async ({
  page,
}) => {
  await page.goto("/");
  const stage = page.getByTestId("board-stage");
  const bounds = await stage.boundingBox();
  if (bounds === null) throw new Error("Missing board stage");
  const frames = page.locator('iframe[title="Работающая HTML-страница"]');
  await placeFromShortcut(
    page,
    { x: 120, y: 120 },
    '<button onclick="this.textContent=String(Number(this.textContent)+1)">0</button>',
  );
  const first = page
    .frameLocator('iframe[title="Работающая HTML-страница"]')
    .first();
  await first.getByRole("button", { name: "0" }).click();
  await expect(first.getByRole("button", { name: "1" })).toBeVisible();

  // Refocus the board (a blank single click also queues Smart Ink activation).
  // The actual pointer gesture below must reach the canvas past the overlay.
  await stage.focus();
  await page.keyboard.press("p");
  await expect(stage).toHaveAttribute("data-drawing-mode", "drawing.pen");
  await page.mouse.move(bounds.x + 130, bounds.y + 440);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 420, bounds.y + 490, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByTestId("object-count")).toHaveText("2 объекта");
  await expect(first.getByRole("button", { name: "1" })).toBeVisible();
  await first.getByRole("button", { name: "1" }).click();
  await expect(first.getByRole("button", { name: "2" })).toBeVisible();

  // Creating another widget must not stop or recreate the earlier runtime.
  await placeFromShortcut(page, { x: 580, y: 140 }, "<h1>Second widget</h1>");
  await expect(frames).toHaveCount(2);
  await expect(first.getByRole("button", { name: "2" })).toBeVisible();
  await expect(
    page
      .frameLocator('iframe[title="Работающая HTML-страница"]')
      .nth(1)
      .getByRole("heading", { name: "Second widget" }),
  ).toBeVisible();
  await expect(page.getByTestId("object-count")).toHaveText("3 объекта");

  await stage.focus();
  await page.keyboard.press("h");
  const before = await frames.first().boundingBox();
  if (before === null) throw new Error("Missing live frame");
  await page.mouse.move(bounds.x + 650, bounds.y + 480);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 710, bounds.y + 520, { steps: 4 });
  // Frame must follow the rendered camera even BEFORE the pan commits.
  await expect
    .poll(async () => (await frames.first().boundingBox())?.x ?? 0)
    .toBeGreaterThan(before.x + 40);
  await page.mouse.up();
  await expect(first.getByRole("button", { name: "2" })).toBeVisible();
  await expect(frames).toHaveCount(2);

  const beforeZoom = await frames.first().boundingBox();
  if (beforeZoom === null) throw new Error("Missing zoomed frame");
  await page.mouse.move(bounds.x + 500, bounds.y + 500);
  await page.mouse.wheel(0, 250);
  await expect
    .poll(async () => (await frames.first().boundingBox())?.width ?? Infinity)
    .toBeLessThan(beforeZoom.width - 10);
  await expect(first.getByRole("button", { name: "2" })).toBeVisible();

  await page.getByRole("button", { name: "Выйти из виджета" }).first().click();
  await expect(frames).toHaveCount(1);
  await expect(
    page
      .frameLocator('iframe[title="Работающая HTML-страница"]')
      .getByRole("heading", { name: "Second widget" }),
  ).toBeVisible();
  await expect(page.getByTestId("object-count")).toHaveText("3 объекта");
});

test("@smoke undo retires execution, redo restores the inert widget", async ({
  page,
}) => {
  await page.goto("/");
  await placeFromShortcut(
    page,
    { x: 120, y: 120 },
    "<h1>Explicit execution</h1>",
  );
  const frames = page.locator('iframe[title="Работающая HTML-страница"]');
  await expect(frames).toHaveCount(1);
  await page.getByTestId("board-stage").focus();
  await page.keyboard.press("Control+z");
  await expect(page.getByTestId("object-count")).toHaveText("0 объекта");
  await expect(frames).toHaveCount(0);
  await page.keyboard.press("Control+Shift+z");
  await expect(page.getByTestId("object-count")).toHaveText("1 объекта");
  await expect(frames).toHaveCount(0);
});

test("@smoke a widget click returns keyboard shortcuts to the board without another click", async ({
  page,
}) => {
  await page.goto("/");
  const stage = page.getByTestId("board-stage");
  await placeFromShortcut(
    page,
    { x: 120, y: 120 },
    '<button onclick="this.textContent=String(Number(this.textContent)+1)">0</button>',
  );
  const frame = page.frameLocator('iframe[title="Работающая HTML-страница"]');
  await frame.getByRole("button", { name: "0" }).click();
  await expect(frame.getByRole("button", { name: "1" })).toBeVisible();
  // Wait for the observable asynchronous focus handoff. No stage.focus()
  // and no click outside the widget.
  await expect(
    page.getByRole("region", { name: "Рабочая область доски" }),
  ).toBeFocused();
  await page.keyboard.press("p");
  await expect(stage).toHaveAttribute("data-drawing-mode", "drawing.pen");
  await page.keyboard.press("Shift+Digit2");
  await expect(stage).toHaveAttribute("data-wet-ink-stroke-style", "dashed");
  await page.keyboard.press("w");
  const surface = page.getByLabel("Выделение области HTML-виджета");
  await expect(surface).toBeVisible();
  await page.keyboard.press("l");
  await expect(surface).toHaveCount(0);
  await expect(stage).toHaveAttribute("data-drawing-mode", "drawing.line");
  await expect(frame.getByRole("button", { name: "1" })).toBeVisible();
  await page.keyboard.press("Control+z");
  await expect(page.getByTestId("object-count")).toHaveText("0 объекта");
});

test("@smoke text fields and explicit HTML keyboard mode retain input, while leaving the frame restores shortcuts", async ({
  page,
}) => {
  await page.goto("/");
  const stage = page.getByTestId("board-stage");
  await placeFromShortcut(
    page,
    { x: 120, y: 120 },
    '<input aria-label="Текст виджета"><input type="range" aria-label="Ползунок"><button>Click</button><output id="key"></output><script>window.addEventListener("keydown", e => document.querySelector("#key").textContent = e.key)</script>',
  );
  const frame = page.frameLocator('iframe[title="Работающая HTML-страница"]');
  const input = frame.getByRole("textbox", { name: "Текст виджета" });
  await input.click();
  await page.keyboard.type("wp");
  await expect(input).toHaveValue("wp");
  await expect(page.getByLabel("Выделение области HTML-виджета")).toHaveCount(
    0,
  );
  await expect(stage).toHaveAttribute("data-drawing-mode", "none");
  const bounds = await stage.boundingBox();
  if (bounds === null) throw new Error("Missing board stage");
  await page.mouse.move(bounds.x + 450, bounds.y + 430);
  await page.keyboard.press("p");
  await expect(stage).toHaveAttribute("data-drawing-mode", "drawing.pen");
  await frame.getByRole("slider", { name: "Ползунок" }).click();
  await expect(
    page.getByRole("region", { name: "Рабочая область доски" }),
  ).toBeFocused();
  await page.keyboard.press("h");
  await expect(stage).toHaveAttribute("data-pan-mode", "true");
  await page.keyboard.press("p");
  await expect(stage).toHaveAttribute("data-drawing-mode", "drawing.pen");
  const keyboardMode = page.getByRole("button", { name: "Клавиатура HTML" });
  await keyboardMode.click();
  await expect(keyboardMode).toHaveAttribute("aria-pressed", "true");
  await frame.getByRole("button", { name: "Click" }).click();
  await page.keyboard.press("l");
  await expect(frame.locator("#key")).toHaveText("l");
  await expect(stage).toHaveAttribute("data-drawing-mode", "drawing.pen");
  await page.keyboard.press("Escape");
  await expect(keyboardMode).toHaveAttribute("aria-pressed", "false");
  await expect(
    page.getByRole("region", { name: "Рабочая область доски" }),
  ).toBeFocused();
  await page.keyboard.press("l");
  await expect(stage).toHaveAttribute("data-drawing-mode", "drawing.line");
  await expect(input).toHaveValue("wp");
});

test("@smoke losing Space keyup to an HTML input never leaves the board stuck in pan mode", async ({
  page,
}) => {
  await page.goto("/");
  const stage = page.getByTestId("board-stage");
  await placeFromShortcut(
    page,
    { x: 120, y: 120 },
    '<input aria-label="Текст">',
  );
  const frame = page.frameLocator('iframe[title="Работающая HTML-страница"]');
  await stage.focus();
  await page.keyboard.press("p");
  await expect(stage).toHaveAttribute("data-drawing-mode", "drawing.pen");
  await page.keyboard.down("Space");
  await expect(stage).toHaveAttribute("data-pan-mode", "true");
  await frame.getByRole("textbox", { name: "Текст" }).click();
  await page.keyboard.up("Space");
  await expect(stage).toHaveAttribute("data-pan-mode", "false");
  const bounds = await stage.boundingBox();
  if (bounds === null) throw new Error("Missing board stage");
  await page.mouse.move(bounds.x + 450, bounds.y + 430);
  await expect(
    page.getByRole("region", { name: "Рабочая область доски" }),
  ).toBeFocused();
  await page.mouse.down();
  await page.mouse.move(bounds.x + 620, bounds.y + 480, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByTestId("object-count")).toHaveText("2 объекта");
});

test("@smoke widget messages cannot simulate board keyboard shortcuts", async ({
  page,
}) => {
  await page.goto("/");
  await placeFromShortcut(
    page,
    { x: 120, y: 120 },
    "<button onclick=\"parent.postMessage({kind: 'tutorboard.html-widget.shortcut', key: 'Delete', code: 'Delete'}, '*'); this.textContent='sent'\">Send</button>",
  );
  const frame = page.frameLocator('iframe[title="Работающая HTML-страница"]');
  await frame.getByRole("button", { name: "Send" }).click();
  await expect(frame.getByRole("button", { name: "sent" })).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Рабочая область доски" }),
  ).toBeFocused();
  await expect(page.getByTestId("object-count")).toHaveText("1 объекта");
  await expect(page.locator("iframe")).toHaveCount(1);
});
