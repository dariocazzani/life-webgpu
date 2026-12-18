import { advance } from "./reference.js";

export const width = 64;
export const height = 40;
export const transitions = 24;
const warmup = 48;

const pulsar = Array.from({ length: 13 }, (_, y) => (
    Array.from({ length: 13 }, (_, x) => {
        const bars = [0, 5, 7, 12];
        const ends = [2, 3, 4, 8, 9, 10];
        if ((bars.includes(x) && ends.includes(y)) || (bars.includes(y) && ends.includes(x))) {
            return "o";
        }
        return ".";
    }).join("")
));

export const examples = [
    { id: "block", label: "Block", kind: "Still life", origin: [30, 19], rows: ["oo", "oo"] },
    { id: "blinker", label: "Blinker", kind: "Oscillator", origin: [30, 19], rows: ["ooo"] },
    { id: "pulsar", label: "Pulsar", kind: "Oscillator", origin: [26, 14], rows: pulsar },
    { id: "glider", label: "Glider", kind: "Spaceship", origin: [12, 3], rows: [".o.", "..o", "ooo"] },
    { id: "lwss", label: "Lightweight spaceship", kind: "Spaceship", origin: [54, 18],
        rows: [".o..o", "o....", "o...o", "oooo."] },
];

export function clip({ origin: [left, top], rows }) {
    let board = new Int32Array(width * height);
    for (const [y, row] of rows.entries()) {
        for (const [x, cell] of [...row].entries()) {
            board[(top + y) * width + left + x] = Number(cell === "o");
        }
    }
    const frames = [];
    for (let generation = 0; generation <= warmup + transitions; generation++) {
        if (generation >= warmup) {
            frames.push(board);
        }
        if (generation < warmup + transitions) {
            board = advance(board, width, height);
        }
    }
    return frames;
}

export function intensity(age, fade) {
    if (age > 0) {
        return 1;
    }
    if (age < 0 && fade > 0) {
        return Math.max(0, 1 + age / fade);
    }
    return 0;
}

export function measure(frames, fade) {
    let binary = 0;
    let trails = 0;
    for (let f = 1; f < frames.length; f++) {
        const before = frames[f - 1];
        const after = frames[f];
        for (let index = 0; index < after.length; index++) {
            binary += Number((before[index] > 0) !== (after[index] > 0));
            trails += Math.abs(intensity(before[index], fade) - intensity(after[index], fade));
        }
    }
    return { binary: binary / (frames.length - 1), trails: trails / (frames.length - 1) };
}
