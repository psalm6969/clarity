import { z } from "zod";
import type { AnalyzeErrorStatus, AnalyzeRequest, AnalyzeResponse } from "@/types/analyze";

export class AnalysisError extends Error {
  constructor(readonly status: AnalyzeErrorStatus) {
    super(String(status));
  }
}

const input = z.strictObject({ transcript: z.string().trim().min(1) });
const text = z.string().trim().min(1);
// Look for substantive Russian text and independent English clauses. Treat Latin
// noun phrases (including multiword terminology), names and identifiers as valid.
// Grammatical cues are case-insensitive; capitalization is not a language signal.
function hasRussianProse(value: string): boolean {
  const words = value.match(/[А-ЯЁа-яё]{2,}/gu) ?? [];
  const shortAcknowledgements = /^(?:да|нет|ок|ага|угу|так|ну)$/iu;
  if (!words.some(word => !shortAcknowledgements.test(word))) return false;

  const foreignRuns = value.match(/[A-Za-z]+(?:[-'][A-Za-z]+)*(?:[ \t]+[A-Za-z]+(?:[-'][A-Za-z]+)*)*/g) ?? [];
  const clausePatterns = [
    /\b(?:i|we|you|he|she|they|it)\s+(?:will|would|should|must|can|could|did|do|does|is|are|was|were|have|has|had|[a-z]+ed)\b/i,
    /\b(?:will|would|should|must|could|cannot|was|were)\s+(?:not\s+)?[a-z]+\b/i,
    /\b(?:the|a|an|our|their|this|that)\s+(?:[a-z-]+\s+){0,4}(?:is|are|has|have|decided|agreed|approved|rejected|discussed|planned|completed|reported|confirmed)\b/i,
    /\b(?:decided|agreed|planned|promised|refused|needs?|wants?)\s+(?:to|that)\s+[a-z]+\b/i,
    /\b(?:[a-z]{3,}(?:ed|es|s)|prepare|review|release|update|send|check)\s+(?:the|a|an|our|their|this|that)\s+[a-z]+\b/i,
    /\b(?:is|are|has|have)\s+(?:not|responsible|ready|completed|approved|decided|agreed)\b/i,
  ];
  if (foreignRuns.some(run => clausePatterns.some(pattern => pattern.test(run)))) return false;

  // Detect an English imperative in a separate sentence, without penalizing
  // Russian actions followed by a product name or an English noun phrase.
  const foreignImperative = /^(?:please\s+)?(?:deploy|update|review|release|prepare|check|send|complete|create|configure|finish|write|call|publish)\s+[a-z]/i;
  return !value.split(/[.!?;\n]+/u).some(sentence =>
    !/[А-ЯЁа-яё]/u.test(sentence) && foreignImperative.test(sentence.trim())
  );
}

const russianText = text.refine(hasRussianProse);
const metadata = text.refine(value =>
  !/^(?:null|undefined|n\/a|[-–—]|не (?:указан[аоы]?|назначен[аоы]?|определ[её]н[аоы]?)|неизвестно)$/iu.test(value)
);
export const analysis = z.strictObject({
  summary: russianText,
  tasks: z.array(z.strictObject({
    title: russianText,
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
