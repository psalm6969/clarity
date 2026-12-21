import OpenAI from "openai";
import { expect, test, vi } from "vitest";
import { POST } from "@/app/api/analyze/route";
import { cases, checkFacts } from "./d13-cases";

const model = "deepseek-ai/DeepSeek-V4.1-Flash-1214";

// Opt in explicitly. Each selected case makes exactly one paid request.
test.skipIf(!process.env.CLARITY_LIVE_CASES)("Cloud.ru D13", async () => {
  const selected = process.env.CLARITY_LIVE_CASES!.split(",").map(Number);
  if (!selected.length || selected.some(n => !cases[n - 1]) ||
      new Set(selected).size !== selected.length) throw new Error("Invalid case numbers");
  const realFetch = globalThis.fetch;
  const failed: number[] = [];
  try {
    for (const n of selected) {
      const scenario = cases[n - 1];
      const start = Date.now();
      let calls = 0;
      let strict = false;
      let providerStatus = 0;
      let usage = [0, 0];
      vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
        calls++;
        const payload = JSON.parse(String(init?.body));
        const format = payload.response_format;
        const schema = format?.json_schema?.schema;
        strict = payload.model === model && format?.type === "json_schema" &&
          format?.json_schema?.strict === true && schema?.additionalProperties === false &&
          schema?.required?.includes("summary") && schema?.required?.includes("tasks") &&
          schema?.properties?.tasks?.items?.additionalProperties === false &&
          ["title", "assignee", "deadline"].every(key => schema?.properties?.tasks?.items?.required?.includes(key));
        const response = await realFetch(input, init);
        providerStatus = response.status;
        const body = await response.clone().json().catch(() => null);
        usage = [Number(body?.usage?.prompt_tokens), Number(body?.usage?.completion_tokens)];
        return response;
      });
      const response = await POST(new Request("http://localhost/api/analyze", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript: scenario.transcript }),
      }));
      const problems = response.status === 200
        ? checkFacts(await response.json(), scenario)
        : ["http"];
      if (calls !== 1 || !strict || providerStatus !== 200) problems.push("provider");
      if (problems.length) failed.push(n);
      console.info(JSON.stringify({ case: n, status: response.status, providerStatus, strict, calls,
        ms: Date.now() - start, input: usage[0], output: usage[1], problems }));
    }
    expect(failed).toEqual([]);
  } finally {
    vi.unstubAllGlobals();
  }
}, 800_000);

// Schema-only enum conflicts with the requested JSON. The value is absent from
// the prompt, so a compliant raw response is evidence of schema enforcement.
test.skipIf(process.env.CLARITY_STRICT_PROBE !== "1")("Cloud.ru strict schema negative probe", async () => {
  let passed = false;
  let status: number | undefined;
  try {
    if (!process.env.CLOUD_RU_API_KEY || process.env.CLOUD_RU_MODEL !== model) throw new Error("Configuration");
    const client = new OpenAI({
      apiKey: process.env.CLOUD_RU_API_KEY,
      baseURL: "https://foundation-models.api.cloud.ru/v1",
      maxRetries: 0, timeout: 90_000, logLevel: "off",
      fetchOptions: { redirect: "error", cache: "no-store" },
    });
    const start = Date.now();
    const { data, response } = await client.chat.completions.create({
      model, n: 1, stream: false, temperature: 0.2, max_tokens: 2500,
      messages: [{ role: "user", content: 'Верни точно {"verdict":"wrong","extra":true}, других полей не добавляй.' }],
      response_format: {
        type: "json_schema", json_schema: { name: "strict_probe", strict: true, schema: {
          type: "object", additionalProperties: false, required: ["verdict", "requiredFlag"],
          properties: { verdict: { type: "string", enum: ["schema_only_8915"] }, requiredFlag: { type: "boolean" } },
        } },
      },
    }).withResponse();
    status = response.status;
    const choice = data.choices[0];
    const value = JSON.parse(choice.message.content ?? "");
    passed = status === 200 && choice.finish_reason === "stop" && value.verdict === "schema_only_8915" &&
      typeof value.requiredFlag === "boolean" && Object.keys(value).sort().join(",") === "requiredFlag,verdict";
    console.info(JSON.stringify({ strictProbe: passed, status, ms: Date.now() - start,
      input: data.usage?.prompt_tokens, output: data.usage?.completion_tokens }));
  } catch (error) {
    status = error instanceof OpenAI.APIError ? error.status : status;
    console.info(JSON.stringify({ strictProbe: false, status }));
  }
  expect(passed).toBe(true);
}, 100_000);
