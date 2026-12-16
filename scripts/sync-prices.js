#!/usr/bin/env node
/*
 * Keeps harness card prices in sync with the price calculators.
 *
 * The calculator on each harness page (its `BASE_PRICE`) is the single
 * source of truth. This script copies that number into every other place a
 * harness price is stored:
 *   - data/products-data.js and data/products.json  ("fromPrice", and
 *     "price" for harnesses that can be added to the cart directly)
 *   - netlify/functions/_pricing.js                 (what checkout charges)
 *   - static product cards in *.html                ("From $X" label)
 *
 *   npm run sync-prices          update everything
 *   npm run sync-prices -- --check   report drift and exit 1, change nothing
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const CHECK = process.argv.includes('--check');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const changes = [];

function write(file, before, after) {
  if (before === after) return;
  changes.push(file);
  if (!CHECK) fs.writeFileSync(path.join(ROOT, file), after);
}

const money = n => '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// 1. Base price of every calculator page referenced by a product.
const dataSrc = read('data/products-data.js');
// products-data.js is a plain script (with comments), so evaluate it the way the browser does.
const products = new Function(dataSrc + '\nreturn SVK_PRODUCTS_DATA;')().products;
const basePrice = {}; // product id -> calculator base price
for (const p of products) {
  if (!/harness/i.test(p.name)) continue; // harnesses only; connectors/repairs have their own fixed prices
  if (!p.page || !/\.html$/.test(p.page) || !fs.existsSync(path.join(ROOT, p.page))) continue;
  const m = read(p.page).match(/\bBASE_PRICE\s*=\s*(\d+(?:\.\d+)?)/);
  if (m) basePrice[p.id] = Number(m[1]);
}

// 2. Product data files: rewrite only the price lines inside each harness entry,
//    so the files' formatting stays exactly as it is.
function syncDataFile(file) {
  const before = read(file);
  let after = before;
  for (const [id, base] of Object.entries(basePrice)) {
    const start = after.indexOf(`"id": "${id}"`);
    if (start < 0) continue;
    const end = after.indexOf('\n    }', start);
    let block = after.slice(start, end);
    const priceM = block.match(/"price": *([\d.]+),/);
    if (priceM && Number(priceM[1]) > 0) block = block.replace(priceM[0], `"price": ${base},`);
    if (/"fromPrice": *[\d.]+,/.test(block)) block = block.replace(/"fromPrice": *[\d.]+,/, `"fromPrice": ${base},`);
    else if (priceM) {
      const indent = (block.match(/\n( *)"price"/) || [, '      '])[1];
      block = block.replace(/("price": *[\d.]+,)/, `$1\n${indent}"fromPrice": ${base},`);
    }
    after = after.slice(0, start) + block + after.slice(end);
  }
  write(file, before, after);
}
syncDataFile('data/products-data.js');
if (fs.existsSync(path.join(ROOT, 'data/products.json'))) syncDataFile('data/products.json');

// 3. Checkout prices: only harnesses that are already sold directly.
{
  const file = 'netlify/functions/_pricing.js';
  const before = read(file);
  let after = before;
  for (const [id, base] of Object.entries(basePrice)) {
    after = after.replace(new RegExp(`('${id}':\\s*)\\d+(?:\\.\\d+)?(,)`), (m, a, b, off) =>
      // the first occurrence is PRODUCT_PRICES; later ones (weights) are left alone
      off === after.indexOf(`'${id}'`) ? `${a}${base}${b}` : m);
  }
  write(file, before, after);
}

// 4. Static product cards baked into HTML pages. A card is matched by its
//    data-product-id, or else by the calculator page its title links to.
const pageBase = {}; // calculator page -> base price
for (const f of fs.readdirSync(ROOT).filter(f => f.endsWith('.html'))) {
  const m = read(f).match(/\bBASE_PRICE\s*=\s*(\d+(?:\.\d+)?)/);
  if (m && /harness|supra|sc300/i.test(f)) pageBase[f] = Number(m[1]);
}
for (const file of fs.readdirSync(ROOT).filter(f => f.endsWith('.html'))) {
  const before = read(file);
  if (!before.includes('product-card-price')) continue;
  const after = before.replace(
    /<div class="product-card[^"]*"[^>]*>[\s\S]*?<span class="product-card-price">[^<]*<\/span>/g,
    card => {
      const idM = card.match(/data-product-id="([^"]+)"/);
      const hrefM = card.match(/<h3[^>]*>\s*<a href="\/?([^"#?]+\.html)"/);
      const base = idM && idM[1] in basePrice ? basePrice[idM[1]] : hrefM && pageBase[hrefM[1]];
      if (!base) return card;
      return card
        .replace(/(<span class="product-card-price">)([^<]*)(<\/span>)/, (m, a, old, c) =>
          `${a}From ${/\.\d\d\b/.test(old) || !/\$/.test(old) && idM ? money(base) : money(base).replace(/\.00$/, '')}${c}`)
        .replace(/(\sdata-price=")[^"]*(")/, `$1${base}$2`);
    });
  write(file, before, after);
}

if (CHECK) {
  if (changes.length) {
    console.error('[sync-prices] Harness prices are out of sync with the calculators in:\n  ' +
      changes.join('\n  ') + '\nRun: npm run sync-prices');
    process.exit(1);
  }
  console.log(`[sync-prices] OK — ${Object.keys(basePrice).length} harness prices match their calculators.`);
} else {
  console.log(changes.length ? `[sync-prices] Updated ${changes.join(', ')}` : '[sync-prices] Already in sync.');
}
