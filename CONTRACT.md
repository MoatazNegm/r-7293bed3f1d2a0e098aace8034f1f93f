# Outside parts
- Store: `{ settings:[{minimumMarginPct}], customers:[{id,name,minimumMarginPct?}], contracts:[{id,customerName}], orders:[...] }`.
  Lists may be missing and may hold null or broken records.
- Order: `{ id, internalOrderNumber?, customerName, customerReferenceNumber?, status, items, contractId?, blanketContractId?,
  blanketOrder?, marginHoldOpen?, marginReleasedSig? }`. `contractId` and `blanketContractId` are typed text: they may name nothing,
  or be padded with blanks.
- `isHeld(store, order) -> boolean` is `mhOrderHeldForMargin` (src/hold.js, a real copy). It only reads. It may throw on a broken order.
  An order whose reference names a stored record is not held. A reference names a contract by id, or a live blanket order of the
  same customer by id, internal number or customer reference (src/links.js).
- `getDb(req) -> store`, a fresh object per request. `writeDb(store, path) -> true` when saved. `getDbPath(req) -> string`.
- `req.params.id` string; `res.status(n).json(body)`.
- harness/app.js calls `linkWriteRefusal` where the real program does: after all other checks, right before the store is changed.
- Sample: minimum 15, price 110, cost 100, `contractId: "K-1"`, no contract K-1 -> held. With contract K-1 stored -> not held.
