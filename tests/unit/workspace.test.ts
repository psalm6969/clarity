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

it("FE-07 accepts trimmed text and exact byte limit, rejects one extra byte", () => {
  expect(validate("  " + "а".repeat(20000) + "\n")).toBe("");
  expect(validate(" " + "a".repeat(20001))).toContain("20 000");
  const base = "\u0000".repeat(17000) + "a";
  const rawBytes = new Blob([JSON.stringify({ transcript: base })]).size;
  const exact = base + " ".repeat(102400 - rawBytes);
  expect(new Blob([JSON.stringify({ transcript: exact })]).size).toBe(102400);
  expect(validate(exact)).toBe("");
  expect(validate(exact + " ")).toContain("Слишком большой запрос");
});

it("FE-05 normalizes multiline task fields and escapes Markdown structure", () => {
  const result = formatResult(
    {
      summary: "# heading\n\n- item",
      tasks: [
        {
          title: "one\n- two",
          assignee: "Ann\r\nBob",
          deadline: "Fri\n# next",
        },
      ],
    },
    true,
  );
  expect(result.list).toBe(
    "- one \\- two · Ответственный: Ann Bob · Срок: Fri \\# next",
  );
  expect(result.all).toContain("\\# heading\n\n\\- item");
  expect(result.list.split("\n")).toHaveLength(1);
});

it("FE-03 works without AbortSignal.timeout and handles controller setup failure", async () => {
  const original = Object.getOwnPropertyDescriptor(AbortSignal, "timeout")!;
  Object.defineProperty(AbortSignal, "timeout", {
    configurable: true,
    value: undefined,
  });
  try {
    vi.stubGlobal("fetch", async () =>
      Response.json({ summary: "Итог", tasks: [] }),
    );
    expect((await analyze(input)).phase).toBe("success");
    vi.stubGlobal(
      "AbortController",
      class {
        constructor() {
          throw new Error("unsupported");
        }
      },
    );
    expect((await analyze(input)).phase).toBe("error");
  } finally {
    Object.defineProperty(AbortSignal, "timeout", original);
  }
});

it.each(["fetch", "body"])(
  "FE-08 classifies timeout during %s",
  async (stage) => {
    vi.useFakeTimers();
    try {
      vi.stubGlobal("fetch", async (_url: string, options: RequestInit) => {
        const abort = new Promise<never>((_, reject) => {
          options.signal!.addEventListener(
            "abort",
            () => reject(new DOMException("Aborted", "AbortError")),
            { once: true },
          );
        });
        return stage === "fetch" ? abort : { status: 200, json: () => abort };
      });
      const pending = analyze(input);
      await vi.advanceTimersByTimeAsync(125000);
      expect(await pending).toEqual({
        phase: "error",
        message: "Анализ занял слишком много времени. Попробуйте ещё раз.",
      });
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  },
);
