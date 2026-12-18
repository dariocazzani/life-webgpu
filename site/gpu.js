const tileSide = 16;
export const viewLength = 28;

async function loadShader(device, path) {
    const response = await fetch(path);
    if (!response.ok) {
        throw new Error(`Could not load ${path}.`);
    }
    const module = device.createShaderModule({ label: path, code: await response.text() });
    const info = await module.getCompilationInfo();
    const errors = info.messages.filter(message => message.type === "error");
    if (errors.length) {
        throw new Error(errors.map(error => `${path}:${error.lineNum} ${error.message}`).join("\n"));
    }
    return module;
}

export class LifeGPU {
    static async connect(canvas) {
        const adapter = await navigator.gpu?.requestAdapter({ powerPreference: "high-performance" });
        if (!adapter) {
            throw new Error("Open Life Lab in a WebGPU-enabled browser. The motion experiment works without WebGPU.");
        }
        const device = await adapter.requestDevice();
        const context = canvas.getContext("webgpu");
        if (!context) {
            throw new Error("Could not create a WebGPU canvas.");
        }

        const format = navigator.gpu.getPreferredCanvasFormat();
        context.configure({ device, format, alphaMode: "opaque" });
        const [compute, render] = await Promise.all([
            loadShader(device, "compute.wgsl"),
            loadShader(device, "render.wgsl"),
        ]);
        const [initialize, evolve, paint] = await Promise.all([
            device.createComputePipelineAsync({
                layout: "auto", compute: { module: compute, entryPoint: "initialize" },
            }),
            device.createComputePipelineAsync({
                layout: "auto", compute: { module: compute, entryPoint: "evolve" },
            }),
            device.createRenderPipelineAsync({
                layout: "auto",
                vertex: { module: render, entryPoint: "vertex" },
                fragment: { module: render, entryPoint: "fragment", targets: [{ format }] },
            }),
        ]);
        return new LifeGPU(device, context, initialize, evolve, paint);
    }

    constructor(device, context, initialize, evolve, paint) {
        this.device = device;
        this.context = context;
        this.initialize = initialize;
        this.evolve = evolve;
        this.paint = paint;
        this.view = device.createBuffer({
            size: viewLength * Float32Array.BYTES_PER_ELEMENT,
            usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
        });
    }

    async createBoard(width, height, seed, density, rules) {
        const { device } = this;
        const size = width * height * Int32Array.BYTES_PER_ELEMENT;
        if (size > Math.min(device.limits.maxStorageBufferBindingSize, device.limits.maxBufferSize)) {
            throw new Error("Those dimensions exceed this device’s board memory limit.");
        }

        device.pushErrorScope("out-of-memory");
        device.pushErrorScope("validation");
        let board;
        let errors;
        try {
            board = this.allocateBoard(width, height, size, seed, density, rules);
        } finally {
            errors = await Promise.all([device.popErrorScope(), device.popErrorScope()]);
        }
        if (errors.some(Boolean)) {
            this.destroyBoard(board);
            if (errors[1]) {
                throw new Error("The GPU ran out of memory while creating the board.");
            }
            throw new Error(errors[0].message);
        }
        return board;
    }

    allocateBoard(width, height, size, seed, density, rules) {
        const { device } = this;
        const buffers = Array.from({ length: 2 }, () => device.createBuffer({
            size, usage: GPUBufferUsage.STORAGE,
        }));
        const params = device.createBuffer({
            size: 24, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
        });
        const uniform = { binding: 0, resource: { buffer: params } };
        const input = buffer => ({ binding: 1, resource: { buffer } });
        const output = buffer => ({ binding: 2, resource: { buffer } });
        const init = device.createBindGroup({
            layout: this.initialize.getBindGroupLayout(0),
            entries: [uniform, output(buffers[0])],
        });
        const computeGroups = buffers.map((buffer, index) => device.createBindGroup({
            layout: this.evolve.getBindGroupLayout(0),
            entries: [uniform, input(buffer), output(buffers[1 - index])],
        }));
        const viewGroups = buffers.map(buffer => device.createBindGroup({
            layout: this.paint.getBindGroupLayout(0),
            entries: [{ binding: 0, resource: { buffer: this.view } }, input(buffer)],
        }));
        const board = {
            width, height, seed, density, buffers, params, computeGroups, viewGroups,
            groupsX: Math.ceil(width / tileSide), groupsY: Math.ceil(height / tileSide),
            index: 0, generation: 0,
        };
        this.setRules(board, rules);
        const encoder = device.createCommandEncoder();
        const pass = encoder.beginComputePass();
        pass.setPipeline(this.initialize);
        pass.setBindGroup(0, init);
        pass.dispatchWorkgroups(board.groupsX, board.groupsY);
        pass.end();
        device.queue.submit([encoder.finish()]);
        return board;
    }

    setRules(board, rules) {
        const settings = new Uint32Array([
            board.width, board.height, rules.birth, rules.survive, board.seed,
            Math.floor(board.density * 0x1000000 / 100),
        ]);
        this.device.queue.writeBuffer(board.params, 0, settings);
    }

    destroyBoard(board) {
        for (const buffer of board.buffers) {
            buffer.destroy();
        }
        board.params.destroy();
    }

    frame(board, steps, view) {
        const encoder = this.device.createCommandEncoder();
        for (let step = 0; step < steps; step++) {
            // Each dispatch reads the generation written by the preceding pass.
            const pass = encoder.beginComputePass();
            pass.setPipeline(this.evolve);
            pass.setBindGroup(0, board.computeGroups[board.index]);
            pass.dispatchWorkgroups(board.groupsX, board.groupsY);
            pass.end();
            board.index = 1 - board.index;
        }
        board.generation += steps;

        if (view) {
            this.device.queue.writeBuffer(this.view, 0, view);
            const pass = encoder.beginRenderPass({
                colorAttachments: [{
                    view: this.context.getCurrentTexture().createView(),
                    loadOp: "clear", storeOp: "store",
                    clearValue: { r: 0, g: 0, b: 0, a: 1 },
                }],
            });
            pass.setPipeline(this.paint);
            pass.setBindGroup(0, board.viewGroups[board.index]);
            pass.draw(3);
            pass.end();
        }
        this.device.queue.submit([encoder.finish()]);
        return this.device.queue.onSubmittedWorkDone();
    }
}
