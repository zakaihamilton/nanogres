import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const config = JSON.parse(readFileSync("ui-preview.config.json", "utf8")) as {
  baseURL: string;
  screens: { name: string; path: string; readySelector: string }[];
};

// References are generated and checked in the pinned Linux Playwright image.
test.skip(
  process.platform !== "linux" || process.env.RUN_UI_VISUAL !== "1",
  "Visual references are checked in the pinned Linux image.",
);

for (const screen of config.screens) {
  test(`UI preview ${screen.name}`, async ({ page, context }) => {
    const origin = new URL(config.baseURL).origin;
    await context.route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== origin || url.pathname.startsWith("/api/") || !["GET", "HEAD"].includes(request.method())) {
        await route.abort();
      } else {
        await route.continue();
      }
    });
    const response = await page.goto(screen.path);
    expect(response?.ok()).toBeTruthy();
    await expect(page.locator(screen.readySelector).first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
    await expect(page).toHaveScreenshot(`${screen.name}.png`, {
      animations: "disabled",
      caret: "hide",
    });
  });
}
