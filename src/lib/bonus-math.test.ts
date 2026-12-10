import assert from 'node:assert/strict';
import { accrualFor, maxBonusUse, pctToBps } from './bonus-math';
assert.equal(pctToBps('5', 1), 500); assert.equal(pctToBps('2,5', 1), 250); assert.equal(pctToBps('abc', 7), 7); assert.equal(pctToBps('101', 7), 7); assert.equal(pctToBps('-1', 7), 7); assert.equal(pctToBps(undefined, 9), 9); assert.equal(pctToBps('0', 9), 0);
assert.equal(maxBonusUse(300000, 3000), 900);           // 3000 ₽ при 30% → 900
assert.equal(maxBonusUse(300000, 3000, 120), 120);      // ограничен балансом
assert.equal(maxBonusUse(99, 3000), 0);                 // меньше рубля
assert.equal(maxBonusUse(0, 3000, 50), 0);
assert.equal(accrualFor(300000, 0, 500), 150);          // 5% от 3000 ₽
assert.equal(accrualFor(300000, 900, 500), 105);        // 5% от (3000−900)
assert.equal(accrualFor(300000, 5000, 500), 0);         // не уходит в минус
assert.equal(accrualFor(129900, 0, 250), 32);           // 2,5% от 1299 ₽ = 32,475 → вниз
assert.equal(accrualFor(300000, 0, 0), 0);
console.log('bonus-math: все проверки пройдены');
