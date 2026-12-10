import { NextResponse } from 'next/server';
import { and, eq, ne } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { sessions, users } from '@/db/schema';
import { getCurrentUser, hashPassword, verifyPassword } from '@/lib/auth';
import { PASSWORD_MIN } from '@/lib/auth-shared';
import { clearAttempts, fail, isBlocked, recordAttempt, sameOrigin } from '@/lib/security';

const schema = z.object({ current: z.string().min(1).max(128), next: z.string().min(PASSWORD_MIN, `Новый пароль: не короче ${PASSWORD_MIN} символов`).max(128) });

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail('Запрос отклонён', 403);
  const u = await getCurrentUser();
  if (!u) return fail('Нужно войти в аккаунт', 401);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Проверьте данные', 400);
  const key = `pw:${u.id}`;
  if (await isBlocked(key, 8, 15)) return fail('Слишком много попыток. Подождите 15 минут.', 429);
  const [row] = await db.select({ h: users.passwordHash }).from(users).where(eq(users.id, u.id)).limit(1);
  if (!row || !(await verifyPassword(parsed.data.current, row.h))) { await recordAttempt(key); return fail('Текущий пароль указан неверно', 400, { current: 'Неверный пароль' }); }
  await db.update(users).set({ passwordHash: await hashPassword(parsed.data.next) }).where(eq(users.id, u.id));
  await db.delete(sessions).where(and(eq(sessions.userId, u.id), ne(sessions.id, u.sessionId))); // выход на других устройствах
  await clearAttempts(key);
  return NextResponse.json({ ok: true });
}
