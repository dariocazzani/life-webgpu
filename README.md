# Life Lab

Run `node server.mjs` in this directory and open <http://localhost:4173> in a
WebGPU-capable browser. An optional port can be passed as the first argument.
The app runs locally and has no package dependencies.

Choose Start to run the default 3000 × 3000 toroidal board. Pause freezes the
current generation, Step advances one generation, and Restart applies the board
setup while preserving the current playback mode. The same dimensions, seed,
and density reproduce the starting board. Density is the probability that a
cell starts alive.

Birth and survival rules use B/S notation. For example, B36/S23 births on three
or six neighbors and survives on two or three. Valid rule edits apply to the
next generation. Color, curve, and duration changes apply immediately, even
while paused. A zero duration disables the corresponding fade.

Drag the zoomed board to pan. Scroll or use the zoom buttons to zoom, and use
Fit to reset the view.

Target rate sets generations per second. Rendered FPS measures completed canvas
draws, and Simulated / sec measures completed generations during playback.
Benchmark runs a separate instance of the current board configuration and
reports compute throughput without rendering. It preserves the active board.

Open <http://localhost:4173/test.html> to compare the compute shader against a CPU
reference on a small board with wraparound and multiple rules.

The [motion experiment](motion.html) compares binary and faded views of five
isolated patterns. The [research note](research.html) defines the measurement,
derives the contrast scaling, and describes a follow-up observer experiment.
Run `node --test motion.test.mjs` to reproduce the numerical checks.

The site is static and uses relative paths. To deploy to GitHub Pages, publish
the root of the default branch. The `.nojekyll` file serves the site and its
shaders directly. The Node server is for local use.

The compute shader uses two GPU buffers and a shared tile with a one-cell
border. The render shader reads the resulting cell ages directly and applies
the active palette. A 3000 × 3000 board uses about 69 MiB for its two state
buffers, with additional memory for the canvas and any benchmark in progress.
