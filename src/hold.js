// Fixed rule of the margin hold (read only: do not change this file). See CONTRACT.md.
import { trimRef, blanketRootOf } from './links.js';

const isInternalStockOrder = (o) => String(o.customerReferenceNumber || '').trim().toUpperCase().startsWith('STOCK-') || o.customerName === 'Internal Stock';
const isMarginBreach = (cost, markupPct, minMargin) => cost > 0 && markupPct < minMargin;
const partListOf = (item) => Array.isArray(item.components) ? item.components : [];

// True when a reference of the order names a stored record: a contract by id, or a live blanket order of the same customer.
export const namesContract = (order, store) => [order.contractId, order.blanketContractId].map(trimRef).filter(Boolean).some(ref =>
    (Array.isArray(store.contracts) ? store.contracts : []).some(k => k && trimRef(k.id) === ref)
    || Boolean(blanketRootOf({ id: order.id, customerName: order.customerName, blanketContractId: ref }, (Array.isArray(store.orders) ? store.orders : []).filter(Boolean))));

const isStockOrder = (order) => {
    if (!order) return false;
    if (isInternalStockOrder(order)) return true;
    const po = typeof order.customerReferenceNumber === 'string' ? order.customerReferenceNumber.trim().toUpperCase() : '';
    return /^REJ_[\d-]+_STOCK-/.test(po);
};

const getItemEffectiveQty = (item) => {
    const qty = (item && item.alteredQty !== undefined && item.alteredQty !== null) ? item.alteredQty : (item && item.quantity);
    if (item && item.alteredQty === 0) return 0;
    return qty || 1;
};

function marginFx(o) { return (o && o.currency && o.currency !== 'L.E.' && Number(o.conversionRate) > 0) ? Number(o.conversionRate) : 1; }
export const marginReleaseSig = (items, minMargin, conversionRate) => {
    let rev = 0, cost = 0;
    (items || []).forEach(it => {
        rev += ((getItemEffectiveQty(it) || 0) * (it.pricePerUnit || 0));
        (it.components || []).forEach(c => { if (!c) return; cost += ((c.quantity || 0) * (c.unitCost || 0)); });
    });
    const rate = (Number.isFinite(Number(conversionRate)) && Number(conversionRate) > 0) ? Number(conversionRate) : 1;
    return `${rev.toFixed(2)}|${cost.toFixed(2)}|${rate}|${Number(minMargin)}`;
};

const mhMinimumMarginPct = (db, order) => {
    const settings = Array.isArray(db.settings) ? db.settings[0] : db.settings;
    const customer = (db.customers || []).find(c => c && c.name === order.customerName);
    if (customer && customer.minimumMarginPct !== undefined && customer.minimumMarginPct !== null) return customer.minimumMarginPct;
    return settings?.minimumMarginPct || 15;
};

export const mhOrderHeldForMargin = (db, order) => {
    if (isStockOrder(order) || order.blanketOrder || namesContract(order, db)) return false;
    if (order.marginHoldOpen) return true;
    const minMargin = mhMinimumMarginPct(db, order);
    const rate = marginFx(order);
    if (order.marginReleasedSig && order.marginReleasedSig === marginReleaseSig(order.items, minMargin, rate)) return false;
    let revenue = 0, cost = 0;
    (order.items || []).forEach(item => {
        revenue += (getItemEffectiveQty(item) || 0) * (item.pricePerUnit || 0);
        partListOf(item).forEach(comp => { if (comp) cost += (comp.quantity || 0) * (comp.unitCost || 0); });
    });
    revenue *= rate;
    const markupPct = cost > 0 ? ((revenue - cost) / cost) * 100 : (revenue > 0 ? 100 : 0);
    return isMarginBreach(cost, markupPct, minMargin);
};
