import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

const record = Boolean(process.env.CLARITY_MOTION);
test.use({
  viewport: { width: 1440, height: 900 },
  video: record ? { mode: "on", size: { width: 1440, height: 900 } } : "off",
});

test("polished controls and truthful result cards", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.route("**/api/analyze", async (route) => {
    if (record) await new Promise((resolve) => setTimeout(resolve, 900));
    await route.fulfill({
      json: {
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
      },
    });
  });
  const pause = async (ms = 600) => {
    if (record) await page.waitForTimeout(ms);
  };
  await page.goto("/");
  const help = page.getByRole("button", { name: "Как это работает?" });
  await help.hover();
  await pause();
  await help.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await pause();
  await page.keyboard.press("Escape");
  const example = page.getByRole("button", { name: "Загрузить пример" });
  await example.hover();
  await expect(example.locator(".letter-track").first()).not.toHaveCSS(
    "transform",
    "none",
  );
  expect(await example.locator(".letter-window").count()).toBe(
    Array.from("Загрузить пример").length,
  );
  await pause(800);
  await example.click();
  const analyze = page.getByRole("button", { name: "Анализировать" });
  await expect(analyze).toBeEnabled();
  await analyze.hover();
  await pause();
  const bounds = (await analyze.boundingBox())!;
  await page.mouse.move(
    bounds.x + bounds.width / 2,
    bounds.y + bounds.height / 2,
  );
  await page.mouse.down();
  await pause(300);
  await page.mouse.up();
  const result = page.getByRole("region", { name: "Результат анализа" });
  await expect(result.locator(".summary-card")).toBeVisible();
  await expect(result.locator(".task-card")).toHaveCount(3);
  await expect(
    result.locator(".task-card").nth(0).locator(".task-badge"),
  ).toHaveCount(2);
  await expect(
    result.locator(".task-card").nth(1).locator(".task-badge"),
  ).toHaveCount(1);
  await expect(
    result.locator(".task-card").nth(2).locator(".task-badge"),
  ).toHaveCount(0);
  await pause(700);
  const summaryCopy = result.getByRole("button", { name: "Копировать резюме" });
  await summaryCopy.hover();
  await expect(
    result.getByText("Копировать резюме", { exact: true }),
  ).toBeVisible();
  await expect(summaryCopy).not.toHaveAttribute("title", /.+/);
  await pause();
  await summaryCopy.click();
  await expect(summaryCopy).toHaveAttribute("data-copied", "true");
  await expect(result.getByText("Скопировано", { exact: true })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain("Команда покажет");
  await pause(1000);
  const copyAll = result.getByRole("button", { name: "Копировать всё" });
  await copyAll.click();
  await expect(copyAll).toHaveAttribute("data-copied", "true");
  await pause(850);
  const download = page.waitForEvent("download");
  await result.getByRole("button", { name: "Скачать протокол" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("clarity.md");
  expect(await readFile(await file.path(), "utf8")).toContain("## Задачи");
  await pause(1100);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(result.locator(".task-card").first()).toHaveCSS(
    "animation-name",
    "none",
  );
});
