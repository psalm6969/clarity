import { randomUUID } from "node:crypto";
import { analyze } from "@/lib/ai/cloud";
import { AnalysisError, readInput } from "@/lib/validation/analyze";
import type { AnalyzeErrorStatus } from "@/types/analyze";

export const runtime = "nodejs";
export const maxDuration = 120;

const messages: Record<AnalyzeErrorStatus, string> = {
  400: "Проверьте текст расшифровки.",
  413: "Сократите текст встречи.",
  429: "Слишком много запросов. Повторите позже.",
  502: "Не удалось получить итоги. Повторите запрос.",
  503: "Сервис временно недоступен. Повторите позже.",
  504: "Время ожидания истекло. Повторите запрос.",
};

export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  try {
    const { transcript } = await readInput(request);
    return Response.json(await analyze(transcript, request.signal), { headers });
  } catch (error) {
    const status = error instanceof AnalysisError ? error.status : 503;
    console.warn({ code: status, requestId: randomUUID() });
    return new Response(messages[status], { status, headers });
  }
}
