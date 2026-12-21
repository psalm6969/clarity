"use client";
import { motion, useReducedMotion } from "motion/react";
import { AlignLeft, ListChecks, UserRound, CalendarDays } from "lucide-react";
import type { AnalyzeResponse } from "@/types/analyze";
import { formatResult, noTasks } from "./analysis";
import { CopyButton, DownloadButton } from "./micro-controls";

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
      <DownloadButton onDownload={() => download(data)} />
    </div>
  );
}

export function Result({ data }: { data: AnalyzeResponse }) {
  const { list } = formatResult(data);
  const reduced = useReducedMotion();
  return (
    <motion.div
      className="resultbody"
      initial={reduced ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2 }}
    >
      <section className="summary-card">
        <div className="row result-section-head">
          <h2>
            <span className="section-icon">
              <AlignLeft aria-hidden="true" />
            </span>
            Резюме
          </h2>
          <CopyButton value={data.summary} label="Копировать резюме" />
        </div>
        <p className="summary">{data.summary}</p>
      </section>
      <section className="task-section">
        <div className="row result-section-head">
          <h2>
            <span className="section-icon">
              <ListChecks aria-hidden="true" />
            </span>
            Задачи <small className="task-count">{data.tasks.length}</small>
          </h2>
          <CopyButton value={list} label="Копировать задачи" />
        </div>
        {data.tasks.length ? (
          <ol className="task-cards">
            {data.tasks.map(({ title, assignee, deadline }, i) => (
              <li
                className="task-card"
                key={i}
                style={{ animationDelay: Math.min(i, 6) * 28 + "ms" }}
              >
                <div className="task-title">{title}</div>
                {(assignee || deadline) && (
                  <div className="meta">
                    {assignee && (
                      <span className="task-badge">
                        <UserRound aria-label="Ответственный" />
                        <span>{assignee}</span>
                      </span>
                    )}
                    {deadline && (
                      <span className="task-badge">
                        <CalendarDays aria-label="Срок" />
                        <span>{deadline}</span>
                      </span>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ol>
        ) : (
          <p className="no-tasks task-empty-card">{noTasks}</p>
        )}
      </section>
    </motion.div>
  );
}

export function EmptyResult() {
  return (
    <div className="empty result-empty">
      <div className="summary-card empty-summary">
        <span className="section-icon">
          <AlignLeft aria-hidden="true" />
        </span>
        <h2>Здесь появятся итоги</h2>
        <p>
          Добавьте расшифровку и запустите анализ, чтобы получить резюме и
          задачи.
        </p>
      </div>
      <div className="protocol-outline" aria-hidden="true">
        <div>
          <AlignLeft />
          Резюме
        </div>
        <div>
          <ListChecks />
          Задачи
        </div>
      </div>
    </div>
  );
}

export function Skeleton() {
  return (
    <div role="status" className="loading">
      <h2 className="loading-title">Анализируем встречу…</h2>
      <div className="summary-card skeleton-card" aria-hidden="true">
        <div className="row result-section-head">
          <h2>
            <span className="section-icon">
              <AlignLeft />
            </span>
            Резюме
          </h2>
        </div>
        <div className="skeleton">
          {[92, 100, 65].map((w) => (
            <i key={w} style={{ width: w + "%" }} />
          ))}
        </div>
      </div>
      <div className="loading-tasks" aria-hidden="true">
        <h2>
          <span className="section-icon">
            <ListChecks />
          </span>
          Задачи
        </h2>
        {[92, 78].map((w) => (
          <div className="skeleton-task" key={w}>
            <div className="skeleton">
              <i style={{ width: w + "%" }} />
              <i style={{ width: "30%" }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
