// ВРЕМЕННЫЙ инструмент до появления админ-панели (Этап 7).
// Использование: npm run bonus:adjust -- <почта или телефон> <+N или -N> "причина"
import 'dotenv/config';
import { eq } from 'drizzle-orm';
import { db } from '../db';
import { users } from '../db/schema';
import { adjustBonuses } from '../lib/bonus';
import { normPhone } from '../lib/order-constants';

async function main() {
  const [who, amountRaw, comment] = process.argv.slice(2);
  if (!who || !amountRaw || !comment) throw new Error('Использование: npm run bonus:adjust -- <почта или телефон> <+N или -N> "причина"');
  const phone = who.includes('@') ? null : normPhone(who);
  if (!who.includes('@') && !phone) throw new Error('Телефон указан неверно');
  const [u] = await db.select({ id: users.id }).from(users).where(who.includes('@') ? eq(users.email, who.toLowerCase()) : eq(users.phone, phone!)).limit(1);
  if (!u) throw new Error('Пользователь не найден');
  console.log('Новый баланс:', await adjustBonuses(u.id, Number(amountRaw), comment));
}
main().then(() => process.exit(0), (e) => { console.error(e.message ?? e); process.exit(1); });
