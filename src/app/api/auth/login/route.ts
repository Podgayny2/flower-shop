import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { users } from '@/db/schema';
import { burnPasswordCheck, parseIdentifier, startSession, verifyPassword } from '@/lib/auth';
import { clearAttempts, clientIp, fail, isBlocked, recordAttempt, sameOrigin } from '@/lib/security';

const schema = z.object({ identifier: z.string().trim().min(3).max(150), password: z.string().min(1).max(128) });
const BAD = 'Неверная почта, телефон или пароль';

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail('Запрос отклонён', 403);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(BAD, 400);
  const { identifier, password } = parsed.data;
  const id = parseIdentifier(identifier);
  const ipKey = `login-ip:${clientIp(req)}`, idKey = `login-id:${(id?.email ?? id?.phone ?? identifier).toLowerCase()}`;
  // не больше 8 неудачных попыток на один логин и 30 с одного адреса за 15 минут
  if ((await isBlocked(idKey, 8, 15)) || (await isBlocked(ipKey, 30, 15))) return fail('Слишком много попыток входа. Подождите 15 минут.', 429);
  const [u] = id ? await db.select().from(users).where(id.email ? eq(users.email, id.email) : eq(users.phone, id.phone!)).limit(1) : [];
  const ok = u ? await verifyPassword(password, u.passwordHash) : (await burnPasswordCheck(password), false);
  if (!u || !ok) { await Promise.all([recordAttempt(idKey), recordAttempt(ipKey)]); return fail(BAD, 401); }
  await clearAttempts(idKey);
  await startSession(u.id);
  return NextResponse.json({ ok: true });
}
