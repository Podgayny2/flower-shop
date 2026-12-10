import { NextResponse } from 'next/server';
import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { favorites, products } from '@/db/schema';
import { getCurrentUser } from '@/lib/auth';
import { fail, sameOrigin } from '@/lib/security';

const body = z.union([
  z.object({ productId: z.number().int().positive(), on: z.boolean() }), // поставить/снять «избранное»
  z.object({ ids: z.array(z.number().int().positive()).max(200) }),       // перенос избранного гостя после входа
]);

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail('Запрос отклонён', 403);
  const u = await getCurrentUser();
  if (!u) return fail('Нужно войти в аккаунт', 401);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('Некорректный запрос', 400);
  const d = parsed.data;
  if ('productId' in d) {
    if (!d.on) await db.delete(favorites).where(and(eq(favorites.userId, u.id), eq(favorites.productId, d.productId)));
    else {
      const [p] = await db.select({ id: products.id }).from(products).where(and(eq(products.id, d.productId), eq(products.isHidden, false))).limit(1);
      if (!p) return fail('Товар не найден', 404);
      await db.insert(favorites).values({ userId: u.id, productId: p.id }).onConflictDoNothing();
    }
  } else if (d.ids.length) {
    const ok = await db.select({ id: products.id }).from(products).where(and(inArray(products.id, d.ids), eq(products.isHidden, false)));
    if (ok.length) await db.insert(favorites).values(ok.map((p) => ({ userId: u.id, productId: p.id }))).onConflictDoNothing();
  }
  return NextResponse.json({ ok: true });
}
