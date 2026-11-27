// Serves game/ on localhost for playing Ember Strait from a checkout: `node serve.ts`, then open
// the address it prints. Standard library only; it reads files and nothing else.

import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const GAME = join(dirname(fileURLToPath(import.meta.url)), 'game');
const PORT = Number(process.env.PORT ?? 8080);

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
};

createServer((request, response) => {
  const asked = decodeURIComponent((request.url ?? '/').split('?')[0]);
  const path = normalize(join(GAME, asked === '/' ? 'index.html' : asked));
  // Never serve anything outside game/.
  if (path !== GAME && !path.startsWith(GAME + sep)) {
    response.writeHead(403).end('Forbidden');
    return;
  }
  if (!existsSync(path) || !statSync(path).isFile()) {
    response.writeHead(404).end('Not found');
    return;
  }
  response.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
  createReadStream(path).pipe(response);
}).listen(PORT, '127.0.0.1', () => {
  console.log(`Ember Strait is on the apron: open the game at port ${PORT} on localhost`);
});
