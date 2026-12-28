import { expect, test, type Page, type Route } from "@playwright/test";
import { revealBoardToolDock } from "../e2e/board-tool-dock.js";

const source = "<html><body><h1>AI lesson</h1></body></html>";
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC",
  "base64",
);

async function openAi(page: Page) {
  await revealBoardToolDock(page);
  await page.getByRole("button", { name: "Медиа" }).click();
  await page.getByRole("menuitem", { name: "HTML-виджет" }).click();
  const surface = page.getByLabel("Выделение области HTML-виджета");
  await expect(surface).toBeVisible();
  const bounds = await surface.boundingBox();
  if (!bounds) throw new Error("Missing placement surface");
  await page.mouse.move(bounds.x + 180, bounds.y + 150);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 490, bounds.y + 360, { steps: 4 });
  await page.mouse.up();
  await page.getByRole("button", { name: "AI-генерация" }).click();
  await expect(page.getByText("qwen3:8b · текст и изображение")).toBeVisible();
  return bounds;
}

async function setup(page: Page) {
  await page.route("**/api/solo/widget-ai/status", (route) =>
    route.fulfill({
      json: {
        token: "test-token",
        providers: [
          { id: "ollama", model: "qwen3:8b", configured: true, vision: true },
          {
            id: "yandex",
            model: "vision-model",
            configured: true,
            vision: true,
          },
        ],
      },
    }),
  );
  await page.goto("/");
  await expect(page.getByTestId("persistence-status")).toHaveText(
    "Сохранено локально",
  );
}

test("AI photo and prompt are submitted once; board drawing and shortcuts work while generation runs", async ({
  page,
}) => {
  await setup(page);
  let deliver: (route: Route) => void = () => undefined;
  const pending = new Promise<Route>((resolve) => {
    deliver = resolve;
  });
  let release: () => void = () => undefined;
  const done = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/solo/widget-ai/generate", async (route) => {
    deliver(route);
    await done;
    await route.fulfill({ json: { source } });
  });
  const bounds = await openAi(page);
  await page.getByLabel("Запрос для ИИ").fill("Визуализируй");
  await page.getByLabel("Изображение для ИИ").setInputFiles({
    name: "task.png",
    mimeType: "image/png",
    buffer: png,
  });
  await expect(page.getByAltText("Прикреплённое изображение")).toBeVisible();
  await page.getByLabel("Автоматически запустить сгенерированный код").check();
  await page.getByRole("button", { name: "Сгенерировать на доске" }).click();
  const route = await pending;
  expect(route.request().headers()["x-tutorboard-ai"]).toBe("test-token");
  expect(route.request().postDataJSON()).toEqual({
    provider: "ollama",
    format: "auto",
    prompt: "Визуализируй",
    image: { mime: "image/png", base64: png.toString("base64") },
    cloudConsent: false,
  });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByText("ИИ генерирует виджет. Можно продолжать работу."),
  ).toBeVisible();
  try {
    await page.keyboard.press("p");
    await page.mouse.move(bounds.x + 560, bounds.y + 420);
    await page.mouse.down();
    await page.mouse.move(bounds.x + 640, bounds.y + 470, { steps: 8 });
    await page.mouse.up();
    await expect(page.getByTestId("object-count")).toHaveText("1 объекта");
  } finally {
    release();
  }
  await expect(page.getByText("AI-виджет размещён и запущен.")).toBeVisible();
  await expect(page.getByTestId("object-count")).toHaveText("2 объекта");
  await expect(
    page
      .frameLocator('iframe[title="Работающая HTML-страница"]')
      .getByRole("heading", { name: "AI lesson" }),
  ).toBeVisible();
  await expect(page.getByTestId("persistence-status")).toHaveText(
    "Сохранено локально",
  );
  await page.reload();
  await expect(page.getByTestId("object-count")).toHaveText("2 объекта");
  await expect(page.locator("iframe")).toHaveCount(0);
});

