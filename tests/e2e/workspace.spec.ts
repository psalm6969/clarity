import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
const data = {
  summary:
    "Команда покажет новую витрину в пятницу. В фокусе — каталог и корзина. Условия доставки обсудят позже.",
  tasks: [
    {
      title: "Обновить фотографии товаров",
      assignee: "Илья",
      deadline: "до среды",
    },
    {
      title: "Проверить корзину на телефоне",
      assignee: "Марина",
      deadline: null,
    },
    {
      title: "Уточнить условия доставки у партнёров",
      assignee: null,
      deadline: null,
    },
  ],
};
const endpoint = "**/api/analyze";
async function shot(page: Page, name: string) {
  if (!process.env.CLARITY_SHOTS) return;
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(850);
  await page.screenshot({
    path: process.env.CLARITY_SHOTS + "/" + name + ".png",
    fullPage: true,
    style: "nextjs-portal {display:none}",
  });
}
async function open(page: Page) {
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Анализировать" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Как это работает?" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.locator("h1").click();
  await page.mouse.move(0, 0);
}
test("local validation, keyboard and limits", async ({ page }) => {
  let calls = 0;
  await page.route(endpoint, (route) => {
    calls++;
    return route.fulfill({ json: data });
  });
  await open(page);
  const field = page.getByRole("textbox");
  await page.getByRole("button", { name: "Анализировать" }).click();
  await expect(field).toBeFocused();
  await expect(field).toHaveCSS("outline-style", "none");
  await expect(page.locator(".source .panehead")).toHaveCSS(
    "border-bottom-color",
    "rgb(214, 195, 255)",
  );
  await shot(page, "validation");
  await expect(page.locator("form").getByRole("alert")).toBeVisible();
  await field.fill("   ");
  await field.press("Control+Enter");
  await expect(page.locator("form").getByRole("alert")).toBeVisible();
  await field.fill("а".repeat(20001));
  await field.press("Control+Enter");
  await expect(page.locator("form").getByRole("alert")).toContainText("20 000");
  expect(calls).toBe(0);
  await field.fill("а".repeat(20000));
  await field.press("Control+Enter");
  await expect(page.getByText(data.summary)).toBeVisible();
  expect(calls).toBe(1);
  await page.getByText("Очистить").click();
  await expect(field).toHaveValue("");
  await expect(page.getByText(data.summary)).toHaveCount(0);
});
for (const width of [1440, 768, 390, 320]) {
  test("workspace " + width, async ({ page, context }) => {
    await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
    if (width === 320) await page.emulateMedia({ reducedMotion: "reduce" });
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const calls: unknown[] = [];
    let release!: () => void;
    const waiting = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(endpoint, async (route) => {
      const req = route.request();
      calls.push([req.method(), req.postDataJSON()]);
      await waiting;
      await route.fulfill({ json: data });
    });
    await open(page);
    const source = page.locator(".pane.source");
    const protocol = page.locator(".pane.result");
    await expect(protocol.getByText("Здесь появятся итоги")).toBeVisible();
    await expect(page.locator(".mesh-gradient[aria-hidden=true]")).toHaveCount(
      2,
    );
    const geometry = await page.locator(".pane").evaluateAll((panes) =>
      panes.map((pane) => ({
        box: pane.getBoundingClientRect().toJSON(),
        radius: getComputedStyle(pane).borderRadius,
        background: getComputedStyle(pane).backgroundColor,
      })),
    );
    expect(geometry.map((pane) => pane.radius)).toEqual(["20px", "20px"]);
    expect(geometry[0].background).toBe("rgb(36, 37, 44)");
    expect(geometry[1].background).toBe("rgb(249, 249, 251)");
    expect(geometry[0].box.x).toBe(width <= 760 ? 12 : 14);
    if (width <= 760) {
      expect(geometry[1].box.y - geometry[0].box.bottom).toBeCloseTo(10, 0);
    } else {
      expect(geometry[1].box.x - geometry[0].box.right).toBeCloseTo(10, 0);
    }
    await expect(source).toBeVisible();
    await shot(page, "idle-" + width);
    await page.getByRole("button", { name: "Загрузить пример" }).click();
    const field = page.getByRole("textbox");
    const transcript = await field.inputValue();
    expect(transcript).toContain("Анна");
    await page.getByRole("button", { name: "Анализировать" }).click();
    await expect(
      page.getByRole("button", { name: "Анализируем…" }),
    ).toBeDisabled();
    await expect(field).not.toBeEditable();
    if (width === 320) await field.press("Control+Enter");
    await expect(page.getByText("Анализируем встречу…")).toBeVisible();
    if (width === 1440) await shot(page, "loading");
    release();
    await expect(page.getByText(data.summary)).toBeVisible();
    await expect(page.getByRole("listitem")).toHaveCount(3);
    await expect(field).toHaveValue(transcript);
    expect(calls).toEqual([["POST", { transcript }]]);
    await page.mouse.move(0, 0);
    await shot(page, "success-" + width);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    if (width === 1440) {
      for (const [label, content] of [
        ["резюме", data.summary],
        ["задачи", "Ответственный: Марина"],
        ["всё", "Задачи"],
      ]) {
        await page.getByRole("button", { name: "Копировать " + label }).click();
        await expect
          .poll(() => page.evaluate(() => navigator.clipboard.readText()))
          .toContain(content);
      }
      const download = page.waitForEvent("download");
      await page.getByRole("button", { name: "Скачать протокол" }).click();
      const file = await download;
      expect(file.suggestedFilename()).toBe("clarity.md");
      expect(await readFile(await file.path(), "utf8")).toContain("## Задачи");
    }
    await field.fill("Новый текст");
    await expect(page.getByRole("region")).toHaveCount(0);
  });
}
test("WAF rejection, retry without losing input, no tasks", async ({
  page,
}) => {
  let calls = 0;
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.route(endpoint, (route) =>
    ++calls === 1
      ? route.fulfill({ status: 429, body: "blocked" })
      : route.fulfill({
          json: { summary: "Обсудили итоги квартала.", tasks: [] },
        }),
  );
  await open(page);
  const field = page.getByRole("textbox");
  const transcript = "  Сегодня обсуждаем итоги квартала. План выполнен.  ";
  await field.fill(transcript);
  await field.press("Control+Enter");
  await expect(page.locator("form").getByRole("alert")).toContainText(
    "Слишком много запросов",
  );
  await expect(field).toHaveValue(transcript);
  await shot(page, "error");
  await page.getByText("Повторить").click();
  await expect(
    page.getByText("На встрече не обсуждались задачи"),
  ).toBeVisible();
  await expect(field).toHaveValue(transcript);
  await shot(page, "empty-tasks");
  expect(calls).toBe(2);
});
test("paste and recover from invalid response", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.route(endpoint, (route) =>
    route.fulfill({ json: { summary: "<script>", tasks: [{}] } }),
  );
  await open(page);
  await page.evaluate(() => navigator.clipboard.writeText("Тест встречи"));
  await page.getByRole("button", { name: "Вставить", exact: true }).click();
  await expect(page.getByRole("textbox")).toHaveValue("Тест встречи");
  await page.getByRole("button", { name: "Анализировать" }).click();
  await expect(page.locator("form").getByRole("alert")).toContainText(
    "Не удалось",
  );
  await expect(page.getByRole("textbox")).toHaveValue("Тест встречи");
});
