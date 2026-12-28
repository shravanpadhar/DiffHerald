import { expect, test } from "@playwright/test";

test("open an example, open a receipt and switch channel", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Posts about your code, with receipts.");
  await page.getByRole("link", { name: /Tokenlens/ }).first().click();
  await expect(page).toHaveURL(/example-tokenlens/);
  await page.getByRole("button", { name: /^Receipt 1, commit/ }).click();
  await expect(page.getByText("optimized trainer x21.1 faster than naive", { exact: false }).locator("visible=true").first()).toBeVisible();
  const close = page.getByRole("button", { name: "Close receipt" });
  if (await close.isVisible()) { await page.keyboard.press("Escape"); await expect(close).toBeHidden(); }
  await page.getByRole("tab", { name: "LinkedIn" }).click();
  await expect(page.getByRole("tabpanel")).toContainText("Real data was the untidy part");
});

test("score hooks, or say that nothing is measured yet", async ({ page }) => {
  await page.goto("/hooks");
  const notYet = page.getByText("Not measured yet").first();
  if (await notYet.isVisible()) return;
  await page.getByLabel("Opening 1").fill("I cut our CI from 14 minutes to 3 with one cache key");
  await page.getByRole("button", { name: "Compare openings" }).click();
  await expect(page.getByText(/Hook signal: \d+/).first()).toBeVisible();
});

for (const path of ["/", "/runs/example-exorank", "/hooks", "/evals", "/about", "/desk/login"])
  test(`no sideways scroll on ${path}`, async ({ page }) => {
    await page.goto(path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
