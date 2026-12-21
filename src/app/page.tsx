import Workspace from "@/components/workspace/workspace";
import { Help } from "@/components/workspace/help";
export const metadata = {
  title: "Clarity — Итоги встречи",
  description: "Получите краткое резюме встречи и список задач по расшифровке.",
};
export default function Page() {
  return (
    <>
      <header>
        <div className="bar">
          <div className="nav">
            <div className="brand">
              <span className="mark" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
              Clarity
            </div>
            <span className="crumb">Рабочее пространство</span>
          </div>
          <Help />
        </div>
      </header>
      <main>
        <Workspace />
      </main>
    </>
  );
}
