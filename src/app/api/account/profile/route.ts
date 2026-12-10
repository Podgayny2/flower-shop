import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { users } from '@/db/schema';
import { getCurrentUser } from '@/lib/auth';
import { normPhone } from '@/lib/order-constants';
import { fail, isUnique, sameOrigin, zodFields } from '@/lib/security';

const schema = z.object({
  name: z.string().trim().min(2, 'Укажите имя').max(100),
  email: z.string().trim().max(150).refine((v) => v === '' || z.string().email().safeParse(v).success, 'Проверьте адрес почты'),
  phone: z.string().trim().max(30).refine((v) => v === '' || normPhone(v) !== null, 'Телефон в формате +7 900 000-00-00'),
});

export async function PATCH(req: Request) {
  if (!sameOrigin(req)) return fail('Запрос отклонён', 403);
  const u = await getCurrentUser();
  if (!u) return fail('Нужно войти в аккаунт', 401);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('Проверьте заполнение формы', 400, zodFields(parsed.error.issues));
  const email = parsed.data.email ? parsed.data.email.toLowerCase() : null;
  const phone = parsed.data.phone ? normPhone(parsed.data.phone) : null;
  if (!email && !phone) return fail('Оставьте хотя бы один способ входа: почту или телефон', 400, { email: 'Укажите почту или телефон' });
  try {
    await db.update(users).set({ name: parsed.data.name, email, phone }).where(eq(users.id, u.id));
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (isUnique(e)) return fail('Эта почта или этот телефон уже используются в другом аккаунте', 409);
    console.error('profile update failed', e);
    return fail('Не удалось сохранить. Попробуйте ещё раз.', 500);
  }
}
