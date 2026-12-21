import assert from "node:assert/strict";

const originalFetch = globalThis.fetch;
const endpoint = "https://foundation-models.api.cloud.ru/v1/chat/completions";

// Intercept only Cloud.ru in the test server, before Next.js handles requests.
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.hostname !== "foundation-models.api.cloud.ru") {
    return originalFetch(input, init);
  }

  assert.equal(url.href, endpoint);
  assert.equal(init.method, "POST");
  assert.equal(new Headers(init.headers).get("authorization"), "Bearer clarity-e2e-test-only");

  const payload = JSON.parse(init.body);
  assert.equal(payload.model, "deepseek-ai/DeepSeek-V4.1-Flash-1214");
  assert.equal(payload.response_format.json_schema.strict, true);
  assert.equal(payload.messages[1].content, "Анна подготовит отчёт к пятнице.");

  return Response.json({
    choices: [{
      finish_reason: "stop",
      message: {
        content: JSON.stringify({
          summary: "Анна подготовит отчёт к пятнице.",
          tasks: [{ title: "Подготовить отчёт", assignee: "Анна", deadline: "к пятнице" }],
        }),
      },
    }],
  });
};
