import { expect, test } from "@playwright/test";

test.describe("Vault AI Chat Assistant", () => {
  test("opens from the floating launcher, toggles settings, and closes on Escape", async ({
    page,
  }) => {
    await page.goto("/");

    const fab = page.getByRole("button", { name: /Toggle Vault AI Chat Assistant/i });
    await expect(fab).toBeVisible();
    await fab.click();

    const dialog = page.getByRole("dialog", { name: "Vault Assistant" });
    await expect(dialog).toBeVisible();

    await dialog.getByRole("button", { name: "Assistant settings" }).click();
    await expect(dialog.getByLabel("Provider")).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("summarizes sample vault with KPI card and switches tabs via mocked Ollama tool calls", async ({
    page,
  }) => {
    let turn = 0;
    await page.route("http://127.0.0.1:11434/api/chat", async (route) => {
      turn++;
      if (turn === 1) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            message: {
              content: "",
              tool_calls: [
                { function: { name: "get_vault_summary", arguments: {} } },
                { function: { name: "navigate_tab", arguments: { tab: "lint" } } },
              ],
            },
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          message: {
            content: "Here is your vault summary, and I opened the Lint tab.",
            tool_calls: [],
          },
        }),
      });
    });

    await page.goto("/");
    await page.getByRole("button", { name: "Try the sample vault" }).click();
    await expect(page.locator("#vault-workspace")).toBeVisible();

    await page.keyboard.press("Alt+a");
    const dialog = page.getByRole("dialog", { name: "Vault Assistant" });
    await expect(dialog).toBeVisible();

    await dialog.getByRole("button", { name: "Summarize my vault health" }).click();
    await expect(dialog.getByText("Vault Health Overview")).toBeVisible();
    await expect(
      dialog.getByText("Here is your vault summary, and I opened the Lint tab."),
    ).toBeVisible();
    await expect(page.locator("#workspace-section-review")).toHaveAttribute("aria-current", "page");
  });
});
