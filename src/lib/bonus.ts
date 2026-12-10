import { eq, inArray, sql } from 'drizzle-orm';
import { db } from '@/db';
import { bonusTransactions, settings, users } from '@/db/schema';
import { UserError } from './admin-utils';
import { DEFAULT_ACCRUAL_BPS, DEFAULT_MAX_PAY_BPS, pctToBps } from './bonus-math';

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type DbLike = typeof db | Tx;

// Правила берутся из таблицы settings (на Этапе 7 их можно будет менять в админке). Нет значения — действуют значения по умолчанию.
export async function getBonusSettings() {
  const rows = await db.select().from(settings).where(inArray(settings.key, ['bonus_accrual_percent', 'bonus_max_pay_percent']));
  const m = new Map(rows.map((r) => [r.key, r.value]));
  return { accrualBps: pctToBps(m.get('bonus_accrual_percent'), DEFAULT_ACCRUAL_BPS), maxPayBps: pctToBps(m.get('bonus_max_pay_percent'), DEFAULT_MAX_PAY_BPS) };
}

export async function getBalance(d: DbLike, userId: number): Promise<number> {
  const [r] = await d.select({ n: sql<number>`coalesce(sum(${bonusTransactions.amount}), 0)::int` }).from(bonusTransactions).where(eq(bonusTransactions.userId, userId));
  return r?.n ?? 0;
}

// Ручное начисление (amount > 0) или списание (amount < 0). Баланс не может стать отрицательным.
export async function adjustBonuses(userId: number, amount: number, comment: string, createdBy: number | null = null) {
  if (!Number.isInteger(amount) || amount === 0 || Math.abs(amount) > 1_000_000) throw new UserError('Сумма должна быть ненулевым целым числом');
  if (!comment.trim()) throw new UserError('Укажите причину корректировки');
  return db.transaction(async (tx) => {
    const [u] = await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for('update');
    if (!u) throw new UserError('Пользователь не найден');
    const balance = await getBalance(tx, userId);
    if (balance + amount < 0) throw new UserError(`Нельзя списать ${-amount}: на балансе только ${balance}`);
    await tx.insert(bonusTransactions).values({ userId, amount, kind: 'manual', comment: comment.trim().slice(0, 300), createdBy });
    return balance + amount;
  });
}
