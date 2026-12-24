import { expect, test } from "./fixtures/app";

// Nav labels never wrap (they used to, and collided), so at the narrowest
// desktop width the row has to fit with every link showing and search open.
test("the desktop nav fits at 1024px with the holiday link and search open", async ({ page, api }) => {
  api.set("GET /api/sanity/holiday", { enabled: true });
  await page.setViewportSize({ width: 1024, height: 600 });
  await page.goto("/faq");
  await expect(page.getByRole("link", { name: "Holiday" }).first()).toBeVisible();

  await page.getByRole("button", { name: "Search" }).last().click();
  const search = page.getByPlaceholder("Search dresses...");
  await expect(search).toBeVisible();
  // Let the width transition finish before measuring.
  // Open below xl is w-32 (128px).
  await expect.poll(async () => (await search.boundingBox())?.width ?? 0).toBeGreaterThan(120);
  await page.waitForTimeout(400);

  const holiday = await page.getByRole("link", { name: "Holiday" }).first().boundingBox();
  const input = await search.boundingBox();
  expect(holiday!.x + holiday!.width).toBeLessThan(input!.x);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1024);
});
