# Life Lab

[![Checks and Pages](https://github.com/dariocazzani/life-webgpu/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/dariocazzani/life-webgpu/actions/workflows/checks.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-275e3a)](LICENSE)

**[Open the simulator](https://dariocazzani.github.io/life-webgpu/)** · **[Compare motion and fading](https://dariocazzani.github.io/life-webgpu/motion.html)** · **[Read the research note](https://dariocazzani.github.io/life-webgpu/research.html)**

## TL;DR

Run Conway’s Game of Life on a **3000 × 3000** wraparound board in your
browser. Change the rules, colors, and fade curves as it runs. The companion
experiment asks why an oscillator can look stationary while a glider still
looks alive. On our isolated clips, a 15-generation death trail retained
**6.7%** of the blinker’s frame-to-frame brightness change and **56.7%** of the
glider’s.

## Simulator

| Control | Behavior |
| --- | --- |
| Start, Pause, Step | Run continuously or advance exactly one generation. |
| Restart | Apply the current dimensions, seed, and starting density. The same settings reproduce the same initial board. |
| Rules | Choose a preset or enter B/S notation. `B36/S23` births on three or six neighbors and survives on two or three. Edits take effect on the next generation. |
| Color and fading | Adjust the live-cell age ramp and death trail independently. A zero duration disables the corresponding fade. |
| Pan and zoom | Drag a zoomed board to pan. Scroll or use the zoom buttons, then choose Fit to reset the camera. |
| Performance | Set a target generation rate. The display reports completed generations per second and rendered FPS separately. Playback batches up to eight generations per animation frame. |

Starting density is the probability that a cell starts alive. The benchmark
runs compute batches on a separate board with the same setup and leaves the
displayed board intact.

The shaders keep cell state on the GPU. Each compute workgroup loads a tile
and its one-cell border, applies the rule, and writes to the other state
buffer. The render shader reads the current state directly. Two 32-bit state
buffers take about **69 MiB** at the default size.

## Motion experiment

The two views replay the same 24 transitions for five canonical patterns.
Every live cell has unit brightness. A cell that died $a$ generations ago has
brightness $\max(0, 1-a/F)$ for a fade length $F>0$. With $F=0$, the view is
binary. For brightness $I_F$ at site $x$ and generation $t$, we measure mean
absolute change

$$
D_F = \frac{1}{T}\sum_{t=1}^{T}\sum_x
      \left|I_F(x,t)-I_F(x,t-1)\right|.
$$

| Pattern | Binary $D_0$ | Faded $D_{15}$ | Retained |
| --- | ---: | ---: | ---: |
| Block | 0.00 | 0.00 | — |
| Blinker | 4.00 | 0.27 | 6.7% |
| Pulsar | 42.67 | 3.91 | 9.2% |
| Glider | 4.00 | 2.27 | 56.7% |
| Lightweight spaceship | 11.00 | 5.87 | 53.3% |

A dead spell of length $g$ contributes $2\min(g/F,1)$ when the same site comes
back to life. This gives stationary oscillators a $1/F$ decay once the fade
outlasts their longest dead spell. An isolated spaceship on the infinite grid
keeps reaching new sites and retains a positive contrast floor. The
[research note](site/research.html) gives the derivation, the finite-board
caveat, and a proposed observer study. Brightness change is a measurable proxy.
The pilot contains no observer data.

## Run locally

With Node.js 24 or later, run:

```sh
npm start
```

Open [localhost:4173](http://localhost:4173) in a WebGPU-enabled browser.
Pass a different port with `npm start -- 4180`. The motion experiment also
works without WebGPU. The site has no runtime dependencies or build step.

## Checks and deployment

```sh
npm ci
npm test
npx playwright install chromium
npm run test:browser
```

The numerical test checks the five patterns and reproduces the table.
Browser tests exercise the motion controls, compare the WGSL kernel with a
CPU reference, and check rules, playback, and rejected restarts in the
simulator. CI publishes `site/` to GitHub Pages after the checks pass on
`main`.

## License

[MIT](LICENSE).
