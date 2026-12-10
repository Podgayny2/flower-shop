import { NextResponse } from 'next/server';
import { OrderError, createOrder, orderSchema } from '@/lib/order';
import { getCurrentUser } from '@/lib/auth';
import { notifyInBackground } from '@/lib/notify';
import { clientIp, sameOrigin } from '@/lib/security';

// Простое ограничение частоты (в памяти процесса): не больше 5 заказов за 10 минут с одного IP.
const hits = new Map<string, number[]>();
function limited(ip: string) {
  if (hits.size > 5000) { const t = Date.now(); for (const [k, v] of hits) if (!v.some((x) => t - x < 600_000)) hits.delete(k); } // чистим старые записи, чтобы память не росла
  const now = Date.now(), recent = (hits.get(ip) ?? []).filter((t) => now - t < 600_000);
  if (recent.length >= 5) { hits.set(ip, recent); return true; }
  recent.push(now); hits.set(ip, recent); return false;
}

export async function POST(req: Request) {
  // Защита от CSRF: запрос должен прийти с этого же сайта.
  if (!sameOrigin(req)) return NextResponse.json({ error: 'Запрос отклонён' }, { status: 403 });
  const ip = clientIp(req);
  if (limited(ip)) return NextResponse.json({ error: 'Слишком много заказов подряд. Попробуйте через несколько минут или позвоните нам.' }, { status: 429 });

  const parsed = orderSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const i of parsed.error.issues) fields[String(i.path[0] ?? 'form')] ??= i.message;
    return NextResponse.json({ error: 'Проверьте заполнение формы', fields }, { status: 400 });
  }
  if (parsed.data.website) return NextResponse.json({ ok: true }); // бот: делаем вид, что всё хорошо, ничего не сохраняя
  try {
    const user = await getCurrentUser();
    const o = await createOrder(parsed.data, user?.id ?? null);
    notifyInBackground('order_created', o.id); // администратору (и клиенту на почту); сбой уведомления заказ не отменяет
    return NextResponse.json({ number: o.number, token: o.publicToken, paymentMethod: o.paymentMethod });
  } catch (e) {
    if (e instanceof OrderError) return NextResponse.json({ error: e.message, fields: e.fields }, { status: 409 });
    console.error('createOrder failed', e);
    return NextResponse.json({ error: 'Не удалось оформить заказ. Попробуйте ещё раз или позвоните нам.' }, { status: 500 });
  }
}
