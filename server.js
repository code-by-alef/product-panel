import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';

const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/inventory.js', ['inventory.js', 'text/javascript; charset=utf-8']],
]);

function reply(response, status, payload) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(payload));
}

export function inventoryOrigin(value) {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(url.hostname) ||
      url.username || url.password || !['/', '/docs', '/docs/'].includes(url.pathname) || url.search || url.hash) {
    throw new Error('Informe o endereço local exibido pelo InventoryAPI.bat.');
  }
  return 'http://127.0.0.1:' + (url.port || '80');
}

async function forward(request, response, pathname, query) {
  const listing = request.method === 'GET' && pathname === '/api/products';
  const movement = request.method === 'POST' && /^\/api\/products\/[1-9]\d{0,15}\/movements$/.test(pathname);
  if (!listing && !movement) return reply(response, 404, { message: 'Operação indisponível no painel.' });

  let origin;
  try {
    origin = inventoryOrigin(request.headers['x-inventory-origin']);
  } catch {
    return reply(response, 400, { message: 'Informe o endereço local da API de Estoque.' });
  }
  let body;
  if (movement) {
    if (request.headers['content-type']?.split(';')[0] !== 'application/json') {
      return reply(response, 415, { message: 'Envie a movimentação em JSON.' });
    }
    const parts = [];
    let size = 0;
    for await (const part of request) {
      size += part.length;
      if (size > 4096) {
        return reply(response, 413, { message: 'Movimentação acima do tamanho permitido.' });
      }
      parts.push(part);
    }
    body = Buffer.concat(parts);
  }
  const cursor = query.get('cursor');
  if (listing && cursor !== null && !/^\d{1,16}$/.test(cursor)) {
    return reply(response, 400, { message: 'Página inválida.' });
  }
  const destination = origin + pathname.slice(4) + (listing ? '?limit=100' + (cursor ? '&cursor=' + cursor : '') : '');
  try {
    const upstream = await fetch(destination, {
      method: request.method, body, headers: body ? { 'Content-Type': 'application/json' } : {},
      redirect: 'error', signal: AbortSignal.timeout(7000),
    });
    return reply(response, upstream.status, await upstream.json());
  } catch {
    return reply(response, 502, {
      message: movement
        ? 'A API não confirmou o resultado. Atualize o saldo antes de tentar novamente.'
        : 'Não foi possível consultar a API. Confira o endereço e se ela está em execução.',
    });
  }
}

export function createPanelServer() {
  return createServer(async (request, response) => {
    const port = request.socket.localPort;
    const host = request.headers.host;
    const origin = request.headers.origin;
    if (![('127.0.0.1:' + port), ('localhost:' + port)].includes(host) ||
        (origin && origin !== 'http://' + host) || request.headers['sec-fetch-site'] === 'cross-site') {
      return reply(response, 403, { message: 'Abra o painel pelo endereço local do lançador.' });
    }
    try {
      const url = new URL(request.url, 'http://127.0.0.1');
      const asset = assets.get(url.pathname);
      if (url.pathname.startsWith('/api/')) return await forward(request, response, url.pathname, url.searchParams);
      if (request.method !== 'GET' || !asset) return reply(response, 404, { message: 'Página não encontrada.' });
      const content = await readFile(new URL('./public/' + asset[0], import.meta.url));
      response.writeHead(200, {
        'Content-Type': asset[1], 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'; form-action 'self'",
      });
      response.end(content);
    } catch {
      if (!response.headersSent) reply(response, 500, { message: 'Falha ao executar a operação.' });
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = createPanelServer();
  server.listen(0, '127.0.0.1', async () => {
    const address = 'http://127.0.0.1:' + server.address().port;
    if (process.argv.includes('--check')) {
      try {
        const page = await fetch(address, { signal: AbortSignal.timeout(5000) });
        if (!page.ok || !(await page.text()).includes('Painel de Produtos')) throw new Error('Página inválida.');
        console.log('Painel de Produtos: verificação aprovada.');
      } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
      } finally {
        server.close();
      }
      return;
    }
    console.log('Painel de Produtos: ' + address + ' (Ctrl+C para encerrar)');
    if (process.platform === 'win32' && !process.argv.includes('--no-browser')) {
      const browser = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', address], {
        detached: true, windowsHide: true, stdio: 'ignore',
      });
      browser.on('error', () => console.log('Abra o endereço exibido no navegador.'));
      browser.unref();
    }
  });
}
