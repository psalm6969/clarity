/* eslint-disable @typescript-eslint/no-require-imports -- Standalone CommonJS design tooling. */
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { html } = require("./render.cjs");

async function backgroundContrast(page, boxes) {
  // Capture only the painted surfaces while retaining exact content layout.
  const shot = await page.screenshot({ fullPage: true });
  return page.evaluate(
    async ({ png, boxes }) => {
      const image = new Image();
      image.src = "data:image/png;base64," + png;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      context.drawImage(image, 0, 0);
      const pixels = context.getImageData(0, 0, image.width, image.height).data;
      const luminance = (rgb) =>
        rgb.reduce((sum, channel, index) => {
          const value = channel / 255;
          const linear =
            value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
          return sum + linear * [0.2126, 0.7152, 0.0722][index];
        }, 0);
      const foregrounds = [
        [192, 190, 200], // Light editor secondary text.
        [105, 99, 116], // Protocol muted task numbers and outline labels.
      ];
      return boxes.map((box, i) => {
        const foreground = luminance(foregrounds[i]);
        let minimum = Infinity;
        for (
          let y = Math.ceil(box.y) + 20;
          y < box.y + box.height - 20;
          y += 5
        ) {
          for (
            let x = Math.ceil(box.x) + 20;
            x < box.x + box.width - 20;
            x += 5
          ) {
            const offset = (y * image.width + x) * 4;
            const background = luminance([
              pixels[offset],
              pixels[offset + 1],
              pixels[offset + 2],
            ]);
            const ratio =
              (Math.max(foreground, background) + 0.05) /
              (Math.min(foreground, background) + 0.05);
            minimum = Math.min(minimum, ratio);
          }
        }
        return minimum;
      });
    },
    { png: shot.toString("base64"), boxes },
  );
}

async function verify() {
  const browser = await chromium.launch();
  try {
    const minimum = [Infinity, Infinity];
    let scenes = 0;
    for (const width of [320, 390, 768, 1440]) {
      const page = await browser.newPage({
        viewport: { width, height: width === 1440 ? 900 : 844 },
        offline: true,
        deviceScaleFactor: 1,
      });
      const requests = [];
      page.on("request", (request) => {
        if (/^https?:/.test(request.url())) requests.push(request.url());
      });
      for (const filled of [false, true]) {
        await page.emulateMedia({ reducedMotion: "no-preference" });
        await page.setContent(html("b", filled));
        await page.evaluate(() => document.fonts.ready);
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          true,
          "No horizontal overflow at " + width,
        );
        const before = await page
          .locator(".panehead, .body, .bottom, .resultbody, .empty")
          .evaluateAll((nodes) =>
            nodes.map((node) => node.getBoundingClientRect().toJSON()),
          );
        assert.equal(
          await page.locator(".mesh-gradient[aria-hidden='true']").count(),
          2,
        );
        assert.equal(await page.locator(".mesh-field").count(), 5);
        assert.equal(
          await page
            .locator(".mesh-gradient")
            .evaluateAll((nodes) =>
              nodes.every(
                (node) => getComputedStyle(node).pointerEvents === "none",
              ),
            ),
          true,
        );
        const boxes = await page
          .locator(".pane")
          .evaluateAll((nodes) =>
            nodes.map((node) => node.getBoundingClientRect().toJSON()),
          );
        const inset = width <= 760 ? 12 : 14;
        assert.equal(boxes[0].x, inset);
        assert.equal(width - boxes[1].right, inset);
        assert.equal(boxes[0].y - 53, inset);
        assert.ok(
          await page
            .locator(".pane")
            .evaluateAll((nodes) =>
              nodes.every(
                (node) => getComputedStyle(node).borderRadius === "20px",
              ),
            ),
        );
        if (width <= 760) {
          assert.equal(boxes[1].y - boxes[0].bottom, 10, "Mobile gap");
        } else {
          assert.equal(boxes[1].x - boxes[0].right, 10, "Desktop gap");
        }
        const disabledMesh = await page.addStyleTag({
          content: ".mesh-gradient { display: none !important; }",
        });
        const after = await page
          .locator(".panehead, .body, .bottom, .resultbody, .empty")
          .evaluateAll((nodes) =>
            nodes.map((node) => node.getBoundingClientRect().toJSON()),
          );
        assert.deepEqual(
          before,
          after,
          "Mesh does not change content geometry",
        );
        await disabledMesh.evaluate((node) => node.remove());

        const animationCount = await page
          .locator(".mesh-field")
          .evaluateAll(
            (nodes) => nodes.flatMap((node) => node.getAnimations()).length,
          );
        assert.equal(animationCount, 5);
        // Sample the whole visible color field at multiple points in the slow drift.
        const style = await page.addStyleTag({
          content:
            ".pane > :not(.mesh-gradient) { visibility: hidden !important; }",
        });
        let initialTransforms;
        for (const fraction of [0, 0.5, 1]) {
          const transforms = await page.locator(".mesh-field").evaluateAll(
            (nodes, fraction) =>
              nodes.map((node) => {
                const animation = node.getAnimations()[0];
                animation.pause();
                const timing = animation.effect.getTiming();
                animation.currentTime =
                  Number(timing.duration) * fraction - timing.delay;
                return getComputedStyle(node).transform;
              }),
            fraction,
          );
          if (fraction === 0) initialTransforms = transforms;
          if (fraction === 1)
            assert.notDeepEqual(
              transforms,
              initialTransforms,
              "Animation changes transforms",
            );
          const ratios = await backgroundContrast(page, boxes);
          ratios.forEach(
            (ratio, index) =>
              (minimum[index] = Math.min(minimum[index], ratio)),
          );
        }
        await style.evaluate((node) => node.remove());
        await page.emulateMedia({ reducedMotion: "reduce" });
        assert.equal(
          await page
            .locator(".mesh-field")
            .evaluateAll((nodes) =>
              nodes.every(
                (node) =>
                  node.getAnimations().length === 0 &&
                  getComputedStyle(node).transform === "none",
              ),
            ),
          true,
          "Reduced motion disables all fields",
        );
        assert.equal(requests.length, 0, "No external requests");
        scenes++;
        console.log(width + "px / " + (filled ? "result" : "empty") + ": PASS");
      }
      await page.close();
    }
    assert.ok(minimum[0] >= 4.5 && minimum[1] >= 4.5, "Contrast below 4.5:1");
    console.log(
      "Verified " +
        scenes +
        " scenes; minimum sampled contrast: editor " +
        minimum[0].toFixed(2) +
        ":1, protocol " +
        minimum[1].toFixed(2) +
        ":1.",
    );
  } finally {
    await browser.close();
  }
}

verify().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
