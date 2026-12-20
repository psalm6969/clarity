import { it, expect, vi, afterEach } from "vitest";
import {
  analyze,
  formatResult,
  valid,
  validate,
} from "../../src/components/workspace/analysis";
const input = { transcript: "Текст" };
const task = { title: "Сверить план", assignee: null, deadline: null };
afterEach(() => {
  vi.unstubAllGlobals();
});
it("rejects blank and oversized input", () => {
  for (const s of ["", " \t\n", "б".repeat(20001), "\u0000".repeat(20000)])
    expect(validate(s)).toBeTruthy();
  expect(validate("б".repeat(20000))).toBe("");
});
it("validates response structure and nullable attributes", () => {
  for (const tasks of [[], [task]])
    expect(valid({ summary: "Итог", tasks })).toBe(true);
  for (const value of [
    null,
    {},
    true,
    { summary: " ", tasks: [] },
    { summary: "Итог", tasks: [null] },
    { summary: "Итог", tasks: [{ title: "Дело" }] },
    { summary: "Итог", tasks: [{ ...task, deadline: 3 }] },
  ])
    expect(valid(value)).toBe(false);
});
it.each([400, 413, 429, 502, 503, 504])(
  "handles %i without leaking response",
  async (status) => {
    vi.stubGlobal("fetch", async () => new Response("secret", { status }));
    const result = await analyze(input);
    expect(result.phase).toBe("error");
    expect(JSON.stringify(result)).not.toContain("secret");
  },
);
it("handles malformed JSON and connection errors", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(new Response("{"))
      .mockRejectedValueOnce(new Error()),
  );
  for (let i = 0; i < 2; i++)
    expect((await analyze(input)).phase).toBe("error");
});
it("exports markdown without invented attributes", () => {
  const data = { summary: "<test>", tasks: [task] };
  const md = formatResult(data, true).all;
  expect(md).toContain("## Задачи\n\n- Сверить план");
  expect(md).not.toMatch(/<test>|null|Срок|Ответственный/);
});
