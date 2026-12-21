import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("workspace sends the transcript through the real API to mocked Cloud.ru", async ({ page, request }) => {
  const invalid = await request.post("/api/analyze", { data: { transcript: " " } });
  expect(invalid.status()).toBe(400);

  await page.goto("/");
  const transcript = "  Анна подготовит отчёт к пятнице.  ";
  const field = page.getByRole("textbox");
  await field.fill(transcript);
  const pending = page.waitForResponse(response =>
    response.url().endsWith("/api/analyze") && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Анализировать" }).click();
  const response = await pending;
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toBe("no-store");
  expect(response.request().postDataJSON()).toEqual({ transcript });
  const result = page.getByRole("region", { name: "Результат анализа" });
  await expect(result.getByText("Анна подготовит отчёт к пятнице.", { exact: true })).toBeVisible();
  await expect(result.getByRole("listitem")).toContainText("Подготовить отчёт");
  await expect(field).toHaveValue(transcript);

  const pendingDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Скачать протокол" }).click();
  const download = await pendingDownload;
  expect(await readFile(await download.path(), "utf8")).toContain("Подготовить отчёт");
  await page.getByRole("button", { name: "Очистить" }).click();
  await expect(field).toHaveValue("");
  await expect(page.getByText("Здесь появятся итоги")).toBeVisible();
});
