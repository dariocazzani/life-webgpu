import { createServer } from "node:http";
import { readFile } from "node:fs/promises";

const port = Number(process.argv[2] ?? 4173);
const site = new URL("./site/", import.meta.url);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("Port must be a whole number from 1 to 65535.");
}
const files = new Map([
    ["/", ["index.html", "text/html"]],
    ["/test", ["test.html", "text/html"]],
    ["/test.html", ["test.html", "text/html"]],
    ["/motion.html", ["motion.html", "text/html"]],
    ["/research.html", ["research.html", "text/html"]],
    ["/motion-view.js", ["motion-view.js", "text/javascript"]],
    ["/motion.js", ["motion.js", "text/javascript"]],
    ["/reference.js", ["reference.js", "text/javascript"]],
    ["/style.css", ["style.css", "text/css"]],
    ["/app.js", ["app.js", "text/javascript"]],
    ["/gpu.js", ["gpu.js", "text/javascript"]],
    ["/compute.wgsl", ["compute.wgsl", "text/plain"]],
    ["/render.wgsl", ["render.wgsl", "text/plain"]],
]);

createServer(async (request, response) => {
    const path = request.url.split("?")[0];
    const file = files.get(path);
    if (!file) {
        response.writeHead(404).end("Not found");
        return;
    }
    try {
        const [name, type] = file;
        const body = await readFile(new URL(name, site));
        response.writeHead(200, {
            "Content-Type": `${type}; charset=utf-8`,
            "Cache-Control": "no-store",
        }).end(body);
    } catch (error) {
        console.error(error);
        response.writeHead(500).end("Could not read app file");
    }
}).listen(port, "127.0.0.1", () => {
    console.log(`Life Lab ready at http://localhost:${port}`);
});
