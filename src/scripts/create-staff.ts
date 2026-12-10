// Создаёт сотрудника или назначает роль существующему пользователю. Так создаётся ПЕРВЫЙ владелец (в админке его ещё некому назначить).
// Использование: npm run staff:create -- <почта или телефон> "Имя" <owner|admin|manager>
// Пароль: если задана переменная окружения STAFF_PASSWORD — берётся она (пароль не попадает ни в код, ни в историю аргументов команды);
// иначе создаётся случайный и показывается один раз. В базе хранится только хэш (scrypt).
// Для существующего пользователя меняется роль; пароль меняется только если задан STAFF_PASSWORD (старые сессии при этом закрываются).
// Пример (Linux): STAFF_PASSWORD='ваш-пароль' npm run staff:create -- you@example.ru "Владелец" owner
import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db } from '../db';
import { sessions, users } from '../db/schema';
import { hashPassword, parseIdentifier } from '../lib/auth';
import { STAFF_ROLES } from '../lib/permissions';

function checkStrength(pw: string) {
  if (pw.length < 10) throw new Error('Пароль сотрудника: не короче 10 символов');
  if (pw.length > 128) throw new Error('Пароль сотрудника: не длиннее 128 символов');
  if (!/[a-zа-я]/i.test(pw) || !/\d/.test(pw)) throw new Error('Пароль сотрудника: нужны и буквы, и цифры');
}
async function main() {
  const [who, name, role] = process.argv.slice(2);
  if (!who || !name || !role) throw new Error('Использование: npm run staff:create -- <почта или телефон> "Имя" <owner|admin|manager>');
  if (!(STAFF_ROLES as readonly string[]).includes(role)) throw new Error(`Роль должна быть одной из: ${STAFF_ROLES.join(', ')}`);
  const id = parseIdentifier(who);
  if (!id) throw new Error('Почта или телефон указаны неверно');
  const [u] = await db.select().from(users).where(id.email ? eq(users.email, id.email) : eq(users.phone, id.phone!)).limit(1);
  const given = process.env.STAFF_PASSWORD;
  if (given !== undefined) checkStrength(given);
  if (u) {
    await db.update(users).set({ role, ...(given !== undefined ? { passwordHash: await hashPassword(given) } : {}) }).where(eq(users.id, u.id));
    if (given !== undefined) await db.delete(sessions).where(eq(sessions.userId, u.id)); // старые входы с прежним паролем перестают действовать
    console.log(`Пользователь «${u.name}» теперь: ${role}. ${given !== undefined ? 'Пароль обновлён, прежние сессии закрыты.' : 'Пароль не менялся.'}`);
    return;
  }
  const password = given ?? randomBytes(12).toString('base64url'); // 16 символов
  await db.insert(users).values({ name: name.slice(0, 100), email: id.email ?? null, phone: id.phone ?? null, passwordHash: await hashPassword(password), role });
  console.log(`Создан сотрудник «${name}» (${role}).\nЛогин: ${id.email ?? id.phone}\n` + (given !== undefined ? 'Пароль: тот, что вы задали в STAFF_PASSWORD.' : `Пароль: ${password}\nСохраните пароль сейчас: повторно он показан не будет.`));
}
main().then(() => process.exit(0), (e) => { console.error(e.message ?? e); process.exit(1); });
