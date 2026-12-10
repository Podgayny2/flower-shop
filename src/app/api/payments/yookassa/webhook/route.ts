import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getProvider } from '@/lib/payments/provider';
import { YOOKASSA_IP_RANGES, ipInRanges, parseWebhook } from '@/lib/payments/pure';
import { processWebhook } from '@/lib/payments/service';
import { clientIp } from '@/lib/security';

// Адрес для настроек ЮKassa: https://ВАШ-САЙТ/api/payments/yookassa/webhook?key=<PAYMENTS_WEBHOOK_SECRET>
// События: payment.succeeded и payment.canceled. Обработка не зависит от переключателя в админке:
// если платёж уже создан, его итог нужно записать даже при выключенной оплате.
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export async function POST(req: Request) {
  if (!getProvider().isConfigured()) return NextResponse.json({ error: 'not configured' }, { status: 503 });
  const secret = process.env.PAYMENTS_WEBHOOK_SECRET?.trim();
  if (secret && !same(new URL(req.url).searchParams.get('key') ?? '', secret)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  if (process.env.YOOKASSA_WEBHOOK_IP_CHECK === '1' && !ipInRanges(clientIp(req), YOOKASSA_IP_RANGES)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const n = parseWebhook(await req.json().catch(() => null));
  if (!n) return NextResponse.json({ error: 'bad request' }, { status: 400 });
  try {
    return NextResponse.json({ ok: true, result: await processWebhook(n.event, n.paymentId) });
  } catch (e) {
    console.error('[ОПЛАТА] ошибка обработки уведомления', n.event, n.paymentId, e);
    return NextResponse.json({ error: 'try later' }, { status: 500 }); // не 2xx → ЮKassa пришлёт уведомление повторно
  }
}
