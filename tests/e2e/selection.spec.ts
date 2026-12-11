import { expect, test } from "@playwright/test";
import { revealBoardToolDock } from "./board-tool-dock.js";
import type { Page } from "@playwright/test";
import { rightDoubleClickAt } from "./coordinate-plot-interaction.js";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  // Screen gestures below are expressed in pixels; stored positions are world units.
  await expect(page.getByTestId("viewport-zoom")).toHaveText("800%");
  await page.getByRole("button", { name: "Развернуть инструменты" }).hover();
  await expect(
    page.getByRole("application", { name: "Бесконечное полотно TutorBoard" }),
  ).toBeVisible();

  const draw = async (
    tool: "Прямоугольник (R)" | "Эллипс (E)" | "Текст (T)",
    start: { x: number; y: number },
    finish = start,
  ) => {
    await page.keyboard.press(
      tool === "Прямоугольник (R)" ? "r" : tool === "Эллипс (E)" ? "e" : "t",
    );
    const from = await stagePoint(page, start.x, start.y);
    const to = await stagePoint(page, finish.x, finish.y);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 3 });
    await page.mouse.up();
    if (tool === "Текст (T)") {
      const editor = page.getByRole("textbox", {
        name: "Редактор текста на доске",
      });
      await expect(editor).toBeVisible();
      await editor.press("Control+Enter");
      await expect(editor).toHaveCount(0);
    }
  };
  await draw("Прямоугольник (R)", { x: 300, y: 160 }, { x: 400, y: 260 });
  await draw("Эллипс (E)", { x: 500, y: 160 }, { x: 560, y: 220 });
  await draw("Текст (T)", { x: 650, y: 210 });
  await expect(page.getByTestId("object-count")).toHaveText("3 объекта");
  await page.keyboard.press("v");
});

async function stagePoint(page: Page, x: number, y: number) {
  const bounds = await page.getByTestId("board-stage").boundingBox();
  expect(bounds).not.toBeNull();
  if (bounds === null) throw new Error("Canvas has no bounds.");
  return { x: bounds.x + x, y: bounds.y + y };
}

async function dragMarquee(page: Page) {
  const start = await stagePoint(page, 250, 110);
  const finish = await stagePoint(page, 700, 310);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(finish.x, finish.y, { steps: 5 });
  await expect(page.getByTestId("board-stage")).toHaveAttribute(
    "data-selecting",
    "true",
  );
  return { finish, start };
}

test("selects and moves an object with a zoom-independent world delta", async ({
  page,
}) => {
  const start = await stagePoint(page, 320, 160);
  await page.mouse.click(start.x, start.y);
  const finish = await stagePoint(page, 390, 200);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(finish.x, finish.y, { steps: 5 });
  await page.mouse.up();

  await expect(page.getByTestId("selection-count")).toHaveText("1 выбрано");
  await expect(page.getByTestId("first-object-position")).toHaveText(
    "Объект: 46.25, 25",
  );
});

test("supports additive selection, lock and delete", async ({ page }) => {
  const rectangle = await stagePoint(page, 320, 160);
  await page.mouse.click(rectangle.x, rectangle.y);
  const ellipse = await stagePoint(page, 551, 169);
  await page.keyboard.down("Shift");
  await page.mouse.click(ellipse.x, ellipse.y);
  await page.keyboard.up("Shift");
  await expect(page.getByTestId("selection-count")).toHaveText("2 выбрано");
  await rightDoubleClickAt(page, ellipse);

  await page
    .getByRole("button", { name: "Заблокировать", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Разблокировать", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Разблокировать", exact: true })
    .click();
  await page.getByRole("button", { name: "Удалить" }).click();
  await expect(page.getByTestId("object-count")).toHaveText("1 объекта");
  await expect(page.getByTestId("selection-count")).toHaveText("0 выбрано");
});

test("selects objects with a marquee", async ({ page }) => {
  await dragMarquee(page);
  await page.mouse.up();
  await expect(page.getByTestId("selection-count")).toHaveText("3 выбрано");
});

