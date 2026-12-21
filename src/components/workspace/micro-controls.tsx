"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

/** Fancy Components Letter Swap: two vertically stacked glyphs per character. */
export function LetterSwap({ label }: { label: string }) {
  return (
    <span className="letter-swap" aria-hidden="true">
      {Array.from(label).map((letter, index) => (
        <span className="letter-window" key={index}>
          <span
            className="letter-track"
            style={{ transitionDelay: Math.min(index, 14) * 7 + "ms" }}
          >
            <span>{letter}</span>
            <span>{letter}</span>
          </span>
        </span>
      ))}
    </span>
  );
}

/** Animate UI's shrinking, blurred icon swap follows the actual clipboard result. */
export function CopyButton({
  value,
  label,
  full = false,
}: {
  value: string;
  label: string;
  full?: boolean;
}) {
  const [status, setStatus] = useState<"idle" | "copied" | "error">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const operation = useRef(0);
  useEffect(
    () => () => {
      operation.current++;
      clearTimeout(timer.current);
    },
    [],
  );
  async function copy() {
    const current = ++operation.current;
    clearTimeout(timer.current);
    setStatus("idle");
    let outcome: "copied" | "error";
    try {
      await navigator.clipboard.writeText(value);
      outcome = "copied";
    } catch {
      outcome = "error";
    }
    if (current !== operation.current) return;
    setStatus(outcome);
    timer.current = setTimeout(() => setStatus("idle"), 2500);
  }
  const copied = status === "copied";
  return (
    <span
      className={"copy " + (full ? "copy-full" : "copy-compact")}
      data-state={status}
    >
      <button
        type="button"
        className={"copy-button " + (full ? "raised-action" : "icon-action")}
        onClick={copy}
        aria-label={label}
        data-copied={copied || undefined}
      >
        <span className="copy-mark" aria-hidden="true">
          <Copy className="copy-glyph" />
          <Check className="check-glyph" />
        </span>
        {full && <span>{label}</span>}
      </button>
      {!full && status === "idle" && (
        <span className="copy-tooltip" aria-hidden="true">
          {label}
        </span>
      )}
      <span className="copy-status" role="status">
        {copied
          ? "Скопировано"
          : status === "error"
            ? "Выделите и скопируйте текст вручную"
            : ""}
      </span>
    </span>
  );
}

/** Xevrion's arrow and tray motion, without simulated transfer progress. */
export function DownloadButton({ onDownload }: { onDownload: () => void }) {
  const [activation, setActivation] = useState(0);
  return (
    <button
      type="button"
      className="download-button"
      onClick={() => {
        onDownload();
        setActivation((value) => value + 1);
      }}
    >
      <svg
        key={activation}
        className={"download-mark" + (activation ? " is-activated" : "")}
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path
          className="download-arrow"
          d="M12 3.75v10M7.75 9.5 12 13.75l4.25-4.25"
        />
        <path d="M4.25 14.5v3.25c0 1.1.9 2 2 2h11.5c1.1 0 2-.9 2-2V14.5" />
      </svg>
      Скачать протокол
    </button>
  );
}
