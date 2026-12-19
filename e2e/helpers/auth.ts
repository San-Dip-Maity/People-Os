import { Page, expect } from "@playwright/test";

export async function loginAsAdmin(page: Page) {
  const email = process.env.E2E_ADMIN_EMAIL;
  const password = process.env.E2E_ADMIN_PASSWORD;

  if (!email || !password) {
    throw new Error(
      "E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD must be set in environment to run authenticated E2E tests."
    );
  }

  await page.goto("/login");
  await page.getByLabel(/Work Email Address/i).fill(email);
  await page.getByLabel(/^Password$/i).fill(password);
  await page.getByRole("button", { name: /Sign In to Dashboard/i }).click();
  await page.waitForURL("**/dashboard", { timeout: 15000 });
  await expect(
    page.getByRole("heading", { name: /Operations Command Center/i })
  ).toBeVisible();
}
