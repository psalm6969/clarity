"use client";
import { useState, useRef, useEffect, useSyncExternalStore } from "react";
import { motion, MotionConfig } from "motion/react";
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
import { Result, ResultActions, Skeleton } from "./result";
import { MeshBackground } from "./mesh-background";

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
        behavior: "instant",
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
      <div className="workspace">
        <div className="gridbox">
          <motion.form
            className="pane source"
            method="post"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <MeshBackground theme="dark" />
            <div className="panehead row">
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
            <div className="editor">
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
              {!text && (
                <button
                  className="paste"
                  type="button"
                  onClick={paste}
                  aria-label="Вставить"
                >
                  <Clipboard />
                  Из буфера обмена
                </button>
              )}
            </div>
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
              <span className="keys">Ctrl / ⌘ + Enter</span>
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
          <div
            className="pane result"
            ref={output}
            tabIndex={split ? -1 : undefined}
            role={split ? "region" : undefined}
            aria-label={split ? "Результат анализа" : undefined}
            aria-live={split ? "polite" : undefined}
          >
            <MeshBackground theme="light" />
            <div className="panehead">
              <h1>Протокол встречи</h1>
              {state.phase === "success" && <ResultActions data={state.data} />}
            </div>
            {state.phase === "success" ? (
              <Result data={state.data} />
            ) : loading ? (
              <Skeleton />
            ) : (
              <div className="empty">
                <h2>Здесь появятся итоги</h2>
                <p>
                  Добавьте расшифровку и запустите анализ, чтобы получить резюме
                  и задачи.
                </p>
                <div className="protocol-outline" aria-hidden="true">
                  <div>
                    <span>01</span>Резюме
                  </div>
                  <div>
                    <span>02</span>Задачи
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </MotionConfig>
  );
}
