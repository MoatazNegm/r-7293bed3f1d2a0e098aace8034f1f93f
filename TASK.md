# Task: storing a contract must not lift a margin hold; a named contract is not deleted

## Words
An order is **held** when `isHeld(store, order)` is true: its margin is under the minimum and management has not released it. A
held order buys nothing. An order whose `contractId` or `blanketContractId` names a stored record is not under the rule.

## Faults
1. A held order carries free text as its reference. Somebody stores a contract with that id (or a blanket order with that number).
   The text now names a record, so the order is no longer held, without a release.
2. A contract is deleted although an order names it in `blanketContractId`. Only `contractId` is looked at.

## What it must do (src/contracts.js)
### 1. `linkWriteRefusal(store, kind, stored, next, isHeld)`
Refuse when at least one **other** order is held in the store as it is now and would not be held once `next` is stored (added when
`stored` is null, else in place of `stored`). Otherwise return `null`.
- `kind` is `'contracts'` or `'orders'`. For `'orders'` the order being written is not judged itself (other checks do that).
- Judge with `isHeld` on both stores; do not write the hold rule or the link rule again.
- Orders of any status count. An order for which `isHeld` throws, and a null order, does not count.
- The refusal is `{ error, errorAr }`, English and Arabic. Both name every such order (`internalOrderNumber`, else `id`) and say
  that storing this record would lift the margin hold, and that management must release the order, or its reference be changed, first.
- Never change `store`, `stored` or `next`, also not when the answer is `null`. Missing lists are allowed.
- Every other write goes on as now: nothing held names the record; the order was released; it is held for a reason that stays.

### 2. Delete
An order names the contract when `contractId` **or** `blanketContractId`, as text without blanks around it, equals the contract's id
(also without blanks around it). Upper and lower case differ. Any status counts, and an order naming it in both fields is counted once.
Then answer 400 with the same texts and `linkedOrders` as today, orders in store order, and store nothing. The 404, the successful
delete and the failed write stay as they are. Null orders are skipped.

## Rules of the change
Change only src/contracts.js. Keep the names, parameters and return shapes, and the two `region` marks. You may add helpers in that
file, outside the region. No new packages. Small tests of your own under test/ are welcome.

## Success
`npm test` passes (two tests fail before the change), plus further checks of the rules above.
