// Small stand-in for the outside program: a store in memory and the routes that use src/contracts.js. Do not change.
import { linkWriteRefusal, makeDeleteContract } from '../src/contracts.js';
import { mhOrderHeldForMargin, marginReleaseSig } from '../src/hold.js';

const copy = (v) => JSON.parse(JSON.stringify(v));

export const makeApp = (start) => {
    let disk = copy(start), writes = 0, last = null;
    // like the real read: an order under the rule gets its hold noted, and the note stays until a release
    const getDb = () => {
        const db = copy(disk);
        (db.orders || []).forEach(o => { try { if (o && mhOrderHeldForMargin(db, o)) o.marginHoldOpen = true; } catch { /* broken record */ } });
        last = { db, before: JSON.stringify(db) };
        return db;
    };
    const writeDb = (db) => { disk = copy(db); writes++; return true; };
    const run = (fn, req) => {
        const out = { status: 200, body: undefined };
        const res = { status(s) { out.status = s; return res; }, json(b) { out.body = b; return res; } };
        fn(req, res);
        return out;
    };
    const create = (kind) => (req, res) => {
        const db = getDb();
        if (!Array.isArray(db[kind])) db[kind] = [];
        const next = { id: `${kind}_${db[kind].length + 1}`, ...req.body };
        const refusal = linkWriteRefusal(db, kind, null, next, mhOrderHeldForMargin);
        if (refusal) return res.status(400).json(refusal);
        db[kind].push(next);
        writeDb(db);
        return res.status(201).json(next);
    };
    const edit = (kind) => (req, res) => {
        const db = getDb();
        const at = (db[kind] || []).findIndex(r => r && r.id === req.params.id);
        if (at === -1) return res.status(404).json({ error: 'Item not found' });
        const next = { ...db[kind][at], ...req.body };
        const refusal = linkWriteRefusal(db, kind, db[kind][at], next, mhOrderHeldForMargin);
        if (refusal) return res.status(400).json(refusal);
        db[kind][at] = next;
        writeDb(db);
        return res.json(next);
    };
    const remove = makeDeleteContract({ getDb, writeDb, getDbPath: () => 'store' });
    return {
        post: (kind, body) => run(create(kind), { params: {}, body }),
        put: (kind, id, body) => run(edit(kind), { params: { id }, body }),
        deleteContract: (id) => run(remove, { params: { id }, body: {} }),
        // a purchase for the order: 400 while it is held
        buy: (id) => { const db = getDb(); return mhOrderHeldForMargin(db, db.orders.find(o => o && o.id === id)) ? 400 : 200; },
        // a management release
        release: (id) => {
            const db = getDb(), o = db.orders.find(x => x && x.id === id);
            const c = (db.customers || []).find(x => x.name === o.customerName);
            delete o.marginHoldOpen;
            o.marginReleasedSig = marginReleaseSig(o.items, c?.minimumMarginPct ?? db.settings[0].minimumMarginPct, 1);
            writeDb(db);
        },
        store: () => copy(disk),
        writes: () => writes,
        // true when the store read by the last request was changed in memory
        lastReadChanged: () => JSON.stringify(last.db) !== last.before
    };
};
