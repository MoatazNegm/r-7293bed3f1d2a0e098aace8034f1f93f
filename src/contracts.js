// The only file to change. See TASK.md.

// Asked right before a contract or an order is stored. `kind` is 'contracts' or 'orders', `stored` the record as it is now
// (null for a new one), `next` the record about to be stored, `isHeld(store, order)` the margin hold rule (src/hold.js).
// Returns null (go on) or { error, errorAr } (the caller answers 400 and stores nothing).
export const linkWriteRefusal = (store, kind, stored, next, isHeld) => {
    return null;
};

// DELETE contracts/:id
export const makeDeleteContract = ({ getDb, writeDb, getDbPath }) => {
//<<<region
    const deleteContract = (req, res) => {
        const db = getDb(req);
        const id = String(req.params.id || '');
        const list = Array.isArray(db.contracts) ? db.contracts : [];
        if (!list.some(k => k && k.id === id)) {
            return res.status(404).json({ error: `Contract "${id}" was not found.`, errorAr: `لم يتم العثور على العقد "${id}".` });
        }
        const linked = (db.orders || []).filter(o => o && o.contractId === id);
        if (linked.length > 0) {
            const nums = linked.map(o => o.internalOrderNumber || o.id).join(', ');
            return res.status(400).json({
                error: `Cannot delete contract "${id}" because it has ${linked.length} linked order${linked.length > 1 ? 's' : ''} (${nums}).`,
                errorAr: `لا يمكن حذف العقد "${id}" لأنه مرتبط بعدد ${linked.length} من الأوامر (${nums}).`,
                linkedOrders: linked.map(o => o.internalOrderNumber || o.id)
            });
        }
        db.contracts = list.filter(k => !(k && k.id === id));
        if (writeDb(db, getDbPath(req))) return res.json({ message: 'Deleted', id });
        return res.status(500).json({ error: 'Delete failed' });
    };
//region>>>
    return deleteContract;
};
