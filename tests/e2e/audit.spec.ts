import { test, expect } from "@playwright/test";

const endpoint = "**/api/analyze";
const marker = "PRIVATE_TRANSCRIPT_TEST_ONLY";

test("FE-01 native submission without JavaScript cannot transmit the transcript", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto(baseURL!);
    const form = page.locator("form");
    const field = page.getByRole("textbox");
    await field.fill(marker);
    await expect(
      page.getByRole("button", { name: "Анализировать" }),
    ).toBeDisabled();
    expect(await form.getAttribute("method")).toBe("post");
    expect(await field.getAttribute("name")).toBeNull();
    const request = page.waitForRequest(
      (r) => r.isNavigationRequest() && r.method() === "POST",
    );
    await page.route(baseURL! + "/", (route) =>
      route.fulfill({ body: "test" }),
    );
    // Even an explicitly forced native submission has no successful transcript field.
    await form.evaluate((element: HTMLFormElement) => element.submit());
    const sent = await request;
    expect(sent.url()).not.toContain(marker);
    expect(sent.postData() ?? "").not.toContain(marker);
  } finally {
    await context.close();
  }
});

test("FE-02 privacy precedes the analysis button on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  const privacy = page.locator("#privacy");
  const submit = page.getByRole("button", { name: "Анализировать" });
  await expect(submit).toBeEnabled();
  await expect(privacy).toContainText(
    "Не отправляйте конфиденциальные данные без разрешения",
  );
  await submit.scrollIntoViewIfNeeded();
  await expect(privacy).toBeInViewport();
  expect(
    (await privacy.boundingBox())!.y + (await privacy.boundingBox())!.height,
  ).toBeLessThan((await submit.boundingBox())!.y);
});

test("FE-04 pending clipboard read cannot restore cleared text", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        readText: () =>
          new Promise<string>((resolve) => {
            Object.defineProperty(window, "finishPaste", {
              configurable: true,
              value: resolve,
            });
          }),
      },
    });
  });
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Анализировать" }),
  ).toBeEnabled();
  const field = page.getByRole("textbox");
  await page.getByRole("button", { name: "Вставить" }).click();
  await expect
    .poll(() => page.evaluate(() => Reflect.has(window, "finishPaste")))
    .toBe(true);
  await field.fill("NEW");
  await page.getByRole("button", { name: "Очистить" }).click();
  await page.evaluate(async () => {
    Reflect.get(window, "finishPaste")("OLD");
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  await expect(field).toHaveValue("");
});

test("FE-03/06/09 compatible analysis, long safe result and clipboard refusal", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    Object.defineProperty(AbortSignal, "timeout", {
      configurable: true,
      value: undefined,
    });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: () => Promise.reject(new Error("Permission denied")),
      },
    });
  });
  const dangerous = "<img src=x onerror=alert(1)>";
  const tasks = Array.from({ length: 300 }, (_, i) => ({
    title: "Задача " + i + " " + dangerous,
    assignee: "А".repeat(300),
    deadline: "П".repeat(300),
  }));
  let dialogs = 0;
  page.on("dialog", async (dialog) => {
    dialogs++;
    await dialog.dismiss();
  });
  await page.route(endpoint, (route) =>
    route.fulfill({
      json: { summary: dangerous + " " + "а".repeat(8000), tasks },
    }),
  );
  await page.goto("/");
  const field = page.getByRole("textbox");
  const submit = page.getByRole("button", { name: "Анализировать" });
  await expect(submit).toBeEnabled();
  await field.fill("  " + "а".repeat(20000) + "  ");
  await submit.click();
  await expect(page.getByRole("listitem")).toHaveCount(300);
  const result = page.getByRole("region", { name: "Результат анализа" });
  await expect(result.getByRole("listitem").first()).toContainText(dangerous);
  await expect(result.locator("img, script")).toHaveCount(0);
  expect(dialogs).toBe(0);
  const all = result.getByRole("button", { name: "Копировать всё" });
  const markdown = result.getByRole("button", { name: "Скачать протокол" });
  expect((await all.boundingBox())!.y).toBeLessThan(
    (await result.getByRole("heading", { name: "Резюме" }).boundingBox())!.y,
  );
  await all.scrollIntoViewIfNeeded();
  await expect(markdown).toBeInViewport();
  await all.click();
  await expect(
    result.getByText("Выделите и скопируйте текст вручную"),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await expect(field).toBeEditable();
  await expect(field).toHaveValue("  " + "а".repeat(20000) + "  ");
});
