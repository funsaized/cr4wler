import http from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
const host = '127.0.0.1';
export function serverOrigin(server) {
  return `http://${host}:${server.address().port}`;
}
// Test scenes share the local server and stay out of the shipped build.
export async function serve(port = 0) {
  const dist = resolve('dist');
  const fixtures = resolve(import.meta.dirname, '../tests/fixtures');
  const scenes = new Set(await readdir(fixtures));
  const server = http.createServer(async (req, res) => {
    const name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const root = scenes.has(name.slice(1)) ? fixtures : dist;
    const file = resolve(root, '.' + (name === '/' ? '/playground.html' : name));
    if (!file.startsWith(root + '/')) {
      res.writeHead(403).end();
      return;
    }
    try {
      const bytes = await readFile(file);
      res.writeHead(200, {
        'Content-Type':
          {
            '.html': 'text/html',
            '.js': 'text/javascript',
            '.css': 'text/css',
            '.png': 'image/png',
            '.svg': 'image/svg+xml',
          }[extname(file)] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      res.end(bytes);
    } catch {
      res.writeHead(404).end('Not found');
    }
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => resolve(server));
  });
}
if (process.argv[1]?.endsWith('/serve.mjs')) {
  const server = await serve(4173);
  console.log('Cr4wler playground →', serverOrigin(server));
}
