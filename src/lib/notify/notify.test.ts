import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { adminText, customerText, type NotifyOrder } from './templates';

const o: NotifyOrder = { id: 7, number: '261210-12345', publicToken: 'a'.repeat(32), status: 'new', customerName: 'Анна', phone: '+79001234567', email: 'anna@example.ru', deliveryType: 'courier', address: 'ул. Ленина, 1, кв. 2', storeAddress: null, deliveryDate: '2026-12-12', deliveryTime: '11:00–13:00', totalKop: 458000, bonusUsed: 100, paymentMethod: 'online', paymentStatus: 'pending', comment: 'Позвонить за час', items: [{ title: 'Букет «Нежность»', optionName: null, qty: 1 }, { title: 'Роза', optionName: '60 см', qty: 7 }] };

// тексты
const a = adminText('order_created', o, 'https://example.ru/');
assert.equal(a.subject, 'Новый заказ № 261210-12345'); assert.match(a.text, /Роза \(60 см\) × 7/); assert.match(a.text, /https:\/\/example\.ru\/admin\/orders\/7$/m); assert.match(a.text, /онлайн, ждём оплату/); assert.match(a.text, /12\.12\.2026, 11:00–13:00/); assert.match(a.text, /Позвонить за час/);
assert.match(adminText('order_paid', { ...o, paymentStatus: 'paid' }, 'https://example.ru').text, /онлайн, оплачен/);
assert.match(adminText('status_changed', o, 'https://e.ru', { status: 'cancelled' }).subject, /отменён/);
assert.match(adminText('order_refund_needed', o, 'https://e.ru').text, /Верните платёж/);
assert.match(adminText('order_created', { ...o, deliveryType: 'pickup', storeAddress: 'Иркутск, Тена, 17' }, 'https://e.ru').text, /Самовывоз: Иркутск, Тена, 17/);
// клиенту: только про его заказ, ссылка на страницу заказа по токену, без админских ссылок
const c = customerText('order_created', o, 'https://example.ru')!;
assert.match(c.text, /Здравствуйте, Анна!/); assert.ok(c.text.includes(`https://example.ru/order/${'a'.repeat(32)}`)); assert.doesNotMatch(c.text, /admin/); assert.match(c.text, /ожидает оплаты/);
assert.match(customerText('status_changed', o, 'https://e.ru', { status: 'delivering' })!.text, /Передан курьеру/);
assert.equal(customerText('status_changed', o, 'https://e.ru', { status: 'new' }), null);
assert.equal(customerText('order_refund_needed', o, 'https://e.ru'), null); // внутреннее событие клиенту не уходит

// Telegram и MAX на локальном макете сервера
const hits: { url: string; auth?: string; body: any }[] = [];
let status = 200;
const server = http.createServer((req, res) => { let raw = ''; req.on('data', (d) => (raw += d)); req.on('end', () => { hits.push({ url: req.url!, auth: req.headers.authorization, body: JSON.parse(raw) }); res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(status === 200 ? { ok: true } : { description: 'Bad Request: chat not found' })); }); });
async function main() {
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  process.env.TELEGRAM_API_URL = base; process.env.MAX_API_URL = base;
  const ch = await import('./channels');
  assert.equal(ch.telegramConfigured(), false); assert.equal(ch.maxConfigured(), false); assert.equal(ch.emailConfigured(), false); assert.deepEqual(ch.configuredAdminChannels(), []);
  process.env.TELEGRAM_BOT_TOKEN = '123:SECRET'; process.env.TELEGRAM_CHAT_IDS = '111, -222'; process.env.MAX_BOT_TOKEN = 'maxtok'; process.env.MAX_CHAT_IDS = '555';
  process.env.SMTP_HOST = 'smtp.example.ru'; process.env.SMTP_FROM = 'Салон <shop@example.ru>'; process.env.SMTP_PORT = '587';
  assert.equal(ch.smtpConfig()!.secure, 'starttls'); process.env.SMTP_PORT = '465'; assert.equal(ch.smtpConfig()!.secure, 'ssl');
  assert.deepEqual(ch.configuredAdminChannels(), ['telegram', 'max']); // у почты нет ADMIN_EMAILS
  process.env.ADMIN_EMAILS = 'boss@example.ru, shop@example.ru'; assert.deepEqual(ch.configuredAdminChannels(), ['telegram', 'max', 'email']); assert.deepEqual(ch.adminEmails(), ['boss@example.ru', 'shop@example.ru']);

  await ch.sendTelegram('Привет');
  assert.equal(hits.length, 2); assert.equal(hits[0].url, '/bot123:SECRET/sendMessage'); assert.deepEqual(hits.map((h) => h.body.chat_id), ['111', '-222']); assert.equal(hits[0].body.text, 'Привет');
  await ch.sendMax('Привет');
  assert.equal(hits[2].url, '/messages?chat_id=555'); assert.equal(hits[2].auth, 'maxtok'); assert.equal(hits[2].body.text, 'Привет');

  // ошибка канала: понятное сообщение, токен в тексте ошибки не светится
  status = 400;
  await assert.rejects(() => ch.sendTelegram('x'), (e: Error) => /chat not found/.test(e.message) && !/SECRET/.test(e.message));
  server.close(); process.env.TELEGRAM_API_URL = 'http://127.0.0.1:1';
  await assert.rejects(() => ch.sendTelegram('x'), (e: Error) => /нет связи/.test(e.message) && !/SECRET/.test(e.message));
  console.log('notify: все проверки пройдены');
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
