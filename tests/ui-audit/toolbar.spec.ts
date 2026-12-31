import { expect, test } from "@playwright/test";

test("selected preview labels remain readable on narrow screens", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/ui-preview");

  const scenario = page.getByRole("combobox", { name: "Preview scenario" });
  await scenario.click();
  await page.getByRole("option", { name: "Long database and organization names" }).click();
  await expect(scenario).toContainText("Long database and organization names");

  const screen = page.getByRole("combobox", { name: "Preview screen" });
  await screen.click();
  await page.getByRole("option", { name: "Restore retained backup" }).click();
  await expect(screen).toContainText("Restore retained backup");

  for (const control of [screen, scenario]) {
    const dimensions = await control.evaluate((button) => {
      const label = button.querySelector(".pf-select-current-value > span");
      if (!label) throw new Error("Selected label is missing");
      const range = document.createRange();
      range.selectNodeContents(label);
      const bounds = button.getBoundingClientRect();
      return {
        labelWidth: label.clientWidth,
        labelScrollWidth: label.scrollWidth,
        buttonWidth: button.clientWidth,
        buttonScrollWidth: button.scrollWidth,
        textFits: [...range.getClientRects()].every(
          (rect) =>
            rect.left >= bounds.left &&
            rect.right <= bounds.right &&
            rect.top >= bounds.top &&
            rect.bottom <= bounds.bottom,
        ),
      };
    });
    expect(dimensions.labelScrollWidth).toBeLessThanOrEqual(dimensions.labelWidth + 1);
    expect(dimensions.buttonScrollWidth).toBeLessThanOrEqual(dimensions.buttonWidth + 1);
    expect(dimensions.textFits).toBe(true);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});
