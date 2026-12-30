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

test("@smoke imports standalone SVG, fits the drawing, runs in isolation and preserves source", async ({
  page,
}) => {
  await page.goto("/");
  await openPlacement(page);
  const surface = page.getByLabel("Выделение области HTML-виджета");
  const bounds = await surface.boundingBox();
  if (bounds === null) throw new Error("Missing placement surface");
  await page.mouse.move(bounds.x + 120, bounds.y + 120);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 400, bounds.y + 300, { steps: 4 });
  await page.mouse.up();
  const editor = page.getByRole("dialog", { name: "Редактор HTML-виджета" });
  const source = `<?xml version="1.0" encoding="UTF-8"?>
<!-- original drawing -->
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "https://example.invalid/svg.dtd">
<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300">
  <rect id="drawing" width="600" height="300" fill="#227766" onclick="this.setAttribute('fill','#995500')"/>
  <text id="isolation" x="30" y="40" fill="white">wait</text>
  <script>try { parent.document.body.dataset.svgEscape = 'bad'; } catch { document.querySelector('#isolation').textContent = 'isolated'; }</script>
</svg>`;
  const input = editor.getByLabel("Загрузить HTML или SVG");
  await input.setInputFiles({
    name: "drawing.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(source),
  });
  const code = editor.getByLabel("HTML-код");
  await expect(code).toHaveValue(source);
  await expect(editor.getByRole("status")).toHaveText("Формат: SVG");

  // A rejected file never overwrites the existing draft.
  await input.setInputFiles({
    name: "bad.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from("<html>wrong format</html>"),
  });
  await expect(editor.getByRole("alert")).toContainText("корневой элемент");
  await expect(code).toHaveValue(source);
  await editor.getByRole("button", { name: "Сохранить и запустить" }).click();

  const frame = page.frameLocator('iframe[title="Работающая HTML-страница"]');
  const svg = frame.locator("svg");
  const drawing = frame.locator("#drawing");
  await expect(svg).toHaveAttribute("viewBox", "0 0 600 300");
  await expect(svg).toHaveAttribute("preserveAspectRatio", "xMidYMid meet");
  await expect(frame.locator("#isolation")).toHaveText("isolated");
  const svgDimensions = await svg.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return {
      width: rect.width,
      height: rect.height,
      viewportWidth: innerWidth,
      viewportHeight: innerHeight,
    };
  });
  expect(svgDimensions.width).toBeCloseTo(svgDimensions.viewportWidth, 0);
  expect(svgDimensions.height).toBeCloseTo(svgDimensions.viewportHeight, 0);
  const drawingDimensions = await drawing.boundingBox();
  if (drawingDimensions === null) throw new Error("Missing SVG drawing");
  expect(drawingDimensions.width / drawingDimensions.height).toBeCloseTo(2, 1);
  await drawing.click();
  await expect(drawing).toHaveAttribute("fill", "#995500");
  await expect(page.locator("body")).not.toHaveAttribute(
    "data-svg-escape",
    "bad",
  );
  await expect(
    page.getByRole("region", { name: "Рабочая область доски" }),
  ).toBeFocused();
  await page.keyboard.press("p");
  await expect(page.getByTestId("board-stage")).toHaveAttribute(
    "data-drawing-mode",
    "drawing.pen",
  );
  // Continue the lesson around the running SVG, retaining its runtime state.
  await page.mouse.move(bounds.x + 450, bounds.y + 430);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 620, bounds.y + 480, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByTestId("object-count")).toHaveText("2 объекта");
  await expect(drawing).toHaveAttribute("fill", "#995500");
  await page.keyboard.press("Control+z");
  await expect(page.getByTestId("object-count")).toHaveText("1 объекта");
  await expect(drawing).toHaveAttribute("fill", "#995500");
  await page.getByRole("button", { name: "Выйти из виджета" }).click();
  await expect(page.getByTestId("persistence-status")).toHaveText(
    "Сохранено локально",
  );
  await page.reload();
  await expect(page.getByTestId("object-count")).toHaveText("1 объекта");
  await expect(page.locator("iframe")).toHaveCount(0);
  await page.keyboard.press("v");
  await page.mouse.click(bounds.x + 200, bounds.y + 180);
  await page.getByRole("button", { name: "Редактировать HTML" }).click();
  await expect(editor.getByLabel("HTML-код")).toHaveValue(source);
  await expect(editor.getByRole("status")).toHaveText("Формат: SVG");
  await editor.getByRole("button", { name: "Сохранить и запустить" }).click();
  await expect(svg).toHaveAttribute("viewBox", "0 0 600 300");
  await expect(drawing).toHaveAttribute("fill", "#227766");
});

