import test from 'node:test';
import assert from 'node:assert/strict';
import { makeApp } from '../harness/app.js';

const line = (price, cost) => [{ id: 'l1', quantity: 1, pricePerUnit: price, components: [{ id: 'p1', quantity: 1, unitCost: cost }] }];
const store = (order) => ({ settings: [{ minimumMarginPct: 15 }], customers: [{ id: 'c1', name: 'Customer A' }], contracts: [],
    orders: [{ id: 'o1', internalOrderNumber: 'N-1', customerName: 'Customer A', status: 'LOGGED', items: line(110, 100), ...order }] });

test('creating a contract no held order names works', () => {
    const app = makeApp(store({ contractId: 'free text' }));
    assert.equal(app.buy('o1'), 400);
    assert.equal(app.post('contracts', { id: 'K-1', customerName: 'Customer A' }).status, 201);
    assert.equal(app.buy('o1'), 400);
});

test('creating the contract a held order names is refused and the order stays held', () => {
    const app = makeApp(store({ contractId: 'K-1' }));
    const r = app.post('contracts', { id: 'K-1', customerName: 'Customer A' });
    assert.equal(r.status, 400);
    assert.match(r.body.error, /N-1/);
    assert.equal(app.buy('o1'), 400);
});

test('a contract named only in blanketContractId cannot be deleted', () => {
    const app = makeApp({ ...store({ blanketContractId: 'K-1' }), contracts: [{ id: 'K-1' }] });
    assert.equal(app.deleteContract('K-1').status, 400);
});
