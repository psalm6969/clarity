import Workspace from "@/components/workspace/workspace";
import { Help } from "@/components/workspace/help";
export const metadata = {
  title: "Clarity — Итоги встречи",
  description: "Получите краткое резюме встречи и список задач по расшифровке.",
};
function Wave() {
  return (
    <svg
      className="wave"
      viewBox="0 0 1440 300"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="ink">
          <stop stopColor="#9875ed" />
          <stop offset=".28" stopColor="#aa8afb" stopOpacity="0" />
          <stop offset=".72" stopColor="#9981ed" stopOpacity="0" />
          <stop offset="1" stopColor="#9471e8" />
        </linearGradient>
      </defs>
      <g fill="none" stroke="url(#ink)" strokeWidth=".95" opacity=".48">
        {Array.from({ length: 32 }, (_, i) => (
          <path
            key={i}
            d={`M-5 ${76 + i * 4} C155 ${335 - i * 8} 200 ${-95 + i * 10} 455 184 S750 190 970 160 C1200 ${320 - i * 8} 1250 ${-110 + i * 10} 1445 ${145 - i * 3}`}
          />
        ))}
      </g>
    </svg>
  );
}
export default function Page() {
  return (
    <>
      <header>
        <div className="bar">
          <div className="brand">
            <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
              <g
                strokeLinecap="round"
                strokeWidth="6"
                transform="skewX(-13) translate(5 0)"
              >
                <path stroke="#ab92fa" d="M4 16v6" />
                <path stroke="#7357d9" d="M13 6v24" />
                <path stroke="#8765ee" d="M22 11v14" />
                <path stroke="#b69cf9" d="M31 15v4" />
              </g>
            </svg>
            Clarity
          </div>
          <Help />
        </div>
      </header>
      <main>
        <Wave />
        <Workspace />
      </main>
    </>
  );
}
