import type {
  AnalyzeRequest,
  AnalyzeResponse,
  AnalyzeErrorStatus,
} from "@/types/analyze";

export const limit = 20000;
export const example = `Анна: Давайте сверим планы по запуску новой витрины. В пятницу показываем её команде.

Илья: Первый экран готов. Я обновлю фотографии товаров до среды.

Анна: Хорошо. Марина, проверишь, как выглядит корзина на телефоне?

Марина: Да, проверю. Ещё нужно уточнить условия доставки у партнёров.

Анна: Тогда на показе сосредоточимся на каталоге и корзине. К доставке вернёмся позже.`;
export const noTasks = "На встрече не обсуждались задачи";
export function validate(transcript: string) {
  if (!transcript.trim()) return "Введите текст встречи или загрузите пример.";
  if (transcript.length > limit) return "Сократите текст до 20 000 символов.";
  if (new Blob([JSON.stringify({ transcript })]).size > 100000)
    return "Слишком большой запрос. Сократите текст или удалите специальные символы.";
  return "";
}
const messages: Record<AnalyzeErrorStatus, string> = {
  400: "Проверьте текст расшифровки и попробуйте снова.",
  413: "Текст слишком большой. Сократите расшифровку.",
  429: "Слишком много запросов. Повторите через несколько минут.",
  502: "Не удалось получить итоги встречи. Попробуйте ещё раз.",
  503: "Сервис временно недоступен. Повторите позже.",
  504: "Анализ занял слишком много времени. Попробуйте ещё раз.",
};
function nonempty(x: unknown) {
  return typeof x === "string" && !!x.trim();
}
export function valid(data: unknown): data is AnalyzeResponse {
  if (
    !data ||
    typeof data !== "object" ||
    !("summary" in data) ||
    !nonempty(data.summary) ||
    !("tasks" in data) ||
    !Array.isArray(data.tasks)
  )
    return false;
  return data.tasks.every(
    (task) =>
      task &&
      nonempty(task.title) &&
      (task.assignee === null || nonempty(task.assignee)) &&
      (task.deadline === null || nonempty(task.deadline)),
  );
}
export type State =
  | { phase: "idle" | "loading" }
  | { phase: "error"; message: string }
  | { phase: "success"; data: AnalyzeResponse };
export async function analyze(input: AnalyzeRequest): Promise<State> {
  const signal = AbortSignal.timeout(125000);
  try {
    const res = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      signal,
      redirect: "error",
    });
    if (res.status !== 200)
      return {
        phase: "error",
        message: messages[res.status as AnalyzeErrorStatus] ?? messages[503],
      };
    const data: unknown = await res.json().catch(() => null);
    return valid(data)
      ? { phase: "success", data }
      : { phase: "error", message: messages[502] };
  } catch {
    return {
      phase: "error",
      message: signal.aborted
        ? messages[504]
        : "Не удалось связаться с сервисом. Проверьте подключение и повторите запрос.",
    };
  }
}
export function formatResult(
  { summary, tasks }: AnalyzeResponse,
  markdown = false,
) {
  const safe = (s: string) =>
    markdown ? s.replace(/[&*#<>_|~\\\[\]`]/g, "\\$&") : s;
  const list =
    tasks
      .map(
        ({ title, assignee, deadline }) =>
          "- " +
          [
            safe(title),
            assignee && "Ответственный: " + safe(assignee),
            deadline && "Срок: " + safe(deadline),
          ]
            .filter(Boolean)
            .join(" · "),
      )
      .join("\n") || noTasks;
  const h = markdown ? "## " : "";
  return {
    list,
    all:
      h +
      "Резюме\n\n" +
      safe(summary) +
      "\n\n" +
      h +
      "Задачи\n\n" +
      list +
      "\n",
  };
}
