import { desc, eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import { bonusTransactions } from '@/db/schema';
import { requireUser } from '@/lib/auth';
import { getBonusSettings } from '@/lib/bonus';

const KINDS: Record<string, string> = { accrual: 'Начисление за заказ', redeem: 'Списание при оплате заказа', manual: 'Корректировка администратором', expire: 'Сгорание бонусов' };
const fmt = (n: number) => `${n > 0 ? '+' : ''}${new Intl.NumberFormat('ru-RU').format(n)}`;

export default async function BonusesPage() {
  const u = await requireUser('/account/bonuses');
  const [[bal], history, rules] = await Promise.all([
    db.select({ n: sql<number>`coalesce(sum(${bonusTransactions.amount}), 0)::int` }).from(bonusTransactions).where(eq(bonusTransactions.userId, u.id)),
    db.select().from(bonusTransactions).where(eq(bonusTransactions.userId, u.id)).orderBy(desc(bonusTransactions.createdAt), desc(bonusTransactions.id)).limit(200),
    getBonusSettings(),
  ]);
  return (
    <div className="max-w-2xl">
      <p className="text-ink-soft">Ваш бонусный баланс</p>
      <p className="mt-1 font-display text-6xl">{new Intl.NumberFormat('ru-RU').format(bal?.n ?? 0)} <span className="text-2xl text-ink-soft">бонусов</span></p>
      <p className="mt-2 text-ink-soft">1 бонус = 1 рубль. Мы начисляем {rules.accrualBps / 100}% от стоимости товаров после выполнения заказа. Бонусами можно оплатить до {rules.maxPayBps / 100}% стоимости товаров (доставка бонусами не оплачивается).</p>
      <h2 className="mb-4 mt-12 text-3xl">История операций</h2>
      {!history.length ? <p className="text-ink-soft">Операций пока не было.</p> : (
        <ul className="divide-y divide-sand border-y border-sand">
          {history.map((h) => (
            <li key={h.id} className="flex items-baseline justify-between gap-4 py-3">
              <span>{KINDS[h.kind] ?? h.kind}{h.comment ? ` — ${h.comment}` : ''}<span className="block text-sm text-ink-soft">{h.createdAt.toLocaleDateString('ru-RU', { timeZone: 'Asia/Irkutsk' })}</span></span>
              <span className={`text-xl ${h.amount < 0 ? 'text-ink-soft' : 'text-sage-dark'}`}>{fmt(h.amount)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
