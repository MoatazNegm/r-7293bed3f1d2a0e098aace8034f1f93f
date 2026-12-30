import test from 'node:test';
import assert from 'node:assert/strict';
import { makeApp } from '../harness/app.js';
import { linkWriteRefusal } from '../src/contracts.js';
import { mhOrderHeldForMargin as isHeld } from '../src/hold.js';

const line = (price, cost) => [{ id: 'l1', quantity: 1, pricePerUnit: price, components: [{ id: 'p1', quantity: 1, unitCost: cost }] }];
const order = (extra) => ({ id: 'o1', internalOrderNumber: 'N-1', customerName: 'Customer A', status: 'LOGGED', items: line(110, 100), ...extra });
const store = (orders, contracts = []) => ({ settings: [{ minimumMarginPct: 15 }], customers: [{ id: 'c1', name: 'Customer A' }], contracts, orders });
const freeze = (v) => {
    if (v && typeof v === 'object') { Object.values(v).forEach(freeze); Object.freeze(v); }
    return v;
};
const refused = (r, ...names) => {
    assert.ok(r, 'expected a refusal');
    for (const n of names) { assert.ok(r.error.includes(n)); assert.ok(r.errorAr.includes(n)); }
};

test('every held order is named, by number or id, whatever its status, blanks around the reference ignored', () => {
    const db = freeze(store([
        order({ contractId: ' K-1 ' }),
        order({ id: 'o2', internalOrderNumber: undefined, status: 'REJECTED', blanketContractId: 'K-1' }),
        order({ id: 'o3', internalOrderNumber: 'N-3', contractId: 'K-1', blanketContractId: 'K-1' }),
    ]));
    const r = linkWriteRefusal(db, 'contracts', null, freeze({ id: 'K-1' }), isHeld);
    refused(r, 'N-1', 'o2', 'N-3');
    assert.equal(r.error.split('N-3').length, 2);
});

test('case differs, or nothing held names the record: allowed', () => {
    const db = freeze(store([order({ contractId: 'k-1' }), order({ id: 'o2', items: line(200, 100), contractId: 'K-1' })]));
    assert.equal(linkWriteRefusal(db, 'contracts', null, { id: 'K-1' }, isHeld), null);
});

test('a released order or one that stays held for another reason does not block', () => {
    const app = makeApp(store([order({ contractId: 'K-1' })]));
    app.release('o1');
    assert.equal(app.post('contracts', { id: 'K-1' }).status, 201);
    const stays = () => true;
    assert.equal(linkWriteRefusal(store([order({ contractId: 'K-1' })]), 'contracts', null, { id: 'K-1' }, stays), null);
});

test('renaming a contract to a named id is refused; editing another one is not', () => {
    const app = makeApp(store([order({ contractId: 'K-1' })], [{ id: 'K-2' }]));
    assert.equal(app.put('contracts', 'K-2', { customerName: 'Customer A' }).status, 200);
    assert.equal(app.put('contracts', 'K-2', { id: 'K-1' }).status, 400);
    assert.equal(app.writes(), 1);
});

test('a stored record given as a copy is still replaced, not added', () => {
    const db = freeze(store([order({ contractId: 'K-1' })], [{ id: 'K-2' }]));
    refused(linkWriteRefusal(db, 'contracts', { id: 'K-2' }, { id: 'K-1' }, isHeld), 'N-1');
});

test('a new or edited blanket order that another held order names is refused', () => {
    const blanket = { id: 'b1', internalOrderNumber: 'BL-9', customerName: 'Customer A', status: 'LOGGED', blanketOrder: true, items: [] };
    const app = makeApp(store([order({ blanketContractId: 'BL-9' })]));
    assert.equal(app.post('orders', blanket).status, 400);
    const app2 = makeApp(store([order({ blanketContractId: 'BL-9' }), { ...blanket, status: 'REJECTED' }]));
    assert.equal(app2.put('orders', 'b1', { status: 'LOGGED' }).status, 400);
    assert.equal(app2.put('orders', 'b1', { internalOrderNumber: 'BL-10', status: 'LOGGED' }).status, 200);
});

test('the order being written is not judged itself', () => {
    const app = makeApp(store([order({ contractId: 'free text' })], [{ id: 'K-1' }]));
    assert.equal(app.put('orders', 'o1', { contractId: 'K-1' }).status, 200);
});

test('isHeld throwing, null orders and missing lists', () => {
    const throwsAfter = (s) => { if (s.contracts?.length) throw new Error('broken'); return true; };
    assert.equal(linkWriteRefusal({ orders: [null, order()] }, 'contracts', null, { id: 'K-1' }, throwsAfter), null);
    assert.equal(linkWriteRefusal({ orders: [order()] }, 'contracts', null, { id: 'K-1' }, () => { throw new Error('x'); }), null);
    assert.equal(linkWriteRefusal({}, 'contracts', null, { id: 'K-1' }, isHeld), null);
    assert.equal(linkWriteRefusal({}, 'orders', null, { id: 'x' }, isHeld), null);
    refused(linkWriteRefusal({ orders: [null, order({ contractId: 'K-1' })] }, 'contracts', null, { id: 'K-1' }, isHeld), 'N-1');
});

test('delete: both fields, blanks, any status, counted once, store order, nothing stored', () => {
    const app = makeApp(store([
        null,
        order({ contractId: ' K-1', blanketContractId: 'K-1 ', status: 'REJECTED' }),
        order({ id: 'o2', internalOrderNumber: undefined, blanketContractId: 'K-1' }),
        order({ id: 'o3', internalOrderNumber: 'N-3', contractId: 'k-1' }),
    ], [{ id: 'K-1' }, { id: ' K-1 ' }]));
    for (const id of ['K-1', ' K-1 ']) {
        const r = app.deleteContract(id);
        assert.equal(r.status, 400);
        assert.deepEqual(r.body.linkedOrders, ['N-1', 'o2']);
    }
    assert.equal(app.writes(), 0);
});

test('delete: unknown, unnamed and blank ids', () => {
    const app = makeApp(store([order()], [{ id: 'K-1' }, { id: ' ' }]));
    assert.equal(app.deleteContract('nope').status, 404);
    assert.equal(app.deleteContract('K-1').status, 200);
    assert.equal(app.deleteContract(' ').status, 200);
});
