import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { settings } from '@/db/schema';
import { getProvider } from './provider';

// Онлайн-оплата работает только когда выполнены ОБА условия:
//  1) на сервере заданы ключи провайдера (.env);
//  2) в админке включён переключатель «Принимать онлайн-оплату» (настройка payments_enabled).
// Выключите любой из них — сайт продолжит принимать заказы с оплатой при получении.
export const PAYMENTS_KEY = 'payments_enabled';

export async function getPaymentState() {
  const configured = getProvider().isConfigured();
  const [r] = await db.select().from(settings).where(eq(settings.key, PAYMENTS_KEY)).limit(1);
  const adminOn = r?.value === '1';
  return { configured, adminOn, active: configured && adminOn };
}
export const paymentsEnabled = async () => (await getPaymentState()).active;
