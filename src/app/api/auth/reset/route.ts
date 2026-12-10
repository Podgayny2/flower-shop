import { NextResponse } from 'next/server';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { passwordResets, sessions, users } from '@/db/schema';
import { hashPassword, sha256 } from '@/lib/auth';
import { PASSWORD_MIN } from '@/lib/auth-shared';
import { clientIp, fail, isBlocked, recordAttempt, sameOrigin } from '@/lib/security';

const schema = z.object({ token: z.string().regex(/^[0-9a-f]{64}$/), password: z.string().min(PASSWORD_MIN, `Пароль: не короче ${PASSWORD_MIN} символов`).max(128) });

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail('Запрос отклонён', 403);
  const key = `reset:${clientIp(req)}`;
  if (await isBlocked(key, 10, 60)) return fail('Слишком много попыток. Попробуйте через час.', 429);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Проверьте данные', 400);
  await recordAttempt(key);
  const hash = await hashPassword(parsed.data.password);
  const done = await db.transaction(async (tx) => {
    // «используется один раз»: условие usedAt IS NULL в самом UPDATE исключает повторное применение ссылки
    const [r] = await tx.update(passwordResets).set({ usedAt: new Date() })
      .where(and(eq(passwordResets.tokenHash, sha256(parsed.data.token)), isNull(passwordResets.usedAt), gt(passwordResets.expiresAt, new Date())))
      .returning({ userId: passwordResets.userId });
    if (!r) return false;
    await tx.update(users).set({ passwordHash: hash }).where(eq(users.id, r.userId));
    await tx.delete(sessions).where(eq(sessions.userId, r.userId)); // старые входы закрываются
    return true;
  });
  if (!done) return fail('Ссылка недействительна или устарела. Запросите восстановление ещё раз.', 400);
  return NextResponse.json({ ok: true });
}
