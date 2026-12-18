import assert from "node:assert/strict";
import { test } from "node:test";
import { clip, examples, height, measure, width } from "../site/motion.js";

test("known patterns retain their expected contrast and motion", () => {
    const expected = {
        block: { period: 1, dx: 0, dy: 0, contrast: 0 },
        blinker: { period: 2, dx: 0, dy: 0, contrast: 4 / 15 },
        pulsar: { period: 3, dx: 0, dy: 0, contrast: 176 / 45 },
        glider: { period: 4, dx: 1, dy: 1, contrast: 2 + 4 / 15 },
        lwss: { period: 4, dx: -2, dy: 0, contrast: 5 + 13 / 15 },
    };

    for (const pattern of examples) {
        const { period, dx, dy, contrast } = expected[pattern.id];
        const frames = clip(pattern);
        const initial = frames[0];
        const later = frames[period];
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const shifted = ((y + dy + height) % height) * width + ((x + dx + width) % width);
                assert.equal(initial[y * width + x] > 0, later[shifted] > 0, pattern.label);
            }
        }

        const baseline = measure(frames, 0);
        assert.equal(baseline.trails, baseline.binary);
        assert.ok(Math.abs(measure(frames, 15).trails - contrast) < 1e-9, pattern.label);
    }
});
