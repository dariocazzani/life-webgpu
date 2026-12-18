import { clip, examples, height, intensity, measure, transitions, width } from "./motion.js";

const byId = id => document.getElementById(id);
const selector = byId("pattern");
const fadeInput = byId("fade");
const frameInput = byId("frame");
const animate = byId("animate");
const views = [byId("binary"), byId("trails")].map(canvas => {
    canvas.width = width;
    canvas.height = height;
    return canvas.getContext("2d");
});
const clips = examples.map(clip);
let playback;
let fade = fadeInput.valueAsNumber;

for (const [index, example] of examples.entries()) {
    selector.add(new Option(`${example.label} · ${example.kind}`, index));
}
selector.value = "3";

function render() {
    const index = frameInput.valueAsNumber;
    const board = clips[selector.selectedIndex][index];
    byId("frame-number").value = `${index} / ${transitions}`;
    for (const [mode, view] of views.entries()) {
        view.fillStyle = "#101815";
        view.fillRect(0, 0, width, height);
        for (const [cell, age] of board.entries()) {
            const brightness = intensity(age, mode * fade);
            if (brightness > 0) {
                view.fillStyle = `rgb(89 231 139 / ${brightness})`;
                view.fillRect(cell % width, Math.floor(cell / width), 1, 1);
            }
        }
    }
}

function showMeasurements() {
    const rows = examples.map((example, index) => {
        const row = document.createElement("tr");
        const values = measure(clips[index], fade);
        let retained = "—";
        if (values.binary > 0) {
            retained = `${(100 * values.trails / values.binary).toFixed(1)}%`;
        }
        const name = document.createElement("th");
        name.scope = "row";
        name.textContent = example.label;
        row.append(name);
        for (const value of [values.binary.toFixed(2), values.trails.toFixed(2), retained]) {
            row.insertCell().textContent = value;
        }
        return row;
    });
    byId("measurements").replaceChildren(...rows);
}

function pause() {
    clearInterval(playback);
    playback = undefined;
    animate.textContent = "Play";
}

animate.addEventListener("click", () => {
    if (playback !== undefined) {
        pause();
        return;
    }
    if (frameInput.valueAsNumber === transitions) {
        frameInput.valueAsNumber = 0;
        render();
    }
    animate.textContent = "Pause";
    playback = setInterval(() => {
        frameInput.valueAsNumber++;
        render();
        if (frameInput.valueAsNumber === transitions) {
            pause();
        }
    }, 125);
});

selector.addEventListener("change", () => {
    pause();
    frameInput.valueAsNumber = 0;
    render();
});
frameInput.addEventListener("input", () => {
    pause();
    render();
});
fadeInput.addEventListener("input", () => {
    if (fadeInput.validity.valid) {
        fade = fadeInput.valueAsNumber;
        showMeasurements();
        render();
    }
});

showMeasurements();
render();
