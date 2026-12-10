import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import { getBalance, getBonusSettings } from '@/lib/bonus';
import { maxBonusUse } from '@/lib/bonus-math';
import { getDeliveryFeeKop, priceItems } from '@/lib/order';
import { paymentsEnabled } from '@/lib/payments/config';

const body = z.object({ items: z.array(z.object({ productId: z.number().int().positive(), optionId: z.number().int().positive().nullable(), qty: z.number().int().min(1).max(99) })).max(50) });

export async function POST(req: Request) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Некорректная корзина' }, { status: 400 });
  const { lines, problems, subtotalKop } = await priceItems(parsed.data.items);
  const [user, bs] = await Promise.all([getCurrentUser(), getBonusSettings()]);
  const balance = user ? await getBalance(db, user.id) : 0;
  const bonus = { loggedIn: !!user, balance, maxUse: user ? maxBonusUse(subtotalKop, bs.maxPayBps, balance) : 0, accrualBps: bs.accrualBps };
  return NextResponse.json({ lines, problems, subtotalKop, deliveryFeeKop: await getDeliveryFeeKop(), bonus, onlinePayment: await paymentsEnabled() });
}
