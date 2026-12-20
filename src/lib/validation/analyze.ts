import { z } from "zod";
import type { AnalyzeErrorStatus, AnalyzeRequest, AnalyzeResponse } from "@/types/analyze";

export class AnalysisError extends Error {
  constructor(readonly status: AnalyzeErrorStatus) {
    super(String(status));
  }
}

const input = z.strictObject({ transcript: z.string().trim().min(1) });
const text = z.string().trim().min(1);
const metadata = text.refine(value =>
  !/^(?:null|undefined|n\/a|[-–—]|не (?:указан[аоы]?|назначен[аоы]?|определ[её]н[аоы]?)|неизвестно)$/iu.test(value)
);
export const analysis = z.strictObject({
  summary: text,
  tasks: z.array(z.strictObject({
    title: text,
    assignee: metadata.nullable(),
    deadline: metadata.nullable(),
  })),
});

const bodyLimit = 100 * 1024;

export async function readInput(request: Request): Promise<AnalyzeRequest> {
  const mime = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (mime !== "application/json" || !request.body) throw new AnalysisError(400);
  if (Number(request.headers.get("content-length")) > bodyLimit) throw new AnalysisError(413);

  const reader = request.body.getReader();
  const bytes = new Uint8Array(bodyLimit);
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.length > bodyLimit) {
        void reader.cancel().catch(() => {});
        throw new AnalysisError(413);
      }
      bytes.set(value, size);
      size += value.length;
    }
    const raw = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size));
    const result = input.parse(JSON.parse(raw));
    if (result.transcript.length > 20_000) throw new AnalysisError(413);
    return result;
  } catch (error) {
    if (error instanceof AnalysisError) throw error;
    throw new AnalysisError(400);
  } finally {
    reader.releaseLock();
  }
}

export function parseAnalysis(content: unknown): AnalyzeResponse {
  if (typeof content !== "string") throw new AnalysisError(502);
  try {
    return analysis.parse(JSON.parse(content));
  } catch {
    throw new AnalysisError(502);
  }
}