test("@smoke pasted SVG fits an existing viewBox while imported HTML keeps its layout", async ({
  page,
}) => {
  await page.goto("/");
  await placeFromShortcut(
    page,
    { x: 120, y: 120 },
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -20 100 50" width="10" height="5"><rect x="-10" y="-20" width="100" height="50"/></svg>',
  );
  const first = page
    .frameLocator('iframe[title="Работающая HTML-страница"]')
    .first();
  await expect(first.locator("svg")).toHaveAttribute(
    "viewBox",
    "-10 -20 100 50",
  );
  await expect(first.locator("svg")).toHaveCSS("width", "280px");
  await expect(first.locator("svg")).toHaveCSS("height", "180px");
  await page.getByTestId("board-stage").focus();
  await page.keyboard.press("w");
  const surface = page.getByLabel("Выделение области HTML-виджета");
  const bounds = await surface.boundingBox();
  if (bounds === null) throw new Error("Missing placement surface");
  await page.mouse.move(bounds.x + 580, bounds.y + 140);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 860, bounds.y + 320);
  await page.mouse.up();
  const editor = page.getByRole("dialog", { name: "Редактор HTML-виджета" });
  const html =
    '<!doctype html><svg width="40" height="20"><rect width="40" height="20"/></svg><p>HTML</p>';
  await editor.getByLabel("Загрузить HTML или SVG").setInputFiles({
    name: "lesson.html",
    mimeType: "text/html",
    buffer: Buffer.from(html),
  });
  await expect(editor.getByLabel("HTML-код")).toHaveValue(html);
  await expect(editor.getByRole("status")).toHaveText("Формат: HTML");
  await editor.getByRole("button", { name: "Сохранить и запустить" }).click();
  const second = page
    .frameLocator('iframe[title="Работающая HTML-страница"]')
    .nth(1);
  await expect(second.getByText("HTML")).toBeVisible();
  await expect(second.locator("svg")).toHaveCSS("width", "40px");
  await expect(second.locator("svg")).toHaveCSS("height", "20px");
  await expect(first.locator("svg")).toHaveCSS("width", "280px");
});

test("@smoke SVG without viewBox or dimensions fits its geometry, including negative coordinates", async ({
  page,
}) => {
  await page.goto("/");
  await placeFromShortcut(
    page,
    { x: 120, y: 120 },
    '<svg xmlns="http://www.w3.org/2000/svg"><rect x="-100" y="-40" width="200" height="80"/></svg>',
  );
  const frame = page.frameLocator('iframe[title="Работающая HTML-страница"]');
  await expect(frame.locator("svg")).toHaveAttribute(
    "viewBox",
    "-105 -45 210 90",
  );
  await expect(frame.locator("rect")).toBeVisible();
});

test("@smoke exports the live widget raster through PDF hotkey and PNG/SVG settings", async ({
  page,
}) => {
  await page.goto("/");
  await placeFromShortcut(
    page,
    { x: 120, y: 120 },
    `
    <!doctype html><html><body style="margin:0;background:#ff00ff">
    <button onclick="document.body.style.background='#00ff00';this.textContent='Changed'">Change</button>
    </body></html>`,
  );
  const frame = page.frameLocator('iframe[title="Работающая HTML-страница"]');
  await frame.getByRole("button", { name: "Change" }).click();
  await expect(frame.getByRole("button", { name: "Changed" })).toBeVisible();

  await page.getByTestId("board-stage").focus();
  const pdfPromise = page.waitForEvent("download");
  await page.keyboard.press("Shift+s");
  const pdf = await pdfPromise;
  expect(pdf.suggestedFilename()).toBe("tutorboard-board.pdf");
  const pdfPath = await pdf.path();
  const { readFile } = await import("node:fs/promises");
  const { PDFDocument, PDFName, PDFRawStream } = await import("pdf-lib");
  const { inflateSync } = await import("node:zlib");
  const pdfDoc = await PDFDocument.load(await readFile(pdfPath));
  const images = pdfDoc.context
    .enumerateIndirectObjects()
    .flatMap(([, value]) =>
      value instanceof PDFRawStream &&
      value.dict.get(PDFName.of("Subtype")) === PDFName.of("Image") &&
      value.dict.get(PDFName.of("ColorSpace")) === PDFName.of("DeviceRGB")
        ? [inflateSync(value.getContents())]
        : [],
    );
  expect(
    images.some((bytes) =>
      bytes.includes(Buffer.from([0, 255, 0, 0, 255, 0, 0, 255, 0])),
    ),
  ).toBe(true);

  await page.getByRole("button", { name: "Развернуть инструменты" }).hover();
  await page.getByRole("button", { name: "Настройки доски" }).click();
  const settings = page.getByRole("dialog", { name: "Настройки доски" });
  const svgPromise = page.waitForEvent("download");
  await settings.getByRole("button", { name: "Снимок SVG" }).click();
  const svg = await readFile(await (await svgPromise).path(), "utf8");
  expect(svg).toContain('href="data:image/png;base64,');
  expect(svg).not.toContain("onclick");
  expect(svg).not.toContain("<script");

  const pngPromise = page.waitForEvent("download");
  await settings.getByRole("button", { name: "Снимок PNG" }).click();
  const png = await readFile(await (await pngPromise).path());
  const { createRequire } = await import("node:module");
  const { PNG } = createRequire(import.meta.url)("pngjs") as {
    PNG: {
      sync: {
        read(input: Buffer): { data: Buffer; width: number; height: number };
      };
    };
  };
  const decoded = PNG.sync.read(png);
  const center =
    4 *
    (Math.floor(decoded.height / 2) * decoded.width +
      Math.floor(decoded.width / 2));
  expect([...decoded.data.subarray(center, center + 4)]).toEqual([
    0, 255, 0, 255,
  ]);
  // Capture is read-only and does not reload the running frame.
  await expect(frame.getByRole("button", { name: "Changed" })).toHaveCount(1);
});

