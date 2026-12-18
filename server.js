import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { normalizeUsage } from './usage.js';

const source = JSON.parse(await readFile(new URL('./service-usage.json', import.meta.url), 'utf8'));
const payload = JSON.stringify(normalizeUsage(source));
const publicFiles = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/metrics.js', ['metrics.js', 'text/javascript; charset=utf-8']],
]);

createServer(async (request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname;
  if (!['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }

  if (path === '/api/usage') {
    response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    response.end(request.method === 'HEAD' ? undefined : payload);
    return;
  }

  const file = publicFiles.get(path);
  if (file) {
    const [name, type] = file;
    try {
      const body = await readFile(new URL(`./public/${name}`, import.meta.url));
      response.writeHead(200, { 'Content-Type': type });
      response.end(request.method === 'HEAD' ? undefined : body);
      return;
    } catch (error) {
      if (error.code !== 'ENOENT') {
        console.error(error);
        response.writeHead(500).end();
        return;
      }
    }
  }

  response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  response.end(request.method === 'HEAD' ? undefined : 'Not found');
}).listen(Number(process.env.PORT ?? 3000), () => {
  console.log(`Usage dashboard listening on http://localhost:${process.env.PORT ?? 3000}`);
});
