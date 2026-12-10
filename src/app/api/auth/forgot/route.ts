import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { passwordResets, users } from '@/db/schema';
import { parseIdentifier, sha256 } from '@/lib/auth';
import { sendMail } from '@/lib/mailer';
import { clientIp, fail, isBlocked, recordAttempt, sameOrigin } from '@/lib/security';

const schema = z.object({ identifier: z.string().trim().min(3).max(150) });

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail('Запрос отклонён', 403);
  const key = `forgot:${clientIp(req)}`;
  if (await isBlocked(key, 5, 60)) return fail('Слишком много запросов. Попробуйте через час.', 429);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('Укажите почту или телефон', 400);
  await recordAttempt(key);
  const id = parseIdentifier(parsed.data.identifier);
  // Ответ всегда одинаковый, чтобы нельзя было узнать, зарегистрирован ли адрес.
  const reply = NextResponse.json({ ok: true });
  if (!id?.email) return reply; // восстановление работает через почту
  const [u] = await db.select().from(users).where(eq(users.email, id.email)).limit(1);
  if (!u?.email) return reply;
  const token = randomBytes(32).toString('hex');
  await db.insert(passwordResets).values({ userId: u.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 3600_000) });
  const base = (process.env.SITE_URL || new URL(req.url).origin).replace(/\/$/, '');
  void sendMail({ to: u.email, subject: 'Восстановление доступа', text: `Здравствуйте, ${u.name}!\n\nЧтобы задать новый пароль, перейдите по ссылке (действует 1 час):\n${base}/reset/${token}\n\nЕсли вы не запрашивали восстановление, просто проигнорируйте это письмо.` }); // в фоне: время ответа не зависит от того, зарегистрирован ли адрес
  return reply;
}
