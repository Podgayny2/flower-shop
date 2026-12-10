import assert from 'node:assert/strict';
import { YOOKASSA_IP_RANGES, buildReceiptLines, ipInRanges, kopToValue, parseWebhook, valueToKop } from './pure';

// суммы
assert.equal(kopToValue(129950), '1299.50'); assert.equal(kopToValue(100), '1.00'); assert.equal(kopToValue(5), '0.05'); assert.equal(kopToValue(0), '0.00');
assert.equal(valueToKop('1299.50'), 129950); assert.equal(valueToKop('1.5'), 150); assert.equal(valueToKop('10'), 1000); assert.equal(valueToKop('-1'), null); assert.equal(valueToKop('1.234'), null); assert.equal(valueToKop(12), null); assert.equal(valueToKop('abc'), null);
for (const k of [1, 99, 100, 101, 123456, 999999]) assert.equal(valueToKop(kopToValue(k)), k);

// чек: сумма позиций всегда равна сумме платежа
const items = [{ title: 'Букет «Нежность»', optionName: null, qty: 1, lineTotalKop: 350000 }, { title: 'Роза', optionName: '60 см', qty: 7, lineTotalKop: 63000 }, { title: 'Открытка', optionName: null, qty: 1, lineTotalKop: 15000 }];
for (const [fee, bonus] of [[0, 0], [30000, 0], [30000, 333], [0, 4280], [50000, 1]] as const) {
  const lines = buildReceiptLines(items, fee, bonus), goods = 428000;
  assert.equal(lines.reduce((s, l) => s + l.amountKop, 0), goods + fee - bonus * 100, `fee=${fee} bonus=${bonus}`);
  assert.ok(lines.every((l) => l.amountKop > 0 && l.description.length <= 128));
}
assert.equal(buildReceiptLines(items, 30000, 0).at(-1)?.subject, 'service');
assert.equal(buildReceiptLines(items, 0, 0)[1].description, 'Роза, 60 см × 7');
assert.equal(buildReceiptLines(items, 0, 4280).length, 0); // всё оплачено бонусами: позиций нет

// адреса ЮKassa
assert.ok(ipInRanges('185.71.76.5', YOOKASSA_IP_RANGES)); assert.ok(ipInRanges('77.75.156.11', YOOKASSA_IP_RANGES)); assert.ok(ipInRanges('77.75.153.127', YOOKASSA_IP_RANGES)); assert.ok(ipInRanges('2a02:5180:0:1::1', YOOKASSA_IP_RANGES)); assert.ok(ipInRanges('::ffff:185.71.77.1', YOOKASSA_IP_RANGES));
assert.ok(!ipInRanges('185.71.76.32', YOOKASSA_IP_RANGES)); assert.ok(!ipInRanges('77.75.156.12', YOOKASSA_IP_RANGES)); assert.ok(!ipInRanges('8.8.8.8', YOOKASSA_IP_RANGES)); assert.ok(!ipInRanges('unknown', YOOKASSA_IP_RANGES)); assert.ok(!ipInRanges('2a02:5181::1', YOOKASSA_IP_RANGES)); assert.ok(!ipInRanges('', YOOKASSA_IP_RANGES));

// разбор уведомления
const good = { type: 'notification', event: 'payment.succeeded', object: { id: '2f1c3b9e-000f-5000-9000-1b2c3d4e5f60', status: 'succeeded' } };
assert.deepEqual(parseWebhook(good), { event: 'payment.succeeded', paymentId: '2f1c3b9e-000f-5000-9000-1b2c3d4e5f60' });
for (const bad of [null, {}, 'x', { ...good, type: 'other' }, { ...good, event: 5 }, { ...good, object: {} }, { ...good, object: { id: "1'; DROP TABLE orders;--" } }, { ...good, object: { id: '../../x' } }]) assert.equal(parseWebhook(bad), null);
console.log('payments/pure: все проверки пройдены');
