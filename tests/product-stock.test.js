const test = require('node:test');
const assert = require('node:assert/strict');
const { validateCart, adjustProductStock } = require('../netlify/functions/_pricing.js');

// Minimal Supabase stand-in: product_stock_overrides rows + a recording rpc().
function makeSupabase(stockRows = []) {
  const rpcCalls = [];
  return {
    rpcCalls,
    from(table) {
      const rows = table === 'product_stock_overrides' ? stockRows : [];
      return {
        select() { return this; },
        in(col, ids) {
          this._filtered = rows.filter(r => ids.includes(r[col] ?? r.id));
          return this;
        },
        then(resolve) { resolve({ data: this._filtered || [], error: null }); },
      };
    },
    async rpc(name, args) {
      rpcCalls.push({ name, ...args });
      return { data: 0, error: null };
    },
  };
}

const speedlink = (quantity) => ({ id: 'svk-speedlink', name: 'SVK SpeedLink', quantity });

test('allows buying up to the quantity left', async () => {
  const sb = makeSupabase([{ product_id: 'svk-speedlink', status: 'available', stock_quantity: 5 }]);
  const { items, subtotal } = await validateCart([speedlink(5)], sb);
  assert.equal(items[0].quantity, 5);
  assert.equal(subtotal, 825);
});

test('refuses more than the quantity left', async () => {
  const sb = makeSupabase([{ product_id: 'svk-speedlink', status: 'available', stock_quantity: 2 }]);
  await assert.rejects(validateCart([speedlink(3)], sb), /Only 2 of "SVK SpeedLink" left/);
});

test('counts the same product across cart lines', async () => {
  const sb = makeSupabase([{ product_id: 'svk-speedlink', status: 'available', stock_quantity: 3 }]);
  await assert.rejects(validateCart([speedlink(2), speedlink(2)], sb), /Only 3/);
});

test('refuses a product at zero or marked out of stock', async () => {
  const zero = makeSupabase([{ product_id: 'svk-speedlink', status: 'available', stock_quantity: 0 }]);
  await assert.rejects(validateCart([speedlink(1)], zero), /sold out/);
  const marked = makeSupabase([{ product_id: 'svk-speedlink', status: 'out_of_stock', stock_quantity: null }]);
  await assert.rejects(validateCart([speedlink(1)], marked), /sold out/);
});

test('products with no quantity set are not limited', async () => {
  const sb = makeSupabase([{ product_id: 'svk-speedlink', status: 'available', stock_quantity: null }]);
  const { items } = await validateCart([speedlink(50)], sb);
  assert.equal(items[0].quantity, 50);
});

test('products not opted in to stock counting are never limited or counted', async () => {
  const sb = makeSupabase([{ product_id: 'sequoia-alternator-adapter', status: 'available', stock_quantity: 0 }]);
  const { items } = await validateCart([{ id: 'sequoia-alternator-adapter', name: 'Adapter', quantity: 3 }], sb);
  assert.equal(items[0].quantity, 3);
  await adjustProductStock(sb, [{ id: 'sequoia-alternator-adapter', quantity: 3, isUsedPart: false }], -1);
  assert.deepEqual(sb.rpcCalls, []);
});

test('a paid order counts stock down; a cancelled order puts it back', async () => {
  const sb = makeSupabase();
  const orderItems = [
    { id: 'svk-speedlink', quantity: 2, isUsedPart: false },
    { id: 'svk-speedlink', quantity: 1, isUsedPart: false },
    { id: 'some-used-part', quantity: 1, isUsedPart: true },
  ];
  await adjustProductStock(sb, orderItems, -1);
  await adjustProductStock(sb, orderItems, +1);
  assert.deepEqual(sb.rpcCalls, [
    { name: 'adjust_product_stock', p_product_id: 'svk-speedlink', p_delta: -3 },
    { name: 'adjust_product_stock', p_product_id: 'svk-speedlink', p_delta: 3 },
  ]);
});
