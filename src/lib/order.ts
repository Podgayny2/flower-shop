import { randomBytes, randomInt } from 'node:crypto';
import { eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { bonusTransactions, orderItems, orders, orderStatusHistory, productOptions, products, settings, stores, users } from '@/db/schema';
import { getBalance, getBonusSettings } from './bonus';
import { paymentsEnabled } from './payments/config';
import { maxBonusUse } from './bonus-math';
import { TIME_SLOTS, normPhone, type CartItem } from './order-constants';

export class OrderError extends Error {
  constructor(message: string, public fields: Record<string, string> = {}) { super(message); }
}

export function irkutskNow() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Irkutsk', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
  const g = (t: string) => parts.find((x) => x.type === t)!.value;
  return { date: `${g('year')}-${g('month')}-${g('day')}`, minutes: (Number(g('hour')) % 24) * 60 + Number(g('minute')) };
}
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

export async function getDeliveryFeeKop(): Promise<number> {
  const [r] = await db.select().from(settings).where(eq(settings.key, 'delivery_fee_kop')).limit(1);
  const n = r ? Number.parseInt(r.value, 10) : 0;
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

// ---- Пересчёт корзины: цены и наличие берутся ТОЛЬКО из базы ----
export type Line = { productId: number; optionId: number | null; slug: string; title: string; optionName: string | null; unitPriceKop: number; qty: number; lineTotalKop: number };
export type Problem = { productId: number; optionId: number | null; message: string };

export async function priceItems(items: CartItem[]) {
  const merged = new Map<string, CartItem>();
  for (const i of items) {
    const k = `${i.productId}:${i.optionId ?? 0}`, c = merged.get(k);
    merged.set(k, c ? { ...c, qty: Math.min(99, c.qty + i.qty) } : { ...i });
  }
  const list = [...merged.values()];
  const lines: Line[] = [], problems: Problem[] = [];
  if (!list.length) return { lines, problems, subtotalKop: 0 };
  const ids = [...new Set(list.map((i) => i.productId))];
  const [ps, os] = await Promise.all([
    db.select().from(products).where(inArray(products.id, ids)),
    db.select().from(productOptions).where(inArray(productOptions.productId, ids)),
  ]);
  for (const it of list) {
    const p = ps.find((x) => x.id === it.productId);
    const bad = (message: string) => problems.push({ productId: it.productId, optionId: it.optionId, message });
    if (!p || p.isHidden) { bad('Товар больше не продаётся.'); continue; }
    if (!p.inStock) { bad(`«${p.title}» сейчас нет в наличии.`); continue; }
    if (p.priceKop === null) { bad(`У товара «${p.title}» пока не указана цена. Позвоните нам, чтобы заказать.`); continue; }
    let opt: (typeof os)[number] | undefined;
    if (it.optionId !== null) { opt = os.find((o) => o.id === it.optionId && o.productId === p.id); if (!opt) { bad(`Выбранная опция для «${p.title}» недоступна.`); continue; } }
    const unit = p.priceKop + (opt?.priceDeltaKop ?? 0);
    lines.push({ productId: p.id, optionId: opt?.id ?? null, slug: p.slug, title: p.title, optionName: opt?.name ?? null, unitPriceKop: unit, qty: it.qty, lineTotalKop: unit * it.qty });
  }
  return { lines, problems, subtotalKop: lines.reduce((s, l) => s + l.lineTotalKop, 0) };
}

// ---- Проверка данных формы ----
const phone = z.string().trim().transform((v, ctx) => { const n = normPhone(v); if (!n) { ctx.addIssue({ code: 'custom', message: 'Укажите телефон в формате +7 900 000-00-00' }); return z.NEVER; } return n; });
const optPhone = z.string().trim().max(30).default('').transform((v, ctx) => { if (!v) return ''; const n = normPhone(v); if (!n) { ctx.addIssue({ code: 'custom', message: 'Телефон получателя указан неверно' }); return z.NEVER; } return n; });

export const orderSchema = z.object({
  items: z.array(z.object({ productId: z.number().int().positive(), optionId: z.number().int().positive().nullable(), qty: z.number().int().min(1).max(99) })).min(1, 'Корзина пуста').max(50),
  name: z.string().trim().min(2, 'Укажите имя').max(100),
  phone,
  email: z.string().trim().max(150).default('').refine((v) => v === '' || z.string().email().safeParse(v).success, 'Проверьте адрес почты'),
  deliveryType: z.enum(['courier', 'pickup']),
  storeId: z.number().int().positive().nullable().default(null),
  address: z.string().trim().max(250).default(''),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Выберите дату'),
  time: z.enum(TIME_SLOTS, { errorMap: () => ({ message: 'Выберите время' }) }),
  recipientName: z.string().trim().max(100).default(''),
  recipientPhone: optPhone,
  cardText: z.string().trim().max(300, 'Открытка: не больше 300 символов').default(''),
  comment: z.string().trim().max(500, 'Комментарий: не больше 500 символов').default(''),
  consent: z.literal(true, { errorMap: () => ({ message: 'Нужно согласие на обработку персональных данных' }) }),
  bonusUse: z.number().int().min(0).max(1_000_000).default(0), // сколько бонусов списать
  paymentMethod: z.enum(['online', 'on_receipt']).default('on_receipt'), // online доступен только при включённой онлайн-оплате
  website: z.string().max(500).optional(), // ловушка для ботов: человек это поле не видит
}).superRefine((v, ctx) => {
  if (v.deliveryType === 'courier' && v.address.length < 5) ctx.addIssue({ code: 'custom', path: ['address'], message: 'Укажите адрес доставки' });
  if (v.deliveryType === 'pickup' && !v.storeId) ctx.addIssue({ code: 'custom', path: ['storeId'], message: 'Выберите магазин' });
});
export type OrderInput = z.infer<typeof orderSchema>;

const isUnique = (e: unknown) => (e as { code?: string; cause?: { code?: string } })?.code === '23505' || (e as { cause?: { code?: string } })?.cause?.code === '23505';

export async function createOrder(input: OrderInput, userId: number | null = null) {
  const { lines, problems, subtotalKop } = await priceItems(input.items);
  if (problems.length) throw new OrderError(problems.map((p) => p.message).join(' '));

  const now = irkutskNow();
  if (input.date < now.date || input.date > addDays(now.date, 60)) throw new OrderError('Выберите дату в ближайшие 60 дней.', { date: 'Недоступная дата' });
  if (input.date === now.date) {
    const end = input.time.split('–')[1].split(':').map(Number);
    if (now.minutes >= end[0] * 60 + end[1]) throw new OrderError('Это время сегодня уже прошло.', { time: 'Выберите более позднее время' });
  }
  if (input.deliveryType === 'pickup') {
    const [st] = await db.select().from(stores).where(eq(stores.id, input.storeId!)).limit(1);
    if (!st || !st.isActive) throw new OrderError('Выбранный магазин недоступен.', { storeId: 'Выберите магазин' });
  }
  const deliveryFeeKop = input.deliveryType === 'courier' ? await getDeliveryFeeKop() : 0;
  const bs = await getBonusSettings();
  if (input.bonusUse > 0 && !userId) throw new OrderError('Чтобы списать бонусы, войдите в аккаунт.', { bonusUse: 'Войдите в аккаунт' });
  const cap = maxBonusUse(subtotalKop, bs.maxPayBps);
  if (input.bonusUse > cap) throw new OrderError(`Бонусами можно оплатить не больше ${cap} ₽ от стоимости товаров.`, { bonusUse: `Не больше ${cap}` });
  const totalKop = subtotalKop + deliveryFeeKop - input.bonusUse * 100;
  let paymentMethod: 'online' | 'on_receipt' = input.paymentMethod;
  if (paymentMethod === 'online') {
    if (!(await paymentsEnabled())) throw new OrderError('Онлайн-оплата сейчас недоступна. Выберите оплату при получении.', { paymentMethod: 'Онлайн-оплата недоступна' });
    if (totalKop < 100) paymentMethod = 'on_receipt'; // заказ полностью оплачен бонусами: платить деньгами нечего
  }
  const yymmdd = now.date.slice(2).replaceAll('-', '');

  for (let attempt = 0; ; attempt++) {
    try {
      return await db.transaction(async (tx) => {
        if (userId && input.bonusUse > 0) {
          // Блокируем строку покупателя: два одновременных заказа не смогут потратить одни и те же бонусы дважды.
          await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for('update');
          if (input.bonusUse > (await getBalance(tx, userId))) throw new OrderError('На балансе недостаточно бонусов.', { bonusUse: 'Недостаточно бонусов' });
        }
        const [o] = await tx.insert(orders).values({
          number: `${yymmdd}-${randomInt(10000, 100000)}`, publicToken: randomBytes(16).toString('hex'), userId,
          customerName: input.name, phone: input.phone, email: input.email || null,
          deliveryType: input.deliveryType, storeId: input.deliveryType === 'pickup' ? input.storeId : null,
          address: input.deliveryType === 'courier' ? input.address : '', deliveryDate: input.date, deliveryTime: input.time,
          recipientName: input.recipientName, recipientPhone: input.recipientPhone, cardText: input.cardText, comment: input.comment,
          paymentMethod, subtotalKop, deliveryFeeKop, totalKop, bonusUsed: input.bonusUse, bonusAccrualBps: userId ? bs.accrualBps : 0, consentAt: new Date(),
        }).returning({ id: orders.id, number: orders.number, publicToken: orders.publicToken, paymentMethod: orders.paymentMethod });
        await tx.insert(orderItems).values(lines.map((l) => ({ orderId: o.id, productId: l.productId, title: l.title, optionName: l.optionName, unitPriceKop: l.unitPriceKop, qty: l.qty, lineTotalKop: l.lineTotalKop })));
        await tx.insert(orderStatusHistory).values({ orderId: o.id, status: 'new', comment: 'Заказ оформлен на сайте' });
        if (userId && input.bonusUse > 0) await tx.insert(bonusTransactions).values({ userId, orderId: o.id, amount: -input.bonusUse, kind: 'redeem', comment: `Оплата заказа № ${o.number}` });
        return o;
      });
    } catch (e) { if (isUnique(e) && attempt < 4) continue; throw e; }
  }
}

export async function getOrderByToken(token: string) {
  if (!/^[0-9a-f]{32}$/.test(token)) return null;
  const [o] = await db.select().from(orders).where(eq(orders.publicToken, token)).limit(1);
  if (!o) return null;
  const [items, [store]] = await Promise.all([
    db.select().from(orderItems).where(eq(orderItems.orderId, o.id)).orderBy(orderItems.id),
    o.storeId ? db.select().from(stores).where(eq(stores.id, o.storeId)).limit(1) : Promise.resolve([]),
  ]);
  return { ...o, items, store: store ?? null };
}
