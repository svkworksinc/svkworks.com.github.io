const test = require('node:test');
const assert = require('node:assert/strict');
const {
  parcelDimensionsFor, shippingSurchargeFor, flatRateOptionsForItems, flatRateOptionsForWeight,
  resolveShipping, totalWeightOz, PARCEL_DIMENSIONS_IN,
} = require('../netlify/functions/_pricing.js');

const speedlink = (quantity = 1) => ({ id: 'svk-speedlink', quantity, weightOz: 4 });
const harness = { id: 'some-harness', quantity: 1, weightOz: 40 };

test('a single SpeedLink ships in its 6x4x2 box', () => {
  assert.deepEqual(parcelDimensionsFor([speedlink()]), { length: 6, width: 4, height: 2 });
});

test('two SpeedLinks or a mixed cart use the default box', () => {
  assert.deepEqual(parcelDimensionsFor([speedlink(2)]), PARCEL_DIMENSIONS_IN);
  assert.deepEqual(parcelDimensionsFor([speedlink(), harness]), PARCEL_DIMENSIONS_IN);
  assert.deepEqual(parcelDimensionsFor([harness]), PARCEL_DIMENSIONS_IN);
});

test('$3 is added once per order when the cart has a SpeedLink', () => {
  assert.equal(shippingSurchargeFor([speedlink()]), 3);
  assert.equal(shippingSurchargeFor([speedlink(3)]), 3);
  assert.equal(shippingSurchargeFor([harness]), 0);
});

test('every flat-rate option carries the $3 for a SpeedLink cart', () => {
  const items = [speedlink()];
  const base = flatRateOptionsForWeight(totalWeightOz(items));
  const withExtra = flatRateOptionsForItems(items);
  for (const id of Object.keys(base)) {
    assert.equal(withExtra[id].price, Math.round((base[id].price + 3) * 100) / 100);
  }
  assert.deepEqual(flatRateOptionsForItems([harness]), flatRateOptionsForWeight(totalWeightOz([harness])));
});

test('resolveShipping charges the same flat price the customer was shown', async () => {
  const items = [speedlink()];
  const shown = flatRateOptionsForItems(items)['usps-ground'].price;
  const { shipping } = await resolveShipping('usps-ground', items);
  assert.equal(shipping, shown);
});
