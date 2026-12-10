import { NextResponse } from 'next/server';
import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { userAddresses } from '@/db/schema';
import { getCurrentUser } from '@/lib/auth';
import { fail, sameOrigin, zodFields } from '@/lib/security';

const schema = z.object({ label: z.string().trim().max(50).default(''), address: z.string().trim().min(5, 'Укажите адрес').max(250) });

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail('Запрос отклонён', 403);
  const u = await getCurrentUser();
  if (!u) return fail('Нужно войти в аккаунт', 401);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('Проверьте адрес', 400, zodFields(parsed.error.issues));
  const [c] = await db.select({ n: sql<number>`count(*)::int` }).from(userAddresses).where(eq(userAddresses.userId, u.id));
  if ((c?.n ?? 0) >= 10) return fail('Можно сохранить не больше 10 адресов. Удалите ненужные.', 409);
  const [row] = await db.insert(userAddresses).values({ userId: u.id, ...parsed.data }).returning({ id: userAddresses.id });
  return NextResponse.json({ id: row.id });
}