test("cancels a marquee preview with Escape", async ({ page }) => {
  await dragMarquee(page);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(page.getByTestId("selection-count")).toHaveText("0 выбрано");
  await expect(page.getByTestId("board-stage")).toHaveAttribute(
    "data-selection-mode",
    "selection.select",
  );
});

test("Escape switches a drawing tool to rectangle selection", async ({
  page,
}) => {
  await page.keyboard.press("r");
  await expect(page.getByTestId("board-stage")).toHaveAttribute(
    "data-drawing-mode",
    "drawing.rectangle",
  );

  await page.keyboard.press("Escape");

  await expect(page.getByTestId("board-stage")).toHaveAttribute(
    "data-selection-mode",
    "selection.select",
  );
});

test("scales and rotates a selected figure with undo support", async ({
  page,
}) => {
  const rectangle = await stagePoint(page, 320, 160);
  await page.mouse.click(rectangle.x, rectangle.y);
  await rightDoubleClickAt(page, rectangle);
  await page
    .getByRole("button", { name: "Увеличить выделение на 10%" })
    .click();
  await page
    .getByRole("button", { name: "Повернуть выделение на 15 градусов" })
    .click();
  await expect(page.getByTestId("first-object-transform")).toHaveText(
    "Масштаб: 1.1, 1.1 · Поворот: 15°",
  );
  await page.keyboard.press("Control+z");
  await expect(page.getByTestId("first-object-transform")).toHaveText(
    "Масштаб: 1.1, 1.1 · Поворот: 0°",
  );
  await page.keyboard.press("Control+z");
  await expect(page.getByTestId("first-object-transform")).toHaveText(
    "Масштаб: 1, 1 · Поворот: 0°",
  );
});

test("resizes a selected figure by dragging a transformer handle", async ({
  page,
}) => {
  const rectangle = await stagePoint(page, 320, 160);
  await page.mouse.click(rectangle.x, rectangle.y);
  await expect(page.getByTestId("board-stage")).toHaveAttribute(
    "data-transformable-count",
    "1",
  );

  const handle = await stagePoint(page, 400, 260);
  const finish = await stagePoint(page, 470, 320);
  await page.mouse.move(handle.x, handle.y);
  await page.mouse.down();
  await page.mouse.move(finish.x, finish.y, { steps: 6 });
  await expect(page.getByTestId("board-stage")).toHaveAttribute(
    "data-transforming",
    "true",
  );
  await page.mouse.up();

  await expect(page.getByTestId("first-object-transform")).not.toHaveText(
    "Масштаб: 1, 1 · Поворот: 0°",
  );
  await page.keyboard.press("Control+z");
  await expect(page.getByTestId("first-object-transform")).toHaveText(
    "Масштаб: 1, 1 · Поворот: 0°",
  );
});

test("rotates a selected figure by dragging the rotation handle", async ({
  page,
}) => {
  const rectangle = await stagePoint(page, 320, 160);
  await page.mouse.click(rectangle.x, rectangle.y);
  const rotationHandle = await stagePoint(page, 350, 134);
  const finish = await stagePoint(page, 426, 210);
  await page.mouse.move(rotationHandle.x, rotationHandle.y);
  await page.mouse.down();
  await page.mouse.move(finish.x, finish.y, { steps: 8 });
  await page.mouse.up();

  await expect(page.getByTestId("first-object-transform")).toHaveText(
    "Масштаб: 1, 1 · Поворот: 90°",
  );
});

test("uses the explicit selection tool for an existing figure", async ({
  page,
}) => {
  await page.keyboard.press("r");
  await expect(page.getByTestId("board-stage")).toHaveAttribute(
    "data-drawing-mode",
    "drawing.rectangle",
  );

  await page.keyboard.press("v");
  const rectangle = await stagePoint(page, 320, 160);
  await page.mouse.click(rectangle.x, rectangle.y);
  await expect(page.getByTestId("selection-count")).toHaveText("1 выбрано");
  await rightDoubleClickAt(page, rectangle);
  await expect(
    page.getByRole("button", { name: "Увеличить выделение на 10%" }),
  ).toBeVisible();
});