test("@smoke exports separate live SVG and canvas widgets and keeps stopped source inert", async ({
  page,
}) => {
  await page.goto("/");
  await placeFromShortcut(
    page,
    { x: 120, y: 120 },
    `
    <!doctype html><canvas width="100" height="100" style="position:absolute;inset:0;width:100%;height:100%"></canvas>
    <script>const context=document.querySelector('canvas').getContext('2d');
    context.fillStyle='#ff0000';context.fillRect(0,0,100,100)</script>`,
  );
  await placeFromShortcut(
    page,
    { x: 550, y: 120 },
    `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 180"><rect width="280" height="180" fill="#0000ff"/></svg>`.trim(),
  );
  const frames = page.locator('iframe[title="Работающая HTML-страница"]');
  await expect(frames).toHaveCount(2);
  await expect(
    page
      .frameLocator('iframe[title="Работающая HTML-страница"]')
      .nth(1)
      .locator("svg"),
  ).toBeVisible();

  await page.getByRole("button", { name: "Развернуть инструменты" }).hover();
  await page.getByRole("button", { name: "Настройки доски" }).click();
  const settings = page.getByRole("dialog", { name: "Настройки доски" });
  const firstDownload = page.waitForEvent("download");
  await settings.getByRole("button", { name: "Снимок SVG" }).click();
  const { readFile } = await import("node:fs/promises");
  const svg = await readFile(await (await firstDownload).path(), "utf8");
  const matches = [...svg.matchAll(/href="data:image\/png;base64,([^"]+)"/g)];
  expect(matches).toHaveLength(2);
  const { createRequire } = await import("node:module");
  const { PNG } = createRequire(import.meta.url)("pngjs") as {
    PNG: {
      sync: {
        read(input: Buffer): { data: Buffer; width: number; height: number };
      };
    };
  };
  const colors = matches.map(([, base64]) => {
    if (base64 === undefined) throw new Error("Missing widget raster");
    const decoded = PNG.sync.read(Buffer.from(base64, "base64"));
    const center =
      4 *
      (Math.floor(decoded.height / 2) * decoded.width +
        Math.floor(decoded.width / 2));
    return [...decoded.data.subarray(center, center + 4)];
  });
  expect(colors).toEqual([
    [255, 0, 0, 255],
    [0, 0, 255, 255],
  ]);

  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Выйти из виджета" }).first().click();
  await expect(frames).toHaveCount(1);
  await page.getByRole("button", { name: "Развернуть инструменты" }).hover();
  await page.getByRole("button", { name: "Настройки доски" }).click();
  const secondDownload = page.waitForEvent("download");
  await settings.getByRole("button", { name: "Снимок SVG" }).click();
  const stopped = await readFile(await (await secondDownload).path(), "utf8");
  expect([...stopped.matchAll(/href="data:image\/png;base64,/g)]).toHaveLength(
    1,
  );
  expect(await frames.count()).toBe(1);
});

test("@smoke rejects a widget-supplied non-PNG snapshot without losing the board export", async ({
  page,
}) => {
  await page.goto("/");
  await placeFromShortcut(
    page,
    { x: 120, y: 120 },
    `
    <p>Untrusted widget</p><script>
    window.addEventListener('message', event => {
      if (event.data?.kind === 'tutorboard.html-widget.snapshot') {
        event.ports[0].postMessage('data:image/svg+xml,<svg onload="alert(1)"/>');
      }
    });
    </script>`,
  );
  await expect(
    page
      .frameLocator('iframe[title="Работающая HTML-страница"]')
      .getByText("Untrusted widget"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Развернуть инструменты" }).hover();
  await page.getByRole("button", { name: "Настройки доски" }).click();
  const download = page.waitForEvent("download");
  await page
    .getByRole("dialog", { name: "Настройки доски" })
    .getByRole("button", { name: "Снимок SVG" })
    .click();
  const { readFile } = await import("node:fs/promises");
  const svg = await readFile(await (await download).path(), "utf8");
  expect(svg).toContain("HTML-виджет");
  expect(svg).not.toContain("data:image/svg+xml");
  expect(svg).not.toContain("onload=");
  await expect(
    page
      .getByText("Не удалось снять содержимое виджетов: 1.", { exact: false })
      .first(),
  ).toBeVisible();
});
