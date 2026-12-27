import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, extname } from 'node:path';
export async function startPreview() {
    const root = fileURLToPath(new URL('../dist/', import.meta.url));
    const types = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff': 'font/woff', '.woff2': 'font/woff2', '.html': 'text/html' };
    const server = createServer(async (req, res) => {
        let file = resolve(root, '.' + new URL(req.url, 'http://localhost').pathname);
        if (file !== resolve(root) && !file.startsWith(root)) {
            res.writeHead(403).end();
            return;
        }
        if (!extname(file))
            file = resolve(root, 'index.html');
        try {
            const data = await readFile(file);
            res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' });
            res.end(data);
        }
        catch {
            res.writeHead(404).end();
        }
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    return { server, url: 'http://127.0.0.1:' + server.address().port };
}
