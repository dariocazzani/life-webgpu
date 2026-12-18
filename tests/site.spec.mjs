import { expect, test } from "@playwright/test";

test("the motion experiment shows synchronized clips and updates the measurements", async ({ page }) => {
    await page.goto("/motion.html");
    const glider = page.getByRole("row", { name: /Glider/ });
    await expect(glider).toContainText("56.7%");
    await page.getByLabel("Trail length").fill("0");
    await expect(glider).toContainText("100.0%");
    await page.getByRole("button", { name: "Play" }).click();
    await expect(page.locator("#frame-number")).toHaveText("24 / 24");
    await expect(page.getByRole("button", { name: "Play" })).toBeEnabled();
    await page.getByRole("combobox", { name: "Pattern", exact: true }).selectOption({ label: "Blinker · Oscillator" });
    await expect(page.locator("#frame-number")).toHaveText("0 / 24");
    await page.getByRole("link", { name: "Research note and method" }).click();
    await expect(page.getByRole("heading", { name: "Death trails and motion in Conway’s Life" })).toBeVisible();
});

test("the compute shader matches the CPU reference", async ({ page }) => {
    await page.goto("/test.html");
    await expect(page.getByRole("status")).toHaveText(
        "PASS: GPU generations match the CPU reference for three rule sets, wrapping, and signed ages.",
    );
});

test("the simulator steps, applies rules, and preserves a board after a rejected restart", async ({ page }) => {
    await page.goto("/");
    const step = page.getByRole("button", { name: "Step", exact: true });
    const restart = page.getByRole("button", { name: "Restart", exact: true });
    const birthRule = page.getByLabel("Birth / survival");
    await expect(page.locator("#status")).toHaveText(/^(Paused|WebGPU unavailable)$/);
    const error = page.locator("#error");
    if (await error.isVisible()) {
        throw new Error(await error.textContent());
    }
    await expect(step).toBeEnabled();
    await page.getByLabel("Columns").fill("32");
    await page.getByLabel("Rows").fill("21");
    await restart.click();
    await expect(page.locator("#board-size")).toHaveText("32 × 21");

    await page.getByLabel("Preset").selectOption("B36/S23");
    await expect(birthRule).toHaveValue("B36/S23");
    await birthRule.fill("B9/S23");
    await expect(birthRule).toHaveAttribute("aria-invalid", "true");
    await birthRule.fill("B3/S23");
    await expect(birthRule).toHaveAttribute("aria-invalid", "false");
    await step.click();
    await expect(page.locator("#generation")).toHaveText("1");

    await page.getByLabel("Columns").fill("8192");
    await page.getByLabel("Rows").fill("8192");
    await restart.click();
    await expect(page.locator("#board-error")).toContainText("exceed this device’s board memory limit");
    await expect(page.locator("#board-size")).toHaveText("32 × 21");
    await step.click();
    await expect(page.locator("#generation")).toHaveText("2");
});
