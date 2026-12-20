"use client";
import { useState, useRef, useEffect } from "react";
import { motion, MotionConfig, useReducedMotion } from "motion/react";
import {
  Clipboard,
  FileText,
  AudioLines,
  Trash2,
  Sparkles,
  LoaderCircle,
  ShieldCheck,
  RotateCcw,
  CircleAlert,
} from "lucide-react";
import { type State, example, validate, analyze, limit } from "./analysis";
import { Result, Skeleton } from "./result";

export default function Workspace() {
  const [text, setText] = useState("");
  const [notice, setNotice] = useState("");
  const [state, setState] = useState<State>({ phase: "idle" });
  const input = useRef<HTMLTextAreaElement>(null);
  const output = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const loading = state.phase === "loading",
    split = loading || state.phase === "success",
    failed = state.phase === "error";
  const retry = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (failed) retry.current?.focus();
  }, [failed]);
  function edit(next: string) {
    setState({ phase: "idle" });
    setText(next);
    setNotice(next.length > limit ? validate(next) : "");
  }
  async function paste() {
    const field = input.current;
    try {
      const value = await navigator.clipboard.readText();
      if (field?.value === text && !field.readOnly && !field.value) {
        if (value) edit(value);
        else setNotice("В буфере обмена нет текста.");
      }
    } catch {
      setNotice("Нет доступа к буферу обмена. Вставьте текст вручную.");
    }
    field?.focus();
  }
  async function submit() {
    if (loading) return;
    input.current?.blur();
    const warning = validate(text);
    setNotice(warning);
    if (warning) {
      input.current?.focus();
      return;
    }
    setState({ phase: "loading" });
    requestAnimationFrame(() => {
      output.current?.focus({ preventScroll: true });
      output.current?.scrollIntoView({
        block: "nearest",
        behavior: reduced ? "instant" : "smooth",
      });
    });
    setState(await analyze({ transcript: text }));
  }
  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        className={split ? "workspace split" : "workspace"}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
      >
        <div className="intro">
          <h1>Итоги встречи</h1>
          <p>
            {split
              ? "Сверьте итоги с расшифровкой перед отправкой команде."
              : "Вставьте расшифровку, чтобы получить краткое резюме и список задач."}
          </p>
        </div>
        <div className="gridbox">
          <motion.form
            layout={!reduced}
            transition={{
              layout: { duration: 0.45, ease: [0.2, 0.8, 0.2, 1] },
            }}
            className="paper"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <div className="row">
              <label htmlFor="transcript">
                <AudioLines />
                Расшифровка
              </label>
              {!text.trim() ? (
                <button
                  type="button"
                  className="example"
                  onClick={() => {
                    edit(example);
                    requestAnimationFrame(() => {
                      const field = input.current;
                      if (field) {
                        field.setSelectionRange(0, 0);
                        field.scrollTop = 0;
                      }
                    });
                  }}
                >
                  <FileText />
                  Загрузить пример
                </button>
              ) : (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    edit("");
                    input.current?.focus();
                  }}
                >
                  <Trash2 />
                  Очистить
                </button>
              )}
            </div>
            <textarea
              id="transcript"
              name="transcript"
              ref={input}
              readOnly={loading}
              autoComplete="off"
              spellCheck={false}
              value={text}
              onChange={(e) => edit(e.target.value)}
              aria-describedby="count privacy"
              aria-invalid={!!notice && !!validate(text)}
              placeholder="Вставьте текст встречи сюда…"
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                  e.preventDefault();
                  void submit();
                }
              }}
            />
            <div id="count" className={text.length > limit ? "over" : ""}>
              {text.length.toLocaleString("ru-RU")} / 20 000
            </div>
            {notice && (
              <p className="warning" role="alert">
                {notice}
              </p>
            )}
            {failed && (
              <motion.div
                role="alert"
                className="warning"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.2 }}
              >
                <CircleAlert />
                {state.message}
              </motion.div>
            )}
            <footer>
              {!text ? (
                <button type="button" onClick={paste}>
                  <Clipboard />
                  Вставить
                </button>
              ) : (
                <span className="keys">Ctrl / ⌘ + Enter</span>
              )}
              <button ref={retry} className="primary" disabled={loading}>
                {loading ? (
                  <LoaderCircle className="spin" />
                ) : failed ? (
                  <RotateCcw />
                ) : (
                  <Sparkles />
                )}
                <motion.span
                  key={state.phase}
                  initial={{ opacity: 0, y: 3 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                >
                  {loading
                    ? "Анализируем…"
                    : failed
                      ? "Повторить"
                      : "Анализировать"}
                </motion.span>
              </button>
            </footer>
          </motion.form>
          {split && (
            <motion.div
              className="paper result"
              ref={output}
              tabIndex={-1}
              role="region"
              aria-label="Результат анализа"
              aria-live="polite"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.3, delay: reduced ? 0 : 0.14 }}
            >
              {state.phase === "success" ? (
                <Result data={state.data} />
              ) : (
                <Skeleton />
              )}
            </motion.div>
          )}
        </div>
        <p id="privacy">
          <ShieldCheck />
          Для анализа текст передаётся внешней ИИ-модели. История встреч не
          сохраняется.
        </p>
      </motion.div>
    </MotionConfig>
  );
}
