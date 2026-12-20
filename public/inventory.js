const maxStock = 2147483647;
const seed = [
  { id: 1, sku: 'CAD-001', name: 'Caderno pautado', stock: 42, minimum_stock: 10 },
  { id: 2, sku: 'CAN-001', name: 'Caneta azul', stock: 9, minimum_stock: 10 },
  { id: 3, sku: 'LAP-001', name: 'Lápis grafite', stock: 24, minimum_stock: 12 },
  { id: 4, sku: 'BOR-001', name: 'Borracha branca', stock: 0, minimum_stock: 8 },
  { id: 5, sku: 'EST-001', name: 'Estojo de tecido', stock: 7, minimum_stock: 5 },
  { id: 6, sku: 'MAR-002', name: 'Marcador pastel', stock: 10, minimum_stock: 10 },
];

function key(value) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

export function filterProducts(products, term, lowOnly) {
  const search = key(term.trim());
  return products.filter(product =>
    (!lowOnly || product.stock < product.minimum_stock) &&
    (key(product.name).includes(search) || key(product.sku).includes(search)));
}

export function makeOperation(type, amount, reason) {
  const number = Number(amount);
  const message = reason.trim();
  if (!['entry', 'exit', 'adjustment'].includes(type)) throw new Error('Selecione uma operação.');
  if (!/^\d+$/.test(amount) || !Number.isSafeInteger(number) || number > maxStock ||
      (type !== 'adjustment' && number === 0)) throw new Error('Informe uma quantidade inteira válida.');
  if (!message || message.length > 300) throw new Error('Informe um motivo com até 300 caracteres.');
  return { type, [type === 'adjustment' ? 'counted_stock' : 'quantity']: number, reason: message };
}

export function createDemo() {
  let products = seed.map(product => ({ ...product }));
  return {
    async list() { return products; },
    async move(id, operation) {
      const product = products.find(item => item.id === id);
      if (!product) throw new Error('Produto não encontrado.');
      const stock = operation.type === 'adjustment' ? operation.counted_stock
        : product.stock + (operation.type === 'entry' ? operation.quantity : -operation.quantity);
      if (stock < 0) throw new Error('Saldo insuficiente. Há ' + product.stock + ' unidades disponíveis.');
      if (stock > maxStock) throw new Error('A movimentação ultrapassa o limite de saldo.');
      const updated = { ...product, stock };
      products = products.map(item => item.id === id ? updated : item);
      return { product: updated, message: stock === product.stock
        ? 'O saldo já confere com a contagem.' : 'Movimentação registrada na demonstração.' };
    },
  };
}

export function createConnection(origin, base = '') {
  function validProduct(item) {
    return item && Number.isSafeInteger(item.id) && typeof item.sku === 'string' && typeof item.name === 'string' &&
      Number.isInteger(item.stock) && Number.isInteger(item.minimum_stock);
  }
  async function request(path, operation) {
    const headers = { 'X-Inventory-Origin': origin };
    if (operation) headers['Content-Type'] = 'application/json';
    let response, data;
    try {
      response = await fetch(base + '/api' + path, {
        method: operation ? 'POST' : 'GET', headers, body: operation ? JSON.stringify(operation) : undefined,
      });
      data = await response.json();
    } catch {
      const error = new Error(operation ? 'Resultado não confirmado. Feche esta janela e atualize o estoque antes de tentar novamente.'
        : 'Não foi possível consultar o estoque.');
      error.needsRefresh = Boolean(operation);
      throw error;
    }
    if (!response.ok) {
      const error = new Error(data.detail?.message || data.message || 'A API recusou a operação.');
      error.needsRefresh = Boolean(operation && response.status >= 500);
      throw error;
    }
    return data;
  }
  return {
    async list() {
      const items = [];
      let cursor = 0;
      do {
        const page = await request('/products?cursor=' + cursor);
        if (!Array.isArray(page.items) || !page.items.every(validProduct) ||
            (page.next_cursor !== null && (!Number.isSafeInteger(page.next_cursor) || page.next_cursor <= cursor))) {
          throw new Error('O endereço não retornou uma lista válida da API de Estoque.');
        }
        items.push(...page.items);
        cursor = page.next_cursor;
      } while (cursor !== null);
      return items;
    },
    async move(id, operation) {
      const result = await request('/products/' + id + '/movements', operation);
      if (!validProduct(result.product)) {
        const error = new Error('A API não retornou um saldo válido. Atualize antes de tentar novamente.');
        error.needsRefresh = true;
        throw error;
      }
      return result;
    },
  };
}
