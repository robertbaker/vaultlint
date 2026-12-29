import { expect, test } from "@playwright/test";

for (const viewport of [
  { width: 320, height: 740 },
  { width: 1280, height: 860 },
]) {
  test(`the app link is available from documentation at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/guides/getting-started/");
    const appLink = page.getByRole("link", { name: "Open Web App" });
    await expect(appLink).toBeVisible();
    await expect(appLink).toHaveAttribute("href", "/app/");
    const bounds = await appLink.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(viewport.width);
  });
}

test("header responds to gradual scrolling and keyboard focus", async ({ page }) => {
  await page.goto("/");
  const header = page.locator("header.header");
  await page.evaluate(async () => {
    for (let i = 0; i < 60; i++) {
      window.scrollBy(0, 3);
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    }
  });
  await expect(header).toHaveClass(/is-scroll-hidden/);
  await page.evaluate(async () => {
    for (let i = 0; i < 8; i++) {
      window.scrollBy(0, -2);
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    }
  });
  await expect(header).not.toHaveClass(/is-scroll-hidden/);
  await page.evaluate(() => window.scrollBy(0, 100));
  await expect(header).toHaveClass(/is-scroll-hidden/);
  await header.getByRole("link", { name: "Open Web App" }).focus();
  await expect(header).not.toHaveClass(/is-scroll-hidden/);
});

test("FAQ answers can be opened and closed with the keyboard", async ({ page }) => {
  await page.goto("/");
  const question = page.getByText("What does the breach check send?");
  const details = question.locator("..");
  await question.focus();
  await page.keyboard.press("Enter");
  await expect(details).toHaveAttribute("open", "");
  await page.keyboard.press("Space");
  await expect(details).not.toHaveAttribute("open", "");
});
