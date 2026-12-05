var test = require('node:test');
var assert = require('node:assert/strict');
var pricing = require('../lib/pricing');
var tax = require('../lib/tax');
var invoice = require('../lib/invoice');

test('CURRENT BEHAVIOUR: pricing applies HSN rates to taxable amount after coupon allocation', function () {
  var items = [
    { id: 1, name: 'Rice', hsn: '1006', price: 300, qty: 1 },
    { id: 2, name: 'Tea', hsn: '0902', price: 300, qty: 1 }
  ];

  assert.deepEqual(pricing.computeTotals(items, 'SAVE10'), {
    subtotal: 600,
    discount: 60,
    taxable: 540,
    tax: 62.1,
    cgst: 31.05,
    sgst: 31.05,
    total: 602.1,
    lines: [
      { id: 1, name: 'Rice', hsn: '1006', gstPercent: 5, gross: 300, discount: 30, taxable: 270, tax: 13.5, net: 283.5 },
      { id: 2, name: 'Tea', hsn: '0902', gstPercent: 18, gross: 300, discount: 30, taxable: 270, tax: 48.6, net: 318.6 }
    ]
  });
});

test('invoice uses the HSN GST slabs applied by order pricing when gstRate is absent', function () {
  var order = {
    items: [
      { id: 1, name: 'Rice', hsn: '1006', price: 100, qty: 1 },
      { id: 2, name: 'Tea', hsn: '0902', price: 100, qty: 1 }
    ],
    coupon: '', total: 220.7, tax: 20.7
  };

  var ledger = pricing.computeTotals(order.items, '');
  var figures = invoice.computeInvoiceFigures(order);
  assert.equal(ledger.tax, 23);
  assert.equal(ledger.total, 223);
  assert.equal(figures.tax, ledger.tax);
  assert.equal(figures.total, ledger.total);
  assert.equal(figures.rows[0].gstPercent, 5);
});

test('invoice uses the same coupon discount as order pricing', function () {
  var order = {
    items: [{ name: 'Rice', hsn: '1006', price: 100, qty: 1 }],
    coupon: 'SAVE10'
  };

  assert.equal(pricing.computeTotals(order.items, 'SAVE10').discount, 0);
  assert.equal(invoice.computeInvoiceFigures(order).discount, pricing.computeTotals(order.items, 'SAVE10').discount);
});

test('invoice displays GST split and total from shared order pricing', function () {
  var order = {
    id: 1, items: [{ name: 'Tea', hsn: '0902', price: 100, qty: 1 }], coupon: '', total: 118
  };
  var figures = invoice.computeInvoiceFigures(order);
  var html = invoice.render(order);

  assert.equal(figures.cgst, 9);
  assert.equal(figures.sgst, 9);
  assert.equal(figures.total, 118);
  assert.match(html, /CGST \+ SGST \(Total GST\)<\/td><td class="r">₹18\.00/);
  assert.match(html, /Invoice Total<\/td><td class="r">₹118\.00/);
});

test('invoice omits reconciliation notice when its total matches the recorded billed total', function () {
  var items = [{ name: 'Tea', hsn: '0902', price: 100, qty: 1 }];
  var order = { id: 2, items: items, coupon: '', total: pricing.computeTotals(items, '').total };

  assert.doesNotMatch(invoice.render(order), /Accountant Reconciliation Notice/);
});

test('invoice retains reconciliation notice for a stored total that differs from recalculated pricing', function () {
  var order = {
    id: 3,
    items: [{ name: 'Tea', hsn: '0902', price: 100, qty: 1 }],
    coupon: '',
    total: 110
  };

  assert.match(invoice.render(order), /Accountant Reconciliation Notice/);
});

test('CURRENT BEHAVIOUR: tax resolver accepts decimal or percentage gstRate and falls back to configured rate', function () {
  assert.equal(tax.getRateForItem({ gstRate: 0.05 }), 0.05);
  assert.equal(tax.getRateForItem({ gstRate: 5 }), 0.05);
  assert.equal(tax.getRateForItem({ hsn: '1006' }), 0.05);
  assert.equal(tax.getRateForItem({ hsn: 'unknown' }), 0.18);
});
