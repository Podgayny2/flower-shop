import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';

// Проверка клиента ЮKassa на локальном «поддельном» сервере: настоящие запросы в ЮKassa не отправляются.
type Hit = { method: string; url: string; auth?: string; idem?: string; body: any };
const hits: Hit[] = [];
let reply: { status: number; json: unknown } = { status: 200, json: {} };
const server = http.createServer((req, res) => {
  let raw = ''; req.on('data', (c) => (raw += c));
  req.on('end', () => { hits.push({ method: req.method!, url: req.url!, auth: req.headers.authorization, idem: req.headers['idempotence-key'] as string, body: raw ? JSON.parse(raw) : null }); res.writeHead(reply.status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(reply.json)); });
});

async function main() {
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  process.env.YOOKASSA_API_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v3`;
  process.env.YOOKASSA_SHOP_ID = '123456'; process.env.YOOKASSA_SECRET_KEY = 'test_secret';
  const { yookassa, ProviderError } = await import('./yookassa');
  assert.equal(yookassa.isConfigured(), true);
  const saved = process.env.YOOKASSA_SECRET_KEY; process.env.YOOKASSA_SECRET_KEY = ' '; assert.equal(yookassa.isConfigured(), false); process.env.YOOKASSA_SECRET_KEY = saved;

  // создание платежа
  reply = { status: 200, json: { id: '2f1c3b9e-000f-5000-9000-1b2c3d4e5f60', status: 'pending', amount: { value: '4580.00', currency: 'RUB' }, confirmation: { type: 'redirect', confirmation_url: 'https://yoomoney.ru/checkout/payments/v2/contract?orderId=2f1c3b9e' }, metadata: { order_number: '261210-12345' } } };
  const r = await yookassa.createPayment({ amountKop: 458000, description: 'Заказ № 261210-12345', returnUrl: 'https://example.ru/order/abc', orderNumber: '261210-12345', idempotenceKey: 'key-1' });
  assert.equal(r.status, 'pending'); assert.equal(r.amountKop, 458000); assert.equal(r.orderNumber, '261210-12345'); assert.match(r.confirmationUrl!, /^https:\/\/yoomoney\.ru\//);
  const h = hits[0];
  assert.equal(h.method, 'POST'); assert.equal(h.url, '/v3/payments'); assert.equal(h.idem, 'key-1');
  assert.equal(h.auth, 'Basic ' + Buffer.from('123456:test_secret').toString('base64'));
  assert.deepEqual(h.body.amount, { value: '4580.00', currency: 'RUB' }); assert.equal(h.body.capture, true);
  assert.deepEqual(h.body.confirmation, { type: 'redirect', return_url: 'https://example.ru/order/abc' }); assert.equal(h.body.metadata.order_number, '261210-12345'); assert.equal(h.body.receipt, undefined);

  // чек
  process.env.YOOKASSA_VAT_CODE = '1'; process.env.YOOKASSA_TAX_SYSTEM_CODE = '2';
  await yookassa.createPayment({ amountKop: 150000, description: 'x', returnUrl: 'https://example.ru/o', orderNumber: '1', idempotenceKey: 'key-2', receipt: { lines: [{ description: 'Букет', amountKop: 120000, subject: 'commodity' }, { description: 'Доставка', amountKop: 30000, subject: 'service' }], email: null, phone: '+79001234567' } });
  const rc = hits[1].body.receipt;
  assert.deepEqual(rc.customer, { phone: '79001234567' }); assert.equal(rc.tax_system_code, 2); assert.equal(rc.items.length, 2);
  assert.equal(rc.items[0].amount.value, '1200.00'); assert.equal(rc.items[0].vat_code, 1); assert.equal(rc.items[1].payment_subject, 'service'); assert.equal(rc.items[0].quantity, '1.00');

  // статус платежа
  reply = { status: 200, json: { id: '2f1c3b9e-000f-5000-9000-1b2c3d4e5f60', status: 'succeeded', amount: { value: '4580.00', currency: 'RUB' } } };
  const g = await yookassa.getPayment('2f1c3b9e-000f-5000-9000-1b2c3d4e5f60');
  assert.equal(g.status, 'succeeded'); assert.equal(hits[2].method, 'GET'); assert.equal(hits[2].url, '/v3/payments/2f1c3b9e-000f-5000-9000-1b2c3d4e5f60'); assert.equal(hits[2].idem, undefined);

  // ошибки: отказ ЮKassa, странный ответ, чужая валюта, плохой номер платежа
  reply = { status: 401, json: { code: 'invalid_credentials', description: 'bad' } };
  await assert.rejects(() => yookassa.getPayment('2f1c3b9e-000f-5000-9000-1b2c3d4e5f60'), ProviderError);
  reply = { status: 200, json: { id: 'x', status: 'weird', amount: { value: '1.00', currency: 'RUB' } } };
  await assert.rejects(() => yookassa.getPayment('2f1c3b9e-000f-5000-9000-1b2c3d4e5f60'), ProviderError);
  reply = { status: 200, json: { id: 'abcdefgh1', status: 'succeeded', amount: { value: '1.00', currency: 'USD' } } };
  await assert.rejects(() => yookassa.getPayment('abcdefgh1'), ProviderError);
  const n = hits.length; await assert.rejects(() => yookassa.getPayment('../../refunds'), ProviderError); assert.equal(hits.length, n); // до сети не дошло
  reply = { status: 200, json: { id: 'abcdefgh1', status: 'pending', amount: { value: '1.00', currency: 'RUB' } } }; // нет ссылки на оплату
  await assert.rejects(() => yookassa.createPayment({ amountKop: 100, description: 'x', returnUrl: 'https://e.ru', orderNumber: '1', idempotenceKey: 'k' }), ProviderError);
  console.log('payments/yookassa: все проверки пройдены');
}
main().then(() => { server.close(); process.exit(0); }, (e) => { console.error(e); server.close(); process.exit(1); });
