import OpenAI from "openai";
import { z } from "zod";
import { analysis, AnalysisError, parseAnalysis } from "@/lib/validation/analyze";
import { systemPrompt } from "./prompt";

const model = "deepseek-ai/DeepSeek-V4.1-Flash-1214";
const timeout = 90_000;
const schema = z.toJSONSchema(analysis, { target: "draft-7" });
delete schema.$schema;

export async function analyze(transcript: string, signal: AbortSignal) {
  const apiKey = process.env.CLOUD_RU_API_KEY?.trim();
  if (!apiKey || process.env.CLOUD_RU_MODEL !== model) throw new AnalysisError(503);

  const deadline = AbortSignal.timeout(timeout);
  const combined = AbortSignal.any([signal, deadline]);
  const client = new OpenAI({
    baseURL: "https://foundation-models.api.cloud.ru/v1",
    apiKey,
    maxRetries: 0,
    timeout,
    logLevel: "off",
    // Keep the deadline active while reading the body after headers arrive.
    fetch: (url, init) => fetch(url, { ...init, signal: combined }),
    fetchOptions: { redirect: "error", cache: "no-store" },
  });

  try {
    const completion = await client.chat.completions.create({
      model, temperature: 0.2, n: 1, stream: false, max_tokens: 2500,
      response_format: {
        type: "json_schema",
        json_schema: { name: "meeting", strict: true, schema },
      },
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: transcript },
      ],
    }, { signal: combined });
    combined.throwIfAborted();
    const choice = completion?.choices?.[0];
    if (choice?.finish_reason !== "stop" || choice.message?.refusal) throw new AnalysisError(502);
    return parseAnalysis(choice.message?.content);
  } catch (error) {
    if (error instanceof AnalysisError) throw error;
    const status = error instanceof OpenAI.APIError ? error.status : undefined;
    if (deadline.aborted || error instanceof OpenAI.APIConnectionTimeoutError ||
        status === 408 || status === 504) throw new AnalysisError(504);
    if (status === 429) throw new AnalysisError(429);
    if (error instanceof OpenAI.APIConnectionError || signal.aborted ||
        (status && [401, 402, 403, 503].includes(status))) throw new AnalysisError(503);
    throw new AnalysisError(502);
  }
}
