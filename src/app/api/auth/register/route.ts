import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/db';
import { users } from '@/db/schema';
import { hashPassword, parseIdentifier, startSession } from '@/lib/auth';
import { PASSWORD_MIN } from '@/lib/auth-shared';
import { clientIp, fail, isBlocked, isUnique, recordAttempt, sameOrigin, zodFields } from '@/lib/security';

const schema = z.object({
  name: z.string().trim().min(2, 'Укажите имя').max(100),
  identifier: z.string().trim().min(3, 'Укажите почту или телефон').max(150),
  password: z.string().min(PASSWORD_MIN, `Пароль: не короче ${PASSWORD_MIN} символов`).max(128, 'Пароль слишком длинный'),
  consent: z.literal(true, { errorMap: () => ({ message: 'Нужно согласие на обработку персональных данных' }) }),
  website: z.string().max(500).optional(), // ловушка для ботов
});

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail('Запрос отклонён', 403);
  const key = `reg:${clientIp(req)}`;
  if (await isBlocked(key, 10, 60)) return fail('Слишком много попыток. Попробуйте через час или позвоните нам.', 429);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('Проверьте заполнение формы', 400, zodFields(parsed.error.issues));
  const d = parsed.data;
  if (d.website) return NextResponse.json({ ok: true });
  await recordAttempt(key);
  const id = parseIdentifier(d.identifier);
  if (!id) return fail('Проверьте заполнение формы', 400, { identifier: 'Укажите почту или телефон в формате +7 900 000-00-00' });
  try {
    const [u] = await db.insert(users).values({ name: d.name, email: id.email ?? null, phone: id.phone ?? null, passwordHash: await hashPassword(d.password) }).returning({ id: users.id });
    await startSession(u.id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (isUnique(e)) return fail('Такой пользователь уже зарегистрирован. Попробуйте войти или восстановить пароль.', 409, { identifier: 'Уже зарегистрирован' });
    console.error('register failed', e);
    return fail('Не удалось зарегистрироваться. Попробуйте ещё раз.', 500);
  }
}
