"use client";
import { useState, useRef, useEffect, useSyncExternalStore } from "react";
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
import {
  type State,
  example,
  validate,
  analyze,
  limit,
  connectionError,
} from "./analysis";
import { Result, Skeleton } from "./result";

const subscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

export default function Workspace() {
  const ready = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot,
  );
  const revision = useRef(0);
  const inFlight = useRef(false);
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
    revision.current++;
    setState({ phase: "idle" });
    setText(next);
    setNotice(next.trim() ? validate(next) : "");
  }
  async function paste() {
    const field = input.current;
    const operation = ++revision.current;
    try {
      const value = await navigator.clipboard.readText();
      if (
        operation !== revision.current ||
        !field ||
        field.readOnly ||
        field.value
      )
        return;
      field.focus();
      if (value) edit(value);
      else setNotice("В буфере обмена нет текста.");
    } catch {
      if (operation !== revision.current) return;
      setNotice("Нет доступа к буферу обмена. Вставьте текст вручную.");
      field?.focus();
    }
  }
  async function submit() {
    if (!ready || inFlight.current) return;
    revision.current++;
    input.current?.blur();
    const warning = validate(text);
    setNotice(warning);
    if (warning) {
      input.current?.focus();
      return;
    }
    inFlight.current = true;
    setState({ phase: "loading" });
    requestAnimationFrame(() => {
      output.current?.focus({ preventScroll: true });
      output.current?.scrollIntoView({
        block: "nearest",
        behavior: reduced ? "instant" : "smooth",
      });
    });
    try {
      setState(await analyze({ transcript: text }));
    } catch {
      setState({ phase: "error", message: connectionError });
    } finally {
      inFlight.current = false;
    }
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
            method="post"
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
            <div
              id="count"
              className={text.trim().length > limit ? "over" : ""}
            >
              {text.trim().length.toLocaleString("ru-RU")} / 20 000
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
            <p id="privacy">
              <ShieldCheck />
              <span>
                Текст передаётся внешней ИИ-модели. Не отправляйте
                конфиденциальные данные без разрешения. Clarity не сохраняет
                историю встреч.
              </span>
            </p>
            <footer>
              {!text ? (
                <button type="button" onClick={paste}>
                  <Clipboard />
                  Вставить
                </button>
              ) : (
                <span className="keys">Ctrl / ⌘ + Enter</span>
              )}
              <button
                ref={retry}
                className="primary"
                disabled={!ready || loading}
              >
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
      </motion.div>
    </MotionConfig>
  );
}
