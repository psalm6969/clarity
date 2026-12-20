/** Shared wire types. See docs/api.md for runtime constraints. */
export type AnalyzeRequest = {
  transcript: string;
};

export type ActionItem = {
  title: string;
  assignee: string | null;
  deadline: string | null;
};

export type AnalyzeResponse = {
  summary: string;
  tasks: ActionItem[];
};

export type AnalyzeErrorStatus = 400 | 413 | 429 | 502 | 503 | 504;
