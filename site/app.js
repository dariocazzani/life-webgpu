import { LifeGPU, viewLength } from "./gpu.js";

const byId = id => document.getElementById(id);
const number = new Intl.NumberFormat();
const canvas = byId("board");
const form = byId("board-form");
const boardInputs = ["width", "height", "seed", "density"].map(byId);
const status = byId("status");
const speed = byId("speed");
const rule = byId("rule");
const preset = byId("preset");
const play = byId("play");
const step = byId("step");
const restart = byId("restart");
const benchmark = byId("benchmark");
const benchmarkResult = byId("benchmark-result");
const batchSize = 8;
const palette = ["newborn", "mature", "trail", "background"].map(byId);
const fadeInputs = ["live-duration", "trail-duration", "live-curve", "trail-curve"].map(byId);
const view = new Float32Array(viewLength);

let gpu;
let board;
let rules = { birth: 1 << 3, survive: (1 << 2) | (1 << 3) };
let targetRate = speed.valueAsNumber;
let running = false;
let pending = false;
let benchmarking = false;
let restarting = false;
let failed = false;
let dirty = true;
let queuedSteps = 0;
let debt = 0;
let lastTick;
let sampleStart;
let sampleSteps = 0;
let sampleFrames = 0;
let camera;
let drag;

function updateControls() {
    const locked = !board || benchmarking || restarting || failed;
    play.disabled = locked;
    step.disabled = locked;
    restart.disabled = locked;
    benchmark.disabled = locked;
    play.textContent = "Start";
    if (running) {
        play.textContent = "Pause";
    }
    if (failed) {
        return;
    }
    if (benchmarking || restarting) {
        status.dataset.state = "working";
        status.textContent = "Preparing board";
        if (benchmarking) {
            status.textContent = "Benchmarking";
        }
    } else if (running) {
        status.dataset.state = "running";
        status.textContent = "Running";
    } else {
        status.dataset.state = "paused";
        status.textContent = "Paused";
    }
}

function showFailure(error) {
    failed = true;
    running = false;
    status.dataset.state = "error";
    status.textContent = "WebGPU unavailable";
    const message = byId("error");
    message.textContent = error.message;
    message.hidden = false;
    updateControls();
}

function resetCamera() {
    camera = { x: board.width / 2, y: board.height / 2, zoom: 1 };
    dirty = true;
}

function updateAppearance() {
    if (fadeInputs.some(input => !input.validity.valid)) {
        return;
    }
    view.set(fadeInputs.map(input => Number(input.value)), 8);
    for (const [index, input] of palette.entries()) {
        const rgb = Number.parseInt(input.value.slice(1), 16);
        view.set([(rgb >> 16) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255, 1], 12 + index * 4);
    }
    dirty = true;
}

function applyRule() {
    const match = /^B([0-8]*)\/S([0-8]*)$/i.exec(rule.value.trim());
    rule.setAttribute("aria-invalid", String(!match));
    byId("rule-error").hidden = Boolean(match);
    if (!match) {
        preset.value = "custom";
        return;
    }
    const canonical = counts => [...new Set(counts)].sort().join("");
    const mask = counts => [...counts].reduce((bits, count) => bits | (1 << Number(count)), 0);
    const normalized = `B${canonical(match[1])}/S${canonical(match[2])}`;
    preset.value = "custom";
    if (Array.from(preset.options).some(option => option.value === normalized)) {
        preset.value = normalized;
    }
    rules = { birth: mask(match[1]), survive: mask(match[2]) };
    if (board && !failed) {
        gpu.setRules(board, rules);
    }
}

async function restartBoard(setup) {
    const startRules = rules;
    const next = await gpu.createBoard(...setup, startRules);
    if (failed) {
        gpu.destroyBoard(next);
        return;
    }
    if (rules !== startRules) {
        gpu.setRules(next, rules);
    }
    if (board) {
        const sizeChanged = board.width !== next.width || board.height !== next.height;
        gpu.destroyBoard(board);
        board = next;
        if (sizeChanged) {
            resetCamera();
        }
    } else {
        board = next;
        resetCamera();
    }
    debt = 0;
    queuedSteps = 0;
    sampleStart = undefined;
    sampleSteps = 0;
    sampleFrames = 0;
    dirty = true;
    byId("board-size").textContent = `${number.format(board.width)} × ${number.format(board.height)}`;
    byId("generation").value = "0";
}

function fitScale(width, height) {
    return Math.min(width / board.width, height / board.height);
}

function updateView() {
    const limit = gpu.device.limits.maxTextureDimension2D;
    const width = Math.min(limit, Math.max(1, Math.round(canvas.clientWidth * devicePixelRatio)));
    const height = Math.min(limit, Math.max(1, Math.round(canvas.clientHeight * devicePixelRatio)));
    if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
    }

    view.set([board.width, board.height, width, height], 0);
    view.set([camera.x, camera.y, fitScale(width, height) * camera.zoom, 0], 4);
}

