import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { userAddresses } from '@/db/schema';
import { getCurrentUser } from '@/lib/auth';
import { fail, sameOrigin } from '@/lib/security';

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req)) return fail('Запрос отклонён', 403);
  const u = await getCurrentUser();
  if (!u) return fail('Нужно войти в аккаунт', 401);
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) return fail('Адрес не найден', 404);
  await db.delete(userAddresses).where(and(eq(userAddresses.id, id), eq(userAddresses.userId, u.id))); // чужие адреса удалить нельзя
  return NextResponse.json({ ok: true });
}
