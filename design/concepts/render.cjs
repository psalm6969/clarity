/* eslint-disable @typescript-eslint/no-require-imports -- Standalone CommonJS design tooling. */
const fs = require("node:fs"),
  path = require("node:path");
const { chromium } = require("playwright");
const React = require("react"),
  { renderToStaticMarkup } = require("react-dom/server"),
  icons = require("lucide-react");
const icon = (name) =>
  renderToStaticMarkup(
    React.createElement(icons[name], {
      size: 18,
      strokeWidth: 1.65,
      "aria-hidden": true,
    }),
  );
const tool = (name, label) =>
  '<span class="tool">' + icon(name) + label + "</span>";
const transcript = [
  [
    "Анна",
    "В пятницу покажем команде новую витрину. На показе сосредоточимся на каталоге и корзине.",
  ],
  ["Илья", "Я обновлю фотографии товаров до среды."],
  ["Марина", "Проверю, как выглядит корзина на телефоне."],
  [
    "Анна",
    "Условия доставки уточним у партнёров. К этому вернёмся после показа.",
  ],
];
const tasks = [
  ["Обновить фотографии товаров", "Илья", "до среды"],
  ["Проверить корзину на телефоне", "Марина", ""],
  ["Уточнить условия доставки у партнёров", "", "после показа"],
];
const fonts = ["Manrope", "Onest"]
  .flatMap((f) =>
    ["latin", "cyrillic"].map(
      (sub) =>
        "@font-face{font-family:" +
        f +
        ";font-weight:400 800;src:url(data:font/woff2;base64," +
        fs
          .readFileSync(
            path.join(
              __dirname,
              "../../public/fonts",
              f.toLowerCase() + "-" + sub + "-wght-normal.woff2",
            ),
          )
          .toString("base64") +
        ") format('woff2');unicode-range:" +
        (sub === "latin" ? "U+0-FF,U+2000-206F" : "U+0400-052F") +
        "}",
    ),
  )
  .join("");
function mesh(theme) {
  const count = theme === "dark" ? 3 : 2;
  return (
    '<div class="mesh-gradient mesh-gradient--' +
    theme +
    '" aria-hidden="true">' +
    '<span class="mesh-field"></span>'.repeat(count) +
    "</div>"
  );
}

function html(v, filled) {
  const a = v === "a",
    result = a ? "Итоги встречи" : "Протокол встречи";
  const tags = (symbol, t) =>
    t ? '<span class="tag">' + icon(symbol) + t + "</span>" : "";
  const section = (t) =>
    '<div class="sectiontitle"><h3>' + t + "</h3>" + icon("Copy") + "</div>";
  const body = filled
    ? '<div class="resultbody">' +
      section("Резюме") +
      '<p class="summary">В пятницу команда покажет новую витрину. В фокусе — каталог и мобильная корзина. Условия доставки уточнят после показа.</p>' +
      section("Задачи · 3") +
      tasks
        .map(
          ([t, n, d], i) =>
            '<div class="task"><span class="number">0' +
            (i + 1) +
            "</span><div><strong>" +
            t +
            '</strong><div class="metadata">' +
            tags("UserRound", n) +
            tags("CalendarDays", d) +
            "</div></div></div>",
        )
        .join("") +
      "</div>"
    : '<div class="empty"><div class="sheet"><i></i><i></i><i></i><i></i></div><h2>Здесь появятся итоги</h2><p>Добавьте расшифровку и запустите анализ, чтобы получить резюме и задачи.</p><div class="outline"><div><span>01</span>Резюме</div><div><span>02</span>Задачи</div></div></div>';
  return (
    '<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>' +
    fonts +
    fs.readFileSync(path.join(__dirname, "concept.css"), "utf8") +
    fs.readFileSync(path.join(__dirname, "mesh-gradient.css"), "utf8") +
    '</style><body class="' +
    v +
    '"><header><div class="nav"><div class="brand"><span class="mark"><b></b><b></b><b></b></span>Clarity</div><span class="crumb">Рабочее пространство</span></div>' +
    tool("CircleHelp", "Как это работает") +
    '</header><main class="desk"><div class="hero"><h1>Разбор встречи</h1></div><div class="panes"><section class="source pane">' +
    (a ? "" : mesh("dark")) +
    '<div class="panehead row"><h2 class="caption">' +
    icon("AudioLines") +
    'Расшифровка</h2><span class="action">' +
    (filled
      ? tool("Trash2", "Очистить")
      : tool("FileText", "Загрузить пример")) +
    '</span></div><div class="body">' +
    (filled
      ? transcript
          .map(
            ([n, t]) =>
              '<div class="speech"><span class="speaker">' +
              n +
              "</span><p>" +
              t +
              "</p></div>",
          )
          .join("")
      : '<p class="ghost">Вставьте текст встречи сюда…</p><span class="insert">' +
        tool("ClipboardPaste", "Из буфера обмена") +
        "</span>") +
    '</div><div class="bottom"><div class="metric">' +
    (filled
      ? transcript.map(([n, t]) => n + ": " + t).join("\n\n").length
      : 0) +
    ' / 20 000</div><div class="notice">' +
    icon("ShieldCheck") +
    '<span>Текст передаётся внешней ИИ-модели. Не отправляйте конфиденциальные данные без разрешения. Clarity не сохраняет историю встреч.</span></div><div class="row controls"><span class="keys">Ctrl / ⌘ + Enter</span><span class="cta">' +
    icon("Sparkles") +
    'Анализировать</span></div></div></section><section class="result pane">' +
    (a ? "" : mesh("light")) +
    '<div class="panehead row"><h2 class="caption">' +
    icon("NotebookText") +
    result +
    "</h2>" +
    (filled
      ? '<div class="actions">' +
        tool("Copy", "Копировать всё") +
        tool("Download", "Markdown") +
        "</div>"
      : "") +
    "</div>" +
    body +
    "</section></div></main></body></html>"
  );
}
async function renderConcepts() {
  const browser = await chromium.launch();
  try {
    for (const [device, width, height] of [
      ["desktop", 1440, 900],
      ["mobile", 390, 844],
    ]) {
      const page = await browser.newPage({
        viewport: { width, height },
        offline: true,
        reducedMotion: "reduce",
      });
      for (const variant of process.argv.includes("--all") ? ["a", "b"] : ["b"])
        for (const filled of [false, true]) {
          await page.setContent(html(variant, filled));
          await page.evaluate(() => document.fonts.ready);
          if (
            await page.evaluate(
              () => document.documentElement.scrollWidth > innerWidth,
            )
          )
            throw Error("Horizontal overflow");
          const file =
            variant +
            "-" +
            (filled ? "result" : "empty") +
            "-" +
            device +
            ".png";
          await page.screenshot({
            path: path.join(__dirname, file),
            fullPage: true,
          });
          console.log(file);
        }
      await page.close();
    }
  } finally {
    await browser.close();
  }
}

module.exports = { html };
if (require.main === module) {
  renderConcepts().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
