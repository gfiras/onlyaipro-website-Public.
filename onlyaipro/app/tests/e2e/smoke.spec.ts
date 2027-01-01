import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("homepage exposes discovery and legal navigation", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Less searching/i })).toBeVisible();
  await expect(page.getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/privacy?locale=en");
  await expect(page.getByRole("link", { name: "Terms" })).toHaveAttribute("href", "/terms?locale=en");
});

test("primary information pages render", async ({ page }) => {
  for (const [path, heading] of [
    ["/about", /Independent AI discovery/i],
    ["/guides", /Practical guides/i],
    ["/privacy", /Privacy notice/i],
    ["/terms", /Terms of use/i],
    ["/editorial-policy", /Editorial and verification policy/i]
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: heading }).first()).toBeVisible();
  }
});

test("comparison and admin routes render without runtime errors", async ({ page }) => {
  await page.goto("/compare");
  await expect(page.getByRole("heading", { name: /Compare AI tools/i })).toBeVisible();
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: /Catalog administration/i })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Administrator sign in/i })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});

test("homepage has no critical or serious axe violations", async ({ page }) => {
  await page.goto("/");
  const results = await new AxeBuilder({ page }).analyze();
  const blocking = results.violations.filter((violation) =>
    violation.impact === "critical" || violation.impact === "serious"
  );
  expect(blocking, JSON.stringify(blocking, null, 2)).toEqual([]);
});

test("Arabic locale switches document language and direction", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Language" }).selectOption("ar");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
});


test("Solution Studio explains the customer-first intake and privacy boundary", async ({ page }) => {
  await page.goto("/solutions");
  await expect(page.getByRole("heading", { name: /Start with the outcome you need/i })).toBeVisible();
  await expect(page.getByText(/Privacy note: do not enter real patient records/i)).toBeVisible();
  await expect(page.getByText(/does not yet generate a final quote/i)).toBeVisible();
});


test("Solution Studio keeps Arabic and French page language and direction explicit", async ({ page }) => {
  await page.goto("/solutions?locale=ar");
  const main = page.locator("main.solution-page");
  await expect(main).toHaveAttribute("lang", "ar");
  await expect(main).toHaveAttribute("dir", "rtl");
  await expect(main.getByRole("heading", { level: 1 })).toContainText("ابدأ بالنتيجة");

  await page.getByRole("combobox", { name: "اللغة" }).selectOption("fr");
  await expect(main).toHaveAttribute("lang", "fr");
  await expect(main).toHaveAttribute("dir", "ltr");
  await expect(main.getByRole("heading", { level: 1 })).toContainText("Commencez par le résultat");
});

test("AI processing consent is not requested before customer authentication", async ({ page }) => {
  await page.goto("/solutions");
  await expect(page.getByRole("heading", { name: /Sign in or create an account/i })).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(0);
});