test("selects a thin line from nearby canvas without pixel hunting", async ({
  page,
}) => {
  await page.keyboard.press("l");
  const start = await stagePoint(page, 280, 360);
  const finish = await stagePoint(page, 520, 360);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(finish.x, finish.y, { steps: 6 });
  await page.mouse.up();

  await page.keyboard.press("v");
  const nearLine = await stagePoint(page, 400, 370);
  await page.mouse.click(nearLine.x, nearLine.y);

  await expect(page.getByTestId("selection-count")).toHaveText("1 выбрано");
});

test(
  "drags a multi-selection from empty space inside its aggregate bounds",
  { tag: "@smoke" },
  async ({ page }) => {
    const rectangle = await stagePoint(page, 320, 180);
    await page.mouse.click(rectangle.x, rectangle.y);
    const ellipse = await stagePoint(page, 530, 190);
    await page.keyboard.down("Shift");
    await page.mouse.click(ellipse.x, ellipse.y);
    await page.keyboard.up("Shift");
    await expect(page.getByTestId("selection-count")).toHaveText("2 выбрано");

    const aggregateGap = await stagePoint(page, 450, 200);
    const finish = await stagePoint(page, 490, 230);
    await page.mouse.move(aggregateGap.x, aggregateGap.y);
    await page.mouse.down();
    await page.mouse.move(finish.x, finish.y, { steps: 5 });
    await page.mouse.up();

    await expect(page.getByTestId("selection-count")).toHaveText("2 выбрано");
    await expect(page.getByTestId("first-object-position")).toHaveText(
      "Объект: 42.5, 23.75",
    );

    await page.keyboard.press("Control+z");
    await expect(page.getByTestId("first-object-position")).toHaveText(
      "Объект: 37.5, 20",
    );
  },
);

test("does not move a locked multi-selection from its aggregate gap", async ({
  page,
}) => {
  const rectangle = await stagePoint(page, 320, 180);
  await page.mouse.click(rectangle.x, rectangle.y);
  const ellipse = await stagePoint(page, 530, 190);
  await page.keyboard.down("Shift");
  await page.mouse.click(ellipse.x, ellipse.y);
  await page.keyboard.up("Shift");
  await expect(page.getByTestId("selection-count")).toHaveText("2 выбрано");
  const ellipseContour = await stagePoint(page, 551, 169);
  await rightDoubleClickAt(page, ellipseContour);
  await page
    .getByRole("button", { name: "Заблокировать", exact: true })
    .click();

  const aggregateGap = await stagePoint(page, 450, 200);
  const finish = await stagePoint(page, 500, 240);
  await page.mouse.move(aggregateGap.x, aggregateGap.y);
  await page.mouse.down();
  await page.mouse.move(finish.x, finish.y, { steps: 5 });
  await page.mouse.up();

  await expect(page.getByTestId("selection-count")).toHaveText("2 выбрано");
  await expect(page.getByTestId("first-object-position")).toHaveText(
    "Объект: 37.5, 20",
  );
});