test("cloud consent is explicit, and generated SVG requires explicit launch by default", async ({
  page,
}) => {
  await setup(page);
  await page.route("**/api/solo/widget-ai/generate", async (route) => {
    expect(route.request().postDataJSON()).toMatchObject({
      provider: "yandex",
      cloudConsent: true,
      format: "svg",
    });
    await route.fulfill({
      json: {
        source:
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text x="0" y="20">AI SVG</text></svg>',
      },
    });
  });
  const bounds = await openAi(page);
  await page
    .getByRole("combobox", { name: "Модель", exact: true })
    .selectOption("yandex");
  await page
    .getByRole("combobox", { name: "Формат", exact: true })
    .selectOption("svg");
  await page.getByLabel("Запрос для ИИ").fill("Построй схему");
  const submit = page.getByRole("button", { name: "Сгенерировать на доске" });
  await expect(submit).toBeDisabled();
  await page.getByLabel("Разрешаю отправить запрос").check();
  await expect(submit).toBeEnabled();
  await page.getByLabel("Запрос для ИИ").fill("Новая схема");
  await expect(submit).toBeDisabled();
  await page.getByLabel("Разрешаю отправить запрос").check();
  await submit.click();
  await expect(
    page.getByText("AI-виджет размещён. Выберите рамку для запуска."),
  ).toBeVisible();
  await expect(page.getByTestId("object-count")).toHaveText("1 объекта");
  await expect(page.locator("iframe")).toHaveCount(0);
  await page.getByTestId("board-stage").focus();
  await page.keyboard.press("v");
  await page.mouse.click(bounds.x + 280, bounds.y + 220);
  await page.getByRole("button", { name: "Запустить HTML" }).click();
  await expect(
    page
      .frameLocator('iframe[title="Работающая HTML-страница"]')
      .getByText("AI SVG"),
  ).toBeVisible();
});

test("cancelled generation cannot create a late widget", async ({ page }) => {
  await setup(page);
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let started: () => void = () => undefined;
  const begin = new Promise<void>((resolve) => {
    started = resolve;
  });
  let finished: () => void = () => undefined;
  const end = new Promise<void>((resolve) => {
    finished = resolve;
  });
  await page.route("**/api/solo/widget-ai/generate", async (route) => {
    started();
    await gate;
    try {
      await route.fulfill({ json: { source } });
    } catch {
      // The aborted browser request may already be gone.
    } finally {
      finished();
    }
  });
  await openAi(page);
  await page.getByLabel("Запрос для ИИ").fill("Долгая генерация");
  await page.getByRole("button", { name: "Сгенерировать на доске" }).click();
  await begin;
  await page.getByRole("button", { name: "Отменить размещение" }).click();
  release();
  await end;
  await expect(page.getByTestId("object-count")).toHaveText("0 объекта");
  await expect(page.locator("iframe")).toHaveCount(0);
});

test("failed AI response leaves the board intact and reports the gateway error", async ({
  page,
}) => {
  await setup(page);
  await page.route("**/api/solo/widget-ai/generate", (route) =>
    route.fulfill({ status: 502, json: { error: "Модель недоступна." } }),
  );
  await openAi(page);
  await page.getByLabel("Запрос для ИИ").fill("Построй график");
  await page.getByRole("button", { name: "Сгенерировать на доске" }).click();
  await expect(page.getByText("Модель недоступна.")).toBeVisible();
  await expect(page.getByTestId("object-count")).toHaveText("0 объекта");
  await expect(page.locator("iframe")).toHaveCount(0);
  await page.getByRole("button", { name: "Закрыть", exact: true }).click();
  await openAi(page);
  await expect(page.getByLabel("Запрос для ИИ")).toBeVisible();
});

