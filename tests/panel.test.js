import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { createPanelServer, inventoryOrigin } from '../server.js';
import { createConnection, createDemo, filterProducts, makeOperation } from '../public/inventory.js';

async function listen(server, t) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  return 'http://127.0.0.1:' + server.address().port;
}

test('demo filters by name, SKU, and strictly below the minimum', async () => {
  const products = await createDemo().list();
  assert.deepEqual(filterProducts(products, 'lapis', false).map(item => item.sku), ['LAP-001']);
  assert.deepEqual(filterProducts(products, 'CAN-', true).map(item => item.stock), [9]);
  assert.deepEqual(filterProducts(products, 'marcador', true), []);
});

test('demo applies all three operations in isolation and preserves balance after a refusal', async () => {
  const demo = createDemo();
  assert.equal((await demo.move(2, makeOperation('entry', '5', 'Recebimento'))).product.stock, 14);
  assert.equal((await demo.move(2, makeOperation('exit', '4', 'Venda'))).product.stock, 10);
  await assert.rejects(demo.move(2, makeOperation('exit', '11', 'Venda')), /insuficiente/);
  assert.equal((await demo.list()).find(item => item.id === 2).stock, 10);
  assert.equal((await demo.move(2, makeOperation('adjustment', '0', 'Contagem'))).product.stock, 0);
  assert.equal((await createDemo().list()).find(item => item.id === 2).stock, 9);
  assert.throws(() => makeOperation('entry', '0', 'Recebimento'), /quantidade/);
  assert.throws(() => makeOperation('adjustment', '2', ' '), /motivo/);
});

test('the bridge accepts only local API addresses and known routes', async t => {
  assert.equal(inventoryOrigin('http://localhost:8123/docs'), 'http://127.0.0.1:8123');
  for (const address of ['https://127.0.0.1:8123', 'http://example.com:8123', 'http://user@localhost:8123', 'http://localhost:8123/products']) {
    assert.throws(() => inventoryOrigin(address));
  }
  const panel = await listen(createPanelServer(), t);
  assert.equal((await fetch(panel)).status, 200);
  assert.equal((await fetch(panel + '/api/health')).status, 404);
  assert.equal((await fetch(panel + '/api/products', { headers: { Origin: 'http://example.com' } })).status, 403);
});

test('the bridge follows product pagination and preserves API rejections', async t => {
  const origin = await listen(createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json');
    if (req.method === 'POST') {
      res.writeHead(409);
      return res.end(JSON.stringify({ detail: { message: 'Saldo insuficiente.' } }));
    }
    const second = req.url.includes('cursor=1');
    res.end(JSON.stringify({
      items: [{ id: second ? 2 : 1, sku: second ? 'CAN' : 'CAD', name: 'Produto', stock: 9, minimum_stock: 10 }],
      next_cursor: second ? null : 1,
    }));
  }), t);
  const panel = await listen(createPanelServer(), t);
  const stock = createConnection(origin, panel);
  assert.deepEqual((await stock.list()).map(item => item.sku), ['CAD', 'CAN']);
  await assert.rejects(stock.move(2, makeOperation('exit', '10', 'Venda')), /Saldo insuficiente/);
});

test('Project 05 confirms movements and stores the history', { skip: !process.env.INVENTORY_PROJECT || !process.env.INVENTORY_PYTHON }, async t => {
  const script = `
import socket, sys, tempfile, threading
from pathlib import Path
import uvicorn
from inventory_api.app import create_app

with tempfile.TemporaryDirectory(prefix="product-panel-test-") as folder, socket.socket() as listener:
    listener.bind(("127.0.0.1", 0))
    port = listener.getsockname()[1]
    app = create_app(Path(folder) / "demo.sqlite3", seed_demo=True)
    server = uvicorn.Server(uvicorn.Config(app, log_level="warning"))
    def stop_on_eof():
        sys.stdin.read()
        server.should_exit = True
    threading.Thread(target=stop_on_eof, daemon=True).start()
    print(f"http://127.0.0.1:{port}", flush=True)
    server.run(sockets=[listener])
`;
  const process05 = spawn(process.env.INVENTORY_PYTHON, ['-B', '-c', script], {
    cwd: process.env.INVENTORY_PROJECT, windowsHide: true,
  });
  t.after(async () => {
    if (process05.exitCode !== null) return;
    const exited = once(process05, 'exit');
    process05.stdin.end();
    await Promise.race([exited, delay(3000, undefined, { ref: false })]);
    if (process05.exitCode === null) process05.kill();
  });
  let output = '';
  process05.stdout.on('data', data => { output += data; });
  process05.stderr.on('data', data => { output += data; });
  let origin;
  for (let attempt = 0; attempt < 100 && !origin; attempt++) {
    origin = output.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
    if (!origin) await delay(75);
  }
  assert.ok(origin, output);
  const panel = await listen(createPanelServer(), t);
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      if ((await fetch(origin + '/health')).ok) break;
    } catch {}
    await delay(50);
  }
  const stock = createConnection(origin, panel);
  assert.equal((await stock.list()).find(item => item.id === 2).stock, 9);
  assert.equal((await stock.move(2, makeOperation('entry', '5', 'Entrega do fornecedor'))).product.stock, 14);
  assert.equal((await stock.move(2, makeOperation('exit', '3', 'Venda'))).product.stock, 11);
  assert.equal((await stock.move(2, makeOperation('adjustment', '8', 'Contagem física'))).product.stock, 8);
  await assert.rejects(stock.move(2, makeOperation('exit', '9', 'Venda')), /Saldo insuficiente/);
  const history = await (await fetch(origin + '/products/2/movements')).json();
  assert.deepEqual(history.items.slice(0, 3).map(move => [move.type, move.new_stock, move.reason]), [
    ['adjustment', 8, 'Contagem física'], ['exit', 11, 'Venda'], ['entry', 14, 'Entrega do fornecedor'],
  ]);
});