test("right drag switches to canvas movement and pans the viewport", async ({
  page,
}) => {
  await page.keyboard.press("r");
  const start = await stagePoint(page, 650, 350);
  const finish = await stagePoint(page, 720, 400);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down({ button: "right" });
  await expect(page.getByTestId("board-stage")).toHaveAttribute(
    "data-panning",
    "true",
  );
  await page.mouse.move(finish.x, finish.y, { steps: 5 });
  await page.mouse.up({ button: "right" });
  await revealBoardToolDock(page);
  await expect(
    page.getByRole("button", { name: "Перемещение (H)" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("viewport-offset")).toHaveText("x 70 · y 50");
});

test("chooses all eight line styles from a popover", async ({ page }) => {
  const rectangle = await stagePoint(page, 320, 160);
  await page.mouse.click(rectangle.x, rectangle.y);
  await rightDoubleClickAt(page, rectangle);
  const menu = page.getByRole("menu", { name: "Стиль линии" });
  for (const label of [
    "Тонкая",
    "Толстая",
    "Пунктирная",
    "Точка-пунктир",
    "Волнистая",
    "Карандаш — скетчбук",
    "Ручка — скетчбук",
    "Маркер",
  ]) {
    await page.getByRole("button", { name: /^Стиль линии:/ }).click();
    await expect(menu).toBeVisible();
    await page.getByRole("menuitemradio", { name: label }).click();
    await expect(menu).toHaveCount(0);
  }
});

test("selects selectively with a freeform lasso", async ({ page }) => {
  await revealBoardToolDock(page);
  await page.getByRole("button", { name: "Выделение" }).click();
  await page.getByRole("menuitemradio", { name: "Лассо (Shift+V)" }).click();
  const traceLasso = async (
    points: readonly (readonly [number, number])[],
    modifier?: "Alt" | "Shift",
  ) => {
    if (modifier !== undefined) await page.keyboard.down(modifier);
    const first = await stagePoint(page, points[0]![0], points[0]![1]);
    await page.mouse.move(first.x, first.y);
    await page.mouse.down();
    for (const [x, y] of points.slice(1)) {
      const point = await stagePoint(page, x, y);
      await page.mouse.move(point.x, point.y, { steps: 3 });
    }
    await page.mouse.up();
    if (modifier !== undefined) await page.keyboard.up(modifier);
  };
  await traceLasso([
    [250, 110],
    [610, 110],
    [610, 300],
    [250, 300],
    [250, 110],
  ]);
  await expect(page.getByTestId("selection-count")).toHaveText("2 выбрано");
  await traceLasso(
    [
      [600, 400],
      [760, 400],
      [760, 100],
      [600, 100],
      [600, 400],
    ],
    "Shift",
  );
  await expect(page.getByTestId("selection-count")).toHaveText("3 выбрано");
});

test(
  "rotates a line by one endpoint around the fixed opposite endpoint with one undo",
  { tag: "@smoke" },
  async ({ page }) => {
    await dragMarquee(page);
    await page.mouse.up();
    await page.keyboard.press("Delete");
    await expect(page.getByTestId("object-count")).toHaveText("0 объекта");

    await page.keyboard.press("l");
    const start = await stagePoint(page, 300, 360);
    const end = await stagePoint(page, 540, 360);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x, end.y, { steps: 6 });
    await page.mouse.up();
    await expect(page.getByTestId("object-count")).toHaveText("1 объекта");

    await page.keyboard.press("v");
    const nearLine = await stagePoint(page, 420, 370);
    await page.mouse.click(nearLine.x, nearLine.y);
    await expect(page.getByTestId("selection-count")).toHaveText("1 выбрано");

    const target = await stagePoint(page, 300, 520);
    await page.mouse.move(end.x, end.y);
    await page.mouse.down();
    await page.mouse.move(target.x, target.y, { steps: 8 });
    await expect(page.getByTestId("board-stage")).toHaveAttribute(
      "data-transforming",
      "true",
    );
    await page.mouse.up();

    await expect(page.getByTestId("board-stage")).toHaveAttribute(
      "data-transforming",
      "false",
    );
    await expect(page.getByTestId("first-object-position")).toHaveText(
      "Объект: 37.5, 45",
    );
    await expect(page.getByTestId("first-object-transform")).toHaveText(
      "Масштаб: 1, 1 · Поворот: 90°",
    );

    await page.keyboard.press("Control+z");
    await expect(page.getByTestId("object-count")).toHaveText("1 объекта");
    await expect(page.getByTestId("first-object-transform")).toHaveText(
      "Масштаб: 1, 1 · Поворот: 0°",
    );
    await page.keyboard.press("Control+z");
    await expect(page.getByTestId("object-count")).toHaveText("0 объекта");
  },
);

test(
  "does not create history when a line endpoint is clicked without dragging",
  { tag: "@smoke" },
  async ({ page }) => {
    await dragMarquee(page);
    await page.mouse.up();
    await page.keyboard.press("Delete");

    await page.keyboard.press("l");
    const start = await stagePoint(page, 300, 360);
    const end = await stagePoint(page, 540, 360);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x, end.y, { steps: 6 });
    await page.mouse.up();

    await page.keyboard.press("v");
    const nearLine = await stagePoint(page, 420, 370);
    await page.mouse.click(nearLine.x, nearLine.y);
    await expect(page.getByTestId("selection-count")).toHaveText("1 выбрано");

    await page.mouse.click(end.x, end.y);
    await expect(page.getByTestId("first-object-transform")).toHaveText(
      "Масштаб: 1, 1 · Поворот: 0°",
    );

    await page.keyboard.press("Control+z");
    await expect(page.getByTestId("object-count")).toHaveText("0 объекта");
  },
);

