import { createConnection, createDemo, filterProducts, makeOperation } from './inventory.js';

const get = id => document.getElementById(id);
const number = new Intl.NumberFormat('pt-BR');
const dialog = get('movement');
const demo = createDemo();
let inventory = demo;
let products = [];
let selected;
let busy = false;
let needsRefresh = false;

function note(element, message = '', error = false) {
  element.textContent = message;
  element.hidden = !message;
  element.classList.toggle('error', error);
}

function render() {
  get('product-count').textContent = number.format(products.length);
  get('stock-total').textContent = number.format(products.reduce((total, item) => total + item.stock, 0));
  get('low-count').textContent = number.format(products.filter(item => item.stock < item.minimum_stock).length);
  const visible = filterProducts(products, get('search').value, get('low-only').checked);
  get('rows').replaceChildren(...visible.map(product => {
    const row = document.createElement('tr');
    const title = row.insertCell();
    const name = document.createElement('strong');
    name.textContent = product.name;
    const sku = document.createElement('small');
    sku.textContent = product.sku;
    title.append(name, sku);
    row.insertCell().textContent = number.format(product.stock);
    row.insertCell().textContent = number.format(product.minimum_stock);
    const badge = document.createElement('span');
    const low = product.stock < product.minimum_stock;
    badge.className = 'badge' + (low ? ' low' : '');
    badge.textContent = low ? 'Abaixo do mínimo' : 'No mínimo ou acima';
    row.insertCell().append(badge);
    const button = document.createElement('button');
    button.className = 'button light small';
    button.type = 'button';
    button.textContent = 'Movimentar';
    button.setAttribute('aria-label', 'Movimentar ' + product.name + ' (' + product.sku + ')');
    button.disabled = busy || needsRefresh;
    button.addEventListener('click', () => showMovement(product));
    row.insertCell().append(button);
    return row;
  }));
  get('results').textContent = visible.length
    ? 'Mostrando ' + number.format(visible.length) + ' de ' + number.format(products.length) + ' produtos'
    : 'Nenhum produto encontrado.';
  get('refresh').disabled = busy;
  get('demo').disabled = busy;
  get('connect').querySelector('button').disabled = busy;
}

function showMovement(product) {
  selected = product;
  get('record').reset();
  get('save').disabled = false;
  get('selected-product').textContent = product.name + ' · ' + product.sku + ' · Saldo ' + number.format(product.stock);
  updateAmount();
  note(get('move-error'));
  dialog.showModal();
}

function updateAmount() {
  const adjustment = get('type').value === 'adjustment';
  get('amount-label').textContent = adjustment ? 'Quantidade contada' : 'Quantidade';
  get('amount').min = adjustment ? 0 : 1;
}

async function load(source, message = '') {
  if (busy) return;
  busy = true;
  render();
  try {
    products = await source.list();
    inventory = source;
    needsRefresh = false;
    get('mode').textContent = source === demo ? 'Modo demonstração' : 'API conectada';
    get('source').textContent = source === demo ? 'Dados fictícios da papelaria' : 'Dados da API de Estoque · Projeto 05';
    note(get('notice'), message);
    return true;
  } catch (error) {
    note(get('notice'), error.message, true);
    return false;
  } finally {
    busy = false;
    render();
  }
}

get('settings').addEventListener('click', () => {
  get('connection').hidden = !get('connection').hidden;
  get('settings').setAttribute('aria-expanded', String(!get('connection').hidden));
});
get('connect').addEventListener('submit', async event => {
  event.preventDefault();
  await load(createConnection(get('origin').value.trim()), 'API de Estoque conectada.');
});
get('demo').addEventListener('click', () => load(demo, 'Modo demonstração ativo.'));
get('refresh').addEventListener('click', () => load(inventory, 'Estoque atualizado.'));
get('search').addEventListener('input', render);
get('low-only').addEventListener('change', render);
get('type').addEventListener('change', updateAmount);
get('cancel').addEventListener('click', () => { if (!busy) dialog.close(); });
dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
get('record').addEventListener('submit', async event => {
  event.preventDefault();
  if (busy || needsRefresh) return;
  let operation;
  try {
    operation = makeOperation(get('type').value, get('amount').value, get('reason').value);
  } catch (error) {
    note(get('move-error'), error.message, true);
    return;
  }
  busy = true;
  get('save').disabled = true;
  get('cancel').disabled = true;
  note(get('move-error'));
  try {
    const result = await inventory.move(selected.id, operation);
    products = products.map(product => product.id === selected.id ? result.product : product);
    dialog.close();
    note(get('notice'), result.message + ' Saldo de ' + result.product.name + ': ' + number.format(result.product.stock) + '.');
  } catch (error) {
    note(get('move-error'), error.message, true);
    needsRefresh = Boolean(error.needsRefresh);
  } finally {
    busy = false;
    get('save').disabled = needsRefresh;
    get('cancel').disabled = false;
    render();
  }
});
load(demo);
