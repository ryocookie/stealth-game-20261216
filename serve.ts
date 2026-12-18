// Local play server: `node serve.ts` serves game/ at http://localhost:8080
// so the heist can be played and screenshot scenes checked in a browser.
// Query strings (?shot=cover and friends) pass through to the page untouched.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const gameRoot = join(fileURLToPath(new URL('.', import.meta.url)), 'game');
const contentTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

createServer(async (req, res) => {
  const requested = (req.url ?? '/').split('?')[0] ?? '/';
  const rel = normalize(requested === '/' ? '/index.html' : requested).replace(/^(\.\.[/\\])+/, '');
  try {
    const body = await readFile(join(gameRoot, rel));
    res.writeHead(200, { 'Content-Type': contentTypes[extname(rel)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('not found');
  }
}).listen(8080, () => console.log('Moonlit Museum Heist v3 at http://localhost:8080'));