test("real Solo gateway status is accessible from the board origin", async ({
  page,
}) => {
  await page.goto("/");
  const response = await page.evaluate(async () => {
    const status = await fetch("/api/solo/widget-ai/status", {
      headers: { "X-TutorBoard-AI": "1" },
    });
    const data: unknown = await status.json();
    return { status: status.status, data };
  });
  expect(response.status).toBe(200);
  expect(response.data).toMatchObject({
    token: expect.any(String),
    providers: [{ id: "ollama" }, { id: "yandex" }],
  });
});

const revisedSource = "<html><body><h1>Revised lesson</h1></body></html>";
const frameSelector = 'iframe[title="Работающая HTML-страница"]';

async function createLiveWidget(page: Page, html = source) {
  await revealBoardToolDock(page);
  await page.getByRole("button", { name: "Медиа" }).click();
  await page.getByRole("menuitem", { name: "HTML-виджет" }).click();
  const surface = page.getByLabel("Выделение области HTML-виджета");
  await expect(surface).toBeVisible();
  const bounds = await surface.boundingBox();
  if (!bounds) throw new Error("Missing placement surface");
  await page.mouse.move(bounds.x + 180, bounds.y + 150);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 490, bounds.y + 360, { steps: 4 });
  await page.mouse.up();
  await page.getByLabel("HTML-код").fill(html);
  await page.getByRole("button", { name: "Сохранить и запустить" }).click();
  await expect(page.locator(frameSelector)).toHaveCount(1);
  return bounds;
}

