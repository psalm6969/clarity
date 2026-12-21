"use client";
import { useRef } from "react";
import { CircleHelp, X } from "lucide-react";
export function Help() {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        className="help-button"
        onClick={() => dialog.current?.showModal()}
      >
        <CircleHelp />
        <span className="help-label">Как это работает?</span>
      </button>
      <dialog ref={dialog} aria-labelledby="help">
        <div className="row">
          <h2 id="help">Как это работает?</h2>
          <button aria-label="Закрыть" onClick={() => dialog.current?.close()}>
            <X />
          </button>
        </div>
        <p>
          Вставьте расшифровку встречи или загрузите пример. Нажмите
          «Анализировать», чтобы отправить текст внешней ИИ-модели. Не
          отправляйте конфиденциальные данные без разрешения.
        </p>
        <p>
          Clarity покажет резюме и задачи. Ответственные и сроки появятся,
          только если их назвали на встрече. Сверьте результат с исходным
          текстом.
        </p>
        <p>
          Скопируйте итоги или скачайте протокол в формате Markdown до
          редактирования текста или перезагрузки страницы. Clarity не сохраняет
          историю встреч.
        </p>
      </dialog>
    </>
  );
}