test(
  "cancels an in-progress line endpoint rotation without history mutation",
  { tag: "@smoke" },
  async ({ page }) => {
    await dragMarquee(page);
    await page.mouse.up();
    await page.keyboard.press("Delete");

    await page.keyboard.press("l");
    const start = await stagePoint(page, 300, 360);
    const end = await stagePoint(page, 540, 360);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x, end.y, { steps: 6 });
    await page.mouse.up();

    await page.keyboard.press("v");
    const nearLine = await stagePoint(page, 420, 370);
    await page.mouse.click(nearLine.x, nearLine.y);

    const target = await stagePoint(page, 300, 520);
    await page.mouse.move(end.x, end.y);
    await page.mouse.down();
    await page.mouse.move(target.x, target.y, { steps: 6 });
    await page.keyboard.press("Escape");
    await page.mouse.up();

    await expect(page.getByTestId("board-stage")).toHaveAttribute(
      "data-transforming",
      "false",
    );
    await expect(page.getByTestId("first-object-position")).toHaveText(
      "Объект: 37.5, 45",
    );
    await expect(page.getByTestId("first-object-transform")).toHaveText(
      "Масштаб: 1, 1 · Поворот: 0°",
    );

    await page.keyboard.press("Control+z");
    await expect(page.getByTestId("object-count")).toHaveText("0 объекта");
  },
);

test(
  "rotates a line endpoint correctly after pan and zoom",
  { tag: "@smoke" },
  async ({ page }) => {
    await dragMarquee(page);
    await page.mouse.up();
    await page.keyboard.press("Delete");

    const panStart = await stagePoint(page, 650, 350);
    const panFinish = await stagePoint(page, 720, 400);
    await page.mouse.move(panStart.x, panStart.y);
    await page.mouse.down({ button: "right" });
    await page.mouse.move(panFinish.x, panFinish.y, { steps: 5 });
    await page.mouse.up({ button: "right" });
    await expect(page.getByTestId("viewport-offset")).toHaveText("x 70 · y 50");

    await page.keyboard.press("l");
    const start = await stagePoint(page, 370, 410);
    const end = await stagePoint(page, 610, 410);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x, end.y, { steps: 6 });
    await page.mouse.up();

    await page.keyboard.press("v");
    const nearLine = await stagePoint(page, 490, 420);
    await page.mouse.click(nearLine.x, nearLine.y);
    await expect(page.getByTestId("selection-count")).toHaveText("1 выбрано");

    const stage = page.getByTestId("board-stage");
    const position = page.getByTestId("first-object-position");
    await expect(position).toHaveText("Объект: 37.5, 45");

    // A new board starts at the zoom ceiling. Zoom out around the fixed
    // endpoint so the gesture actually changes the camera before rotation.
    await page.mouse.move(start.x, start.y);
    await page.mouse.wheel(0, 100);
    await expect(stage).toHaveAttribute("data-viewport-zoom", "7.4074");
    await expect(position).toHaveText("Объект: 37.5, 45");

    const zoomedEnd = await stagePoint(page, 370 + 240 / 1.08, 410);
    const target = await stagePoint(page, 370, 590);
    await page.mouse.move(zoomedEnd.x, zoomedEnd.y);
    await page.mouse.down();
    await page.mouse.move(target.x, target.y, { steps: 8 });
    await expect(stage).toHaveAttribute("data-transforming", "true");
    await page.mouse.up();

    await expect(stage).toHaveAttribute("data-transforming", "false");
    await expect(position).toHaveText("Объект: 37.5, 45");
    await expect(page.getByTestId("first-object-transform")).toHaveText(
      "Масштаб: 1, 1 · Поворот: 90°",
    );
  },
);
