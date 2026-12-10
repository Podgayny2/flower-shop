// ВРЕМЕННЫЙ инструмент до появления админ-панели (Этап 7).
// Использование: npm run order:status -- <номер заказа> <new|confirmed|assembling|delivering|done|cancelled> ["комментарий"]
import 'dotenv/config';
import { eq } from 'drizzle-orm';
import { db } from '../db';
import { orders } from '../db/schema';
import { ORDER_STATUSES, changeOrderStatus } from '../lib/order-status';

async function main() {
  const [number, status, comment] = process.argv.slice(2);
  if (!number || !status) throw new Error(`Использование: npm run order:status -- <номер> <${ORDER_STATUSES.join('|')}> ["комментарий"]`);
  const [o] = await db.select({ id: orders.id }).from(orders).where(eq(orders.number, number)).limit(1);
  if (!o) throw new Error(`Заказ ${number} не найден`);
  console.log(await changeOrderStatus(o.id, status, comment));
}
main().then(() => process.exit(0), (e) => { console.error(e.message ?? e); process.exit(1); });
