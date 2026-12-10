import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { orders } from '@/db/schema';
import { ProviderError } from '@/lib/payments/yookassa';
import { PaymentError, startOnlinePayment } from '@/lib/payments/service';
import { clientIp, isBlocked, recordAttempt, sameOrigin } from '@/lib/security';

// «Оплатить заказ»: возвращает ссылку на страницу оплаты. Нужен только неугадываемый токен заказа; сумма берётся из базы.
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  if (!sameOrigin(req)) return NextResponse.json({ error: 'Запрос отклонён' }, { status: 403 });
  const { token } = await params;
  if (!/^[0-9a-f]{32}$/.test(token)) return NextResponse.json({ error: 'Заказ не найден' }, { status: 404 });
  const key = `pay:${clientIp(req)}`;
  if (await isBlocked(key, 10, 10)) return NextResponse.json({ error: 'Слишком много попыток. Подождите несколько минут.' }, { status: 429 });
  await recordAttempt(key);
  const [o] = await db.select({ id: orders.id }).from(orders).where(eq(orders.publicToken, token)).limit(1);
  if (!o) return NextResponse.json({ error: 'Заказ не найден' }, { status: 404 });
  try {
    return NextResponse.json(await startOnlinePayment(o.id));
  } catch (e) {
    if (e instanceof PaymentError) return NextResponse.json({ error: e.message }, { status: 409 });
    console.error('[ОПЛАТА] не удалось создать платёж', e instanceof ProviderError ? e.message : e);
    return NextResponse.json({ error: 'Не удалось перейти к оплате. Попробуйте ещё раз через минуту или позвоните нам.' }, { status: 502 });
  }
}
