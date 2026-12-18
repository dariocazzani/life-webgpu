import { defineConfig } from "@playwright/test";

const port = 4180;
const baseURL = `http://127.0.0.1:${port}`;
const args = [];
if (process.platform === "linux") {
    // Use the same software Vulkan backend for WebGPU compute and canvas rendering.
    args.push(
        "--enable-unsafe-webgpu",
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
        "--use-vulkan=swiftshader",
        "--enable-features=Vulkan",
    );
}

export default defineConfig({
    testDir: "tests",
    testMatch: "**/*.spec.mjs",
    workers: 1,
    timeout: 45_000,
    expect: { timeout: 15_000 },
    use: {
        baseURL,
        browserName: "chromium",
        channel: "chromium",
        launchOptions: {
            args,
            executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
        },
    },
    webServer: { command: `node server.mjs ${port}`, url: baseURL },
});
