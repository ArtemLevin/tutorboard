import { expect, test } from "@playwright/test";

test("TB90 mockup scene order, template cancellation, review and mobile focus", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1240, height: 820 });
  const errors: string[] = [],
    network: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (/^https?:/.test(r.url())) network.push(r.url());
  });
  await page.goto(
    new URL("../../docs/plans/assets/TB90_UX_PROTOTYPE.html", import.meta.url)
      .href,
  );
  const next = page.getByRole("button", { name: "Следующая сцена" }),
    prev = page.getByRole("button", { name: "Предыдущая сцена" });
  await expect(prev).toBeDisabled();
  await next.click();
  await expect(page.locator("#heading")).toHaveText("Разбор");
  await page.getByRole("button", { name: "Порядок сцен" }).click();
  await page.getByRole("button", { name: "Разбор выше" }).click();
  await expect(page.locator("#scene-order li").first()).toContainText("Разбор");
  await page.getByRole("button", { name: "Готово" }).click();
  await expect(prev).toBeDisabled();
  await expect(page.locator("#heading")).toHaveText("Разбор");
  const tpl = page.getByRole("button", { name: "Шаблон: числовая прямая" });
  await tpl.click();
  await page.keyboard.press("Escape");
  await expect(page.locator("#templates .template")).toHaveCount(0);
  await expect(tpl).toBeFocused();
  for (let i = 0; i < 2; i++) {
    await tpl.click();
    await page.getByRole("button", { name: "Вставить", exact: true }).click();
  }
  await expect(page.locator("#templates .template")).toHaveCount(2);
  await next.click();
  await expect(page.locator("#templates .template")).toHaveCount(0);
  await prev.click();
  await expect(page.locator("#templates .template")).toHaveCount(2);
  await page
    .getByRole("button", { name: "Отменить последнее добавление" })
    .click();
  await expect(page.locator("#templates .template")).toHaveCount(1);
  const review = page.getByRole("button", { name: "Проверить решение" });
  await review.click();
  await page.getByLabel("Провайдер").selectOption({ label: "Облачная модель" });
  await expect(page.locator("#cloud")).toBeVisible();
  await page.getByRole("button", { name: "Получить пример ответа" }).click();
  await page.getByRole("button", { name: "Отклонить" }).click();
  await expect(page.locator("#comments .review")).toHaveCount(0);
  await review.click();
  await page.getByRole("button", { name: "Получить пример ответа" }).click();
  await page.getByRole("button", { name: "Вставить комментарий" }).click();
  await expect(page.locator("#comments .review")).toHaveCount(1);
  await testInfo.attach("desktop", {
    body: await page.screenshot(),
    contentType: "image/png",
  });
  await page.setViewportSize({ width: 390, height: 760 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(390);
  await testInfo.attach("mobile", {
    body: await page.screenshot({ fullPage: true }),
    contentType: "image/png",
  });
  await next.click();
  await expect(review).toBeDisabled();
  expect(errors).toEqual([]);
  expect(network).toEqual([]);
});
