"use client";
import { useRef, useState, useEffect } from "react";
import { motion } from "motion/react";
import { UserRound, CalendarDays, Copy, Check, Download } from "lucide-react";
import type { AnalyzeResponse } from "@/types/analyze";
import { formatResult, noTasks } from "./analysis";

function CopyButton({
  value,
  label,
  full = false,
}: {
  value: string;
  label: string;
  full?: boolean;
}) {
  const [status, setStatus] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus("Скопировано");
    } catch {
      setStatus("Выделите и скопируйте текст вручную");
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setStatus(""), 2500);
  }
  return (
    <span className="copy">
      <button onClick={copy} title={label} aria-label={label}>
        <motion.span
          key={status}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.2 }}
        >
          {status === "Скопировано" ? <Check /> : <Copy />}
        </motion.span>
        {full && label}
      </button>
      <span role="status">{status}</span>
    </span>
  );
}
function download(data: AnalyzeResponse) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([formatResult(data, true).all], {
      type: "text/markdown;charset=utf-8",
    }),
  );
  a.download = "clarity.md";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
export function ResultActions({ data }: { data: AnalyzeResponse }) {
  return (
    <div className="result-actions">
      <CopyButton value={formatResult(data).all} label="Копировать всё" full />
      <button onClick={() => download(data)}>
        <Download />
        Markdown
      </button>
    </div>
  );
}
export function Result({ data }: { data: AnalyzeResponse }) {
  const { list } = formatResult(data);
  return (
    <motion.div
      className="resultbody"
      initial="hidden"
      animate="visible"
      transition={{ staggerChildren: 0.09 }}
    >
      <motion.section variants={appear}>
        <div className="row">
          <h2>Резюме</h2>
          <CopyButton value={data.summary} label="Копировать резюме" />
        </div>
        <p className="summary">{data.summary}</p>
      </motion.section>
      <motion.section variants={appear}>
        <div className="row">
          <h2>
            Задачи · <small>{data.tasks.length}</small>
          </h2>
          <CopyButton value={list} label="Копировать задачи" />
        </div>
        {data.tasks.length ? (
          <ol>
            {data.tasks.map(({ title, assignee, deadline }, i) => (
              <li key={i}>
                <div>{title}</div>
                {(assignee || deadline) && (
                  <div className="meta">
                    {assignee && (
                      <span>
                        <UserRound aria-label="Ответственный" />
                        {assignee}
                      </span>
                    )}
                    {deadline && (
                      <span>
                        <CalendarDays aria-label="Срок" />
                        {deadline}
                      </span>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ol>
        ) : (
          <p className="no-tasks">{noTasks}</p>
        )}
      </motion.section>
    </motion.div>
  );
}
const appear = {
  hidden: { opacity: 0, y: 6 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.3 } },
};
export function Skeleton() {
  return (
    <div role="status" className="loading">
      <h2>Анализируем встречу…</h2>
      <div className="skeleton" aria-hidden="true">
        {[92, 100, 65, 38, 95, 78, 86].map((w) => (
          <i key={w} style={{ width: w + "%" }} />
        ))}
      </div>
    </div>
  );
}
