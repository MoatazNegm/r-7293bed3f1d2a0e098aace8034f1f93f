// Fixed link lookup (read only: do not change this file). See CONTRACT.md.
export const trimRef = (v) => (v === undefined || v === null) ? '' : String(v).trim();
export const refNamesOrder = (ref, p) => {
    const r = trimRef(ref);
    return Boolean(r && p && (trimRef(p.id) === r || trimRef(p.internalOrderNumber) === r || trimRef(p.customerReferenceNumber) === r));
};
export const sameCustomerName = (a, b) => trimRef(a).toLowerCase() === trimRef(b).toLowerCase();
export const isRejectedStatus = (s) => trimRef(s).toUpperCase() === 'REJECTED';
const isBlanketRootShape = (p) => Boolean(p && p.blanketOrder && !trimRef(p.blanketContractId));
export const BLANKET_LINK_KEYS = ['id', 'internalOrderNumber', 'customerReferenceNumber'];
export const resolveBlanketLink = (ref, orders = [], customerName = '', excludeId = null) => {
    const r = trimRef(ref);
    if (!r) return { root: null, reason: 'EMPTY', hit: null };
    const list = orders || [];
    const usable = (p) => Boolean(p) && (excludeId === null || excludeId === undefined || p.id !== excludeId);
    const live = (p) => isBlanketRootShape(p) && !isRejectedStatus(p.status) && sameCustomerName(p.customerName, customerName);
    for (const k of BLANKET_LINK_KEYS) {
        const hit = list.find(p => usable(p) && live(p) && trimRef(p[k]) === r);
        if (hit) return { root: hit, key: k };
    }
    for (const k of BLANKET_LINK_KEYS) {
        const cands = list.filter(p => usable(p) && trimRef(p[k]) === r && (k !== 'customerReferenceNumber' || isBlanketRootShape(p)));
        if (!cands.length) continue;
        const own = cands.find(p => sameCustomerName(p.customerName, customerName));
        const liveOther = cands.find(p => isBlanketRootShape(p) && !isRejectedStatus(p.status));
        if (!own && liveOther) return { root: null, reason: 'OTHER_CUSTOMER', hit: liveOther, key: k };
        const pick = own || cands[0];
        if (isBlanketRootShape(pick) && isRejectedStatus(pick.status)) return { root: null, reason: 'CANCELLED', hit: pick, key: k };
        if (!isBlanketRootShape(pick)) return { root: null, reason: 'NOT_BLANKET', hit: pick, key: k };
        return { root: null, reason: 'OTHER_CUSTOMER', hit: pick, key: k };
    }
    return { root: null, reason: 'NOT_FOUND', hit: null };
};
export const blanketRootOf = (o, orders = []) => {
    if (!o) return null;
    const ref = trimRef(o.blanketContractId);
    if (!ref) return null;
    return resolveBlanketLink(ref, orders, o.customerName, o.id).root || null;
};