async function beginRevision(page: Page, prompt: string, autoRun = false) {
  await page
    .getByRole("button", { name: "Доработать ИИ", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Доработка виджета с ИИ" }),
  ).toBeVisible();
  await expect(page.getByText("qwen3:8b · текст и изображение")).toBeVisible();
  await page.getByLabel("Запрос для ИИ").fill(prompt);
  if (autoRun)
    await page
      .getByLabel("Автоматически запустить сгенерированный код")
      .check();
  await page.getByRole("button", { name: "Доработать на доске" }).click();
}

function delayedReply(page: Page, markup: string) {
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let deliver: (route: Route) => void = () => undefined;
  const request = new Promise<Route>((resolve) => {
    deliver = resolve;
  });
  let completed: () => void = () => undefined;
  const end = new Promise<void>((resolve) => {
    completed = resolve;
  });
  const register = page.route(
    "**/api/solo/widget-ai/generate",
    async (route) => {
      deliver(route);
      await gate;
      try {
        await route.fulfill({ json: { source: markup } });
      } catch {
        // The cancelled request may already be gone.
      } finally {
        completed();
      }
    },
  );
  return { register, request, release, end };
}

test("AI revision replaces the source of the same running widget; parallel drawing and Undo remain available", async ({
  page,
}) => {
  await setup(page);
  const bounds = await createLiveWidget(page);
  const previous = await page.locator(frameSelector).boundingBox();
  if (!previous) throw new Error("Missing live frame");
  const frame = page.frameLocator(frameSelector);
  await expect(frame.getByRole("heading", { name: "AI lesson" })).toBeVisible();
  const pending = delayedReply(page, revisedSource);
  await pending.register;
  try {
    // Revision can be opened from the running frame while the pen is active.
    await page.getByTestId("board-stage").focus();
    await page.keyboard.press("p");
    await beginRevision(page, "Добавь подписи", true);
    const route = await pending.request;
    expect(route.request().postDataJSON()).toEqual({
      provider: "ollama",
      format: "html",
      prompt: "Добавь подписи",
      image: null,
      cloudConsent: false,
      contextSource: source,
    });
    await expect(
      frame.getByRole("heading", { name: "AI lesson" }),
    ).toBeVisible();
    await page.keyboard.press("l");
    await expect(page.getByTestId("board-stage")).toHaveAttribute(
      "data-drawing-mode",
      "drawing.line",
    );
    await page.keyboard.press("p");
    await expect(page.getByTestId("board-stage")).toHaveAttribute(
      "data-drawing-mode",
      "drawing.pen",
    );
    await page.mouse.move(bounds.x + 560, bounds.y + 420);
    await page.mouse.down();
    await page.mouse.move(bounds.x + 630, bounds.y + 465, { steps: 8 });
    await page.mouse.up();
    await expect(page.getByTestId("object-count")).toHaveText("2 объекта");
  } finally {
    pending.release();
  }
  await expect(page.getByText("AI-виджет обновлён и запущен.")).toBeVisible();
  await expect(
    frame.getByRole("heading", { name: "Revised lesson" }),
  ).toBeVisible();
  await expect(page.getByTestId("object-count")).toHaveText("2 объекта");
  const after = await page.locator(frameSelector).boundingBox();
  expect(after).toEqual(previous);
  await page.getByTestId("board-stage").focus();
  await page.keyboard.press("Control+z");
  await expect(page.locator(frameSelector)).toHaveCount(0);
  await expect(page.getByTestId("object-count")).toHaveText("2 объекта");
  await page.keyboard.press("v");
  await page.mouse.click(bounds.x + 280, bounds.y + 220);
  await page.getByRole("button", { name: "Запустить HTML" }).click();
  await expect(frame.getByRole("heading", { name: "AI lesson" })).toBeVisible();
});

test("cancelled revision keeps the existing source and runtime", async ({
  page,
}) => {
  await setup(page);
  await createLiveWidget(page);
  const frame = page.frameLocator(frameSelector);
  const pending = delayedReply(page, revisedSource);
  await pending.register;
  await beginRevision(page, "Измени оформление", true);
  await pending.request;
  await page.getByRole("button", { name: "Отменить доработку" }).click();
  pending.release();
  await pending.end;
  await expect(frame.getByRole("heading", { name: "AI lesson" })).toBeVisible();
  await expect(page.getByTestId("object-count")).toHaveText("1 объекта");
  await expect(page.locator(frameSelector)).toHaveCount(1);
});

test("a late revision cannot resurrect a deleted widget", async ({ page }) => {
  await setup(page);
  const bounds = await createLiveWidget(page);
  const pending = delayedReply(page, revisedSource);
  await pending.register;
  try {
    await beginRevision(page, "Замени подписи", true);
    await pending.request;
    await page.getByRole("button", { name: "Выйти из виджета" }).click();
    await page.getByTestId("board-stage").focus();
    await page.keyboard.press("v");
    await page.mouse.click(bounds.x + 280, bounds.y + 220);
    await page.keyboard.press("Delete");
    await expect(page.getByTestId("object-count")).toHaveText("0 объекта");
  } finally {
    pending.release();
  }
  await expect(
    page.getByText(
      "Виджет удалён, защищён или его код изменён. Результат не применён.",
    ),
  ).toBeVisible();
  await expect(page.getByTestId("object-count")).toHaveText("0 объекта");
  await expect(page.locator(frameSelector)).toHaveCount(0);
});

test("revision of an inactive SVG keeps its format and requires cloud consent for source code", async ({
  page,
}) => {
  await setup(page);
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text x="0" y="20">Original SVG</text></svg>';
  const updated = svg.replace("Original SVG", "Revised SVG");
  const bounds = await createLiveWidget(page, svg);
  await page.getByRole("button", { name: "Выйти из виджета" }).click();
  await page.getByTestId("board-stage").focus();
  await page.keyboard.press("v");
  await page.mouse.click(bounds.x + 280, bounds.y + 220);
  await page
    .getByRole("button", { name: "Доработать ИИ", exact: true })
    .click();
  await expect(
    page.getByRole("combobox", { name: "Формат", exact: true }),
  ).toHaveValue("svg");
  await page
    .getByRole("combobox", { name: "Модель", exact: true })
    .selectOption("yandex");
  await page.getByLabel("Запрос для ИИ").fill("Измени подпись");
  const submit = page.getByRole("button", { name: "Доработать на доске" });
  await expect(submit).toBeDisabled();
  await page
    .getByLabel("Разрешаю отправить запрос, текущий код виджета")
    .check();
  await expect(submit).toBeEnabled();
  await page.route("**/api/solo/widget-ai/generate", async (route) => {
    expect(route.request().postDataJSON()).toMatchObject({
      provider: "yandex",
      format: "svg",
      contextSource: svg,
      cloudConsent: true,
    });
    await route.fulfill({ json: { source: updated } });
  });
  await submit.click();
  await expect(
    page.getByText("AI-виджет обновлён. Выберите рамку для запуска."),
  ).toBeVisible();
  await expect(page.getByTestId("object-count")).toHaveText("1 объекта");
  await expect(page.locator(frameSelector)).toHaveCount(0);
  await page.getByRole("button", { name: "Запустить HTML" }).click();
  await expect(
    page.frameLocator(frameSelector).getByText("Revised SVG"),
  ).toBeVisible();
});

test("moving the target while revision is pending preserves its updated position", async ({
  page,
}) => {
  await setup(page);
  const bounds = await createLiveWidget(page);
  const original = await page.locator(frameSelector).boundingBox();
  if (!original) throw new Error("Missing frame");
  const pending = delayedReply(page, revisedSource);
  await pending.register;
  try {
    await beginRevision(page, "Уточни формулу", true);
    await pending.request;
    await page.getByRole("button", { name: "Выйти из виджета" }).click();
    await page.getByTestId("board-stage").focus();
    await page.keyboard.press("v");
    const x = bounds.x + 280;
    const y = bounds.y + 220;
    await page.mouse.click(x, y);
    await expect(
      page.getByRole("button", { name: "Редактировать HTML" }),
    ).toBeDisabled();
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 95, y + 45, { steps: 10 });
    await page.mouse.up();
  } finally {
    pending.release();
  }
  await expect(page.getByText("AI-виджет обновлён и запущен.")).toBeVisible();
  await expect(
    page
      .frameLocator(frameSelector)
      .getByRole("heading", { name: "Revised lesson" }),
  ).toBeVisible();
  const after = await page.locator(frameSelector).boundingBox();
  if (!after) throw new Error("Missing updated frame");
  expect(after.x - original.x).toBeCloseTo(95, 0);
  expect(after.y - original.y).toBeCloseTo(45, 0);
  expect(after.width).toBeCloseTo(original.width, 0);
  expect(after.height).toBeCloseTo(original.height, 0);
  await expect(page.getByTestId("object-count")).toHaveText("1 объекта");
});

test("failed and unchanged revisions leave the current runtime and Undo history intact", async ({
  page,
}) => {
  await setup(page);
  await createLiveWidget(page);
  const frame = page.frameLocator(frameSelector);
  let attempts = 0;
  await page.route("**/api/solo/widget-ai/generate", (route) => {
    attempts++;
    return attempts === 1
      ? route.fulfill({ status: 502, json: { error: "Модель недоступна." } })
      : route.fulfill({ json: { source } });
  });
  await beginRevision(page, "Уточни объяснение", true);
  await expect(page.getByText("Модель недоступна.")).toBeVisible();
  await expect(frame.getByRole("heading", { name: "AI lesson" })).toBeVisible();
  await beginRevision(page, "Доработай ещё раз", true);
  await expect(
    page.getByText("Модель вернула исходный код без изменений."),
  ).toBeVisible();
  await expect(frame.getByRole("heading", { name: "AI lesson" })).toBeVisible();
  await expect(page.getByTestId("object-count")).toHaveText("1 объекта");
  await page.getByTestId("board-stage").focus();
  await page.keyboard.press("Control+z");
  await expect(page.getByTestId("object-count")).toHaveText("0 объекта");
  await expect(page.locator(frameSelector)).toHaveCount(0);
});
