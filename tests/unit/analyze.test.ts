import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { POST, maxDuration } from "@/app/api/analyze/route";

const model = "deepseek-ai/DeepSeek-V4.1-Flash-1214";
const fakeKey = "test-only-credential";
const transcript = "Синтетический текст";
const task = { title: "Проверить", assignee: null, deadline: null };
const valid = { summary: "Итоги", tasks: [task] };
const network = vi.fn<typeof fetch>();

function request(body: BodyInit = JSON.stringify({ transcript }), headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/analyze", {
    method: "POST", headers: { "content-type": "application/json", ...headers },
    body, duplex: "half",
  } as RequestInit);
}

function provider(content: unknown, finish = "stop") {
  network.mockResolvedValueOnce(Response.json({
    choices: [{ finish_reason: finish, message: { content } }],
  }));
}

beforeEach(() => {
  vi.stubEnv("CLOUD_RU_API_KEY", fakeKey);
  vi.stubEnv("CLOUD_RU_MODEL", model);
  vi.stubGlobal("fetch", network);
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  network.mockReset();
});

test.each(["", " ", "{", "null", "[]", "{}", ...[" \n ", 12, false, null, [], {}]
  .map(transcript => JSON.stringify({ transcript })),
  ...["model", "url", "prompt", "max_tokens"].map(key => JSON.stringify({ transcript, [key]: "x" })),
])("invalid input %#", async body => {
  expect((await POST(request(body))).status).toBe(400);
  expect(network).not.toHaveBeenCalled();
});

test("requires UTF-8 JSON and enforces declared and streamed byte limits", async () => {
  expect((await POST(request("{}", { "content-type": "text/plain" }))).status).toBe(400);
  expect((await POST(request(new Uint8Array([255])))).status).toBe(400);
  expect((await POST(request("{}", { "content-length": "102401" }))).status).toBe(413);
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(102400));
      controller.enqueue(new Uint8Array(1));
      controller.close();
    },
  });
  expect((await POST(request(stream, { "content-length": "1" }))).status).toBe(413);
  expect(network).not.toHaveBeenCalled();
});

test("20,000 trimmed characters and 100 KiB inclusive", async () => {
  const text = "я".repeat(20_000);
  const body = JSON.stringify({ transcript: " " + text + " " });
  expect((await POST(request(JSON.stringify({ transcript: text + "!" })))).status).toBe(413);
  provider(JSON.stringify(valid));
  const res = await POST(request(body + " ".repeat(102400 - Buffer.byteLength(body))));
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual(valid);
  expect(res.headers.get("cache-control")).toBe("no-store");
  expect(maxDuration).toBe(120);
  expect(network).toHaveBeenCalledTimes(1);
  const [url, init] = network.mock.calls[0];
  expect(String(url)).toBe("https://foundation-models.api.cloud.ru/v1/chat/completions");
  expect(init?.redirect).toBe("error");
  expect(JSON.parse(String(init?.body))).toMatchObject({
    model, max_tokens: 2500, temperature: 0.2, stream: false, n: 1,
    response_format: { type: "json_schema", json_schema: { strict: true } },
    messages: [{ role: "system" }, { role: "user", content: text }],
  });
});

test("no action items", async () => {
  const result = { summary: "Итоги", tasks: [] };
  provider(JSON.stringify(result));
  expect(await (await POST(request())).json()).toEqual(result);
});

test.each([null, "", "bad json", "{}", ...[
  { summary: " ", tasks: [] }, { ...valid, other: true }, { summary: "Ок" },
  ...[{ title: "Задача" }, { ...task, title: "" }, { ...task, deadline: " " },
    { ...task, assignee: 3 }, { ...task, deadline: "null" }, { ...task, assignee: "Не указан" },
    { ...task, extra: true }].map(t => ({ summary: "Итоги", tasks: [t] })),
].map(item => JSON.stringify(item))])("rejects model output %#", async content => {
  provider(content);
  expect((await POST(request())).status).toBe(502);
  expect(network).toHaveBeenCalledTimes(1);
});

test("truncated response", async () => {
  provider(JSON.stringify(valid), "length");
  expect((await POST(request())).status).toBe(502);
});

test.each([[400,502], [401,503], [402,503], [403,503], [408,504], [429,429],
  [500,502], [503,503], [504,504]])("maps %i without retries or sensitive diagnostics", async (status, mapped) => {
  network.mockResolvedValueOnce(Response.json({ error: { message: fakeKey + transcript } }, { status }));
  const res = await POST(request());
  expect(res.status).toBe(mapped);
  expect(network).toHaveBeenCalledTimes(1);
  const output = await res.text() + JSON.stringify(vi.mocked(console.warn).mock.calls);
  expect(output).not.toContain(fakeKey);
  expect(output).not.toContain(transcript);
  expect(console.warn).toHaveBeenCalledWith({ code: mapped, requestId: expect.any(String) });
});

