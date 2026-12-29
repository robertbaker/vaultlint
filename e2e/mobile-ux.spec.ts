import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 320, height: 640 }, reducedMotion: "reduce" });

test("item editing remains usable with a narrow viewport and keyboard", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try the sample vault" }).click();

  const add = page.getByRole("button", { name: "Add Item" }).first();
  await add.click();
  const dialog = page.getByRole("dialog", { name: "Add Vault Item" });
  await expect(dialog).toBeVisible();
  const name = dialog.getByRole("textbox", { name: "Name", exact: true });
  await expect(name).toBeFocused();

  await dialog.getByRole("button", { name: "Add Item" }).click();
  await expect(dialog.getByText("Name is required.")).toBeVisible();
  await expect(name).toHaveAttribute("aria-invalid", "true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(add).toBeFocused();
});