function tick(now) {
    if (failed) {
        return;
    }
    requestAnimationFrame(tick);
    const elapsed = Math.min(now - (lastTick ?? now), 100);
    lastTick = now;
    sampleStart ??= now;
    if (running && !restarting) {
        debt = Math.min(debt + elapsed * targetRate / 1000, batchSize);
    }
    if (!pending && !benchmarking && !restarting) {
        let steps = Math.min(queuedSteps, batchSize);
        if (running) {
            steps = Math.floor(debt);
        }
        if (steps || dirty) {
            if (running) {
                debt -= steps;
            } else {
                queuedSteps -= steps;
            }
            updateView();
            dirty = false;
            pending = true;
            const submittedBoard = board;
            void gpu.frame(submittedBoard, steps, view).then(() => {
                pending = false;
                if (board === submittedBoard) {
                    sampleFrames++;
                    sampleSteps += steps;
                    byId("generation").value = number.format(board.generation);
                }
            }).catch(showFailure);
        }
    }
    if (now - sampleStart >= 750) {
        const seconds = (now - sampleStart) / 1000;
        byId("ups").value = (sampleSteps / seconds).toFixed(1);
        byId("fps").value = (sampleFrames / seconds).toFixed(1);
        sampleSteps = 0;
        sampleFrames = 0;
        sampleStart = now;
    }
}

function zoom(factor, x = 0, y = 0) {
    if (!board) {
        return;
    }
    const scale = fitScale(canvas.clientWidth, canvas.clientHeight);
    if (scale <= 0) {
        return;
    }
    const next = Math.max(1, Math.min(camera.zoom * factor, Math.max(1, 64 / scale)));
    const offset = (1 / camera.zoom - 1 / next) / scale;
    camera.x = Math.max(0, Math.min(board.width, camera.x + x * offset));
    camera.y = Math.max(0, Math.min(board.height, camera.y + y * offset));
    camera.zoom = next;
    if (next === 1) {
        resetCamera();
    }
    dirty = true;
}

async function runBenchmark() {
    const resume = running;
    running = false;
    benchmarking = true;
    updateControls();
    benchmarkResult.value = "Measuring GPU throughput…";
    let scratch;
    try {
        const { width, height, seed, density } = board;
        scratch = await gpu.createBoard(width, height, seed, density, rules);
        await gpu.frame(scratch, batchSize);
        let generations = 0;
        const start = performance.now();
        let elapsed;
        do {
            await gpu.frame(scratch, batchSize);
            generations += batchSize;
            elapsed = performance.now() - start;
            if (failed) {
                return;
            }
        } while (elapsed < 1200);
        const rate = number.format(Math.round(generations * 1000 / elapsed));
        benchmarkResult.value = `${rate} gen/s on ${number.format(width)} × ${number.format(height)} (compute only)`;
    } catch (error) {
        benchmarkResult.value = error.message;
    } finally {
        if (scratch) {
            gpu.destroyBoard(scratch);
        }
        benchmarking = false;
        debt = 0;
        running = resume && !failed;
        updateControls();
    }
}

new ResizeObserver(() => { dirty = true; }).observe(canvas);
for (const input of [...palette, ...fadeInputs]) {
    input.addEventListener("input", updateAppearance);
}
speed.addEventListener("input", () => {
    if (speed.validity.valid && speed.value !== "") {
        targetRate = speed.valueAsNumber;
    }
});
rule.addEventListener("input", applyRule);
preset.addEventListener("change", () => {
    if (preset.value !== "custom") {
        rule.value = preset.value;
        applyRule();
    } else {
        rule.focus();
    }
});
play.addEventListener("click", () => {
    running = !running;
    debt = 0;
    queuedSteps = 0;
    updateControls();
});
step.addEventListener("click", () => {
    running = false;
    debt = 0;
    queuedSteps++;
    updateControls();
});
form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!board || failed || benchmarking || restarting) {
        return;
    }
    const message = byId("board-error");
    message.hidden = true;
    restarting = true;
    updateControls();
    try {
        await restartBoard(boardInputs.map(input => input.valueAsNumber));
        benchmarkResult.value = "";
    } catch (error) {
        message.textContent = error.message;
        message.hidden = false;
    } finally {
        restarting = false;
        updateControls();
    }
});
benchmark.addEventListener("click", runBenchmark);
byId("fit").addEventListener("click", () => {
    if (board) {
        resetCamera();
    }
});
byId("zoom-in").addEventListener("click", () => zoom(1.5));
byId("zoom-out").addEventListener("click", () => zoom(1 / 1.5));
canvas.addEventListener("wheel", event => {
    if (!board) {
        return;
    }
    event.preventDefault();
    const box = canvas.getBoundingClientRect();
    zoom(Math.exp(-Math.max(-240, Math.min(240, event.deltaY)) / 320),
        event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2);
}, { passive: false });
canvas.addEventListener("pointerdown", event => {
    if (!board || camera.zoom <= 1 || event.button !== 0) {
        return;
    }
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add("dragging");
});
canvas.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId) {
        return;
    }
    const scale = fitScale(canvas.clientWidth, canvas.clientHeight) * camera.zoom;
    camera.x = Math.max(0, Math.min(board.width, camera.x - (event.clientX - drag.x) / scale));
    camera.y = Math.max(0, Math.min(board.height, camera.y - (event.clientY - drag.y) / scale));
    drag.x = event.clientX;
    drag.y = event.clientY;
    dirty = true;
});
canvas.addEventListener("lostpointercapture", () => {
    drag = undefined;
    canvas.classList.remove("dragging");
});

try {
    gpu = await LifeGPU.connect(canvas);
    void gpu.device.lost.then(info => showFailure(new Error(info.message || "The GPU connection was lost. Reload to reconnect.")));
    gpu.device.addEventListener("uncapturederror", event => showFailure(event.error));
    updateAppearance();
    await restartBoard(boardInputs.map(input => Number(input.defaultValue)));
    updateControls();
    requestAnimationFrame(tick);
} catch (error) {
    showFailure(error);
}