test("connection failure", async () => {
  network.mockRejectedValueOnce(new TypeError("offline"));
  expect((await POST(request())).status).toBe(503);
  expect(network).toHaveBeenCalledTimes(1);
});

test("missing key or unexpected model never sends data", async () => {
  vi.stubEnv("CLOUD_RU_MODEL", "unknown");
  expect((await POST(request())).status).toBe(503);
  vi.stubEnv("CLOUD_RU_MODEL", model);
  vi.stubEnv("CLOUD_RU_API_KEY", "");
  expect((await POST(request())).status).toBe(503);
  expect(network).not.toHaveBeenCalled();
});

test("90-second deadline interrupts a slow provider", async () => {
  const timer = new AbortController();
  const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(timer.signal);
  network.mockImplementationOnce(async (_, init) => {
    timer.abort();
    init?.signal?.throwIfAborted();
    return Response.json({});
  });
  expect((await POST(request())).status).toBe(504);
  expect(timeout).toHaveBeenCalledWith(90_000);
  expect(network).toHaveBeenCalledTimes(1);
});


test.each([
  { summary: "The team decided to release on Friday.", tasks: [] },
  { summary: "Команда обсудила релиз.", tasks: [{ ...task, title: "Update the document" }] },
  { summary: "Команда: the team decided to release the new product on Friday", tasks: [] },
  { summary: "12345 🚀", tasks: [] },
  { summary: "Согласовали релиз.", tasks: [{ ...task, title: "API" }] },
])("rejects non-Russian prose %#", async result => {
  provider(JSON.stringify(result));
  expect((await POST(request())).status).toBe(502);
  expect(network).toHaveBeenCalledTimes(1);
});

test("preserves foreign names, technical terms and original deadline", async () => {
  const result = {
    summary: "Команда обсудила OpenAI SDK и CI/CD.",
    tasks: [{ title: "Проверить API gateway и GitHub Actions", assignee: "Jane Smith", deadline: "by Friday" }],
  };
  provider(JSON.stringify(result));
  const response = await POST(request());
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual(result);
});

test("limits use UTF-16 units after trim, matching the frontend", async () => {
  const exactly = "😀".repeat(10_000);
  provider(JSON.stringify(valid));
  expect((await POST(request(JSON.stringify({ transcript: " " + exactly + " " })))).status).toBe(200);
  expect((await POST(request(JSON.stringify({ transcript: exactly + "😀" })))).status).toBe(413);
  expect(network).toHaveBeenCalledTimes(1);
});

test("escaped characters count toward the actual UTF-8 JSON byte limit", async () => {
  const transcript = "\u0001".repeat(18_000);
  expect((await POST(request(JSON.stringify({ transcript })))).status).toBe(413);
  expect(network).not.toHaveBeenCalled();
});


test.each([
  "Да. The Team Decided To Release On Friday.",
  "Да. THE TEAM DECIDED TO RELEASE ON FRIDAY.",
  "Команда. The Team Decided To Release On Friday.",
  "Итоги: Alice will prepare the report.",
  "Итоги. We have agreed to the proposal.",
  "Итоги. John Reviews The Contract.",
  "Команда. Jane is responsible for the release.",
  "Релиз. Update the production server.",
  "Согласовали: The client approved the design.",
  "Да. Le projet est prêt.",
])("rejects foreign prose with a Russian prefix %#", async summary => {
  provider(JSON.stringify({ summary, tasks: [] }));
  expect((await POST(request())).status).toBe(502);
  expect(network).toHaveBeenCalledTimes(1);
});

test.each([
  "Настроить role-based access control",
  "Внедрить role based access control",
  "Проверить end-to-end encryption и single sign-on",
  "Настроить Azure Active Directory для Jane Smith",
  "Изучить Platform as a Service и denial of service",
  "Обновить OpenAI SDK, Microsoft SQL Server и GitHub Actions",
  "Подключить .NET 8 и CI/CD",
  "Проверить Bring Your Own Key",
  "Обсудить Windows Defender Advanced Threat Protection",
  "Внедрить Infrastructure as Code и zero trust network access",
  "Согласовали документацию для API gateway",
])("allows Russian actions with foreign terms %#", async title => {
  const result = {
    summary: "Команда согласовала техническую задачу.",
    tasks: [{ title, assignee: "Jane Smith", deadline: "by Friday" }],
  };
  provider(JSON.stringify(result));
  const response = await POST(request());
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual(result);
  expect(network).toHaveBeenCalledTimes(1);
});

test("language policy applies to both analysis fields", async () => {
  const title = "Настроить role-based access control";
  provider(JSON.stringify({ summary: title, tasks: [{ ...task, title }] }));
  expect((await POST(request())).status).toBe(200);
  provider(JSON.stringify({ summary: "Согласовали поручение.", tasks: [
    { ...task, title: "Да. The Team Decided To Release On Friday." },
  ] }));
  expect((await POST(request())).status).toBe(502);
  expect(network).toHaveBeenCalledTimes(2);
});
