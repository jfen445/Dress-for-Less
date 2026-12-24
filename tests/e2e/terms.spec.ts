import { expect, test } from "./fixtures/app";

// T&Cs is a dropdown: rental and sale terms are separate documents.
test("the T&Cs menu opens either set of terms", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/faq");

  const nav = page.locator("header");
  await nav.getByRole("button", { name: "T&Cs" }).click();
  await nav.getByRole("link", { name: "Sale T&Cs" }).click();
  await expect(page).toHaveURL(/\/policies\/sale$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Dress for Less Sale Terms & Conditions");
  // Choosing one closes the menu.
  await expect(nav.getByRole("link", { name: "Rental T&Cs" })).toHaveCount(0);

  await nav.getByRole("button", { name: "T&Cs" }).click();
  await nav.getByRole("link", { name: "Rental T&Cs" }).click();
  await expect(page).toHaveURL(/\/policies$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Dress for Less Terms & Conditions");
});

test("the mobile menu lists both sets of terms", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/faq");
  await page.getByRole("button", { name: "Open menu", exact: true }).click();

  await expect(page.getByRole("link", { name: "Rental T&Cs" })).toHaveAttribute("href", "/policies");
  await expect(page.getByRole("link", { name: "Sale T&Cs" })).toHaveAttribute("href", "/policies/sale");
});
