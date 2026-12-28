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
    const data = await status.json();
    return {
      status: status.status,
      providerIds: data.providers.map(
        (provider: { id: string }) => provider.id,
      ),
      hasToken: typeof data.token === "string",
    };
  });
  expect(response).toEqual({
    status: 200,
    providerIds: ["ollama", "yandex"],
    hasToken: true,
  });
});
