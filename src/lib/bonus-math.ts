// Расчёты бонусов без доступа к базе: одни и те же формулы на сервере и в браузере. Деньги — в копейках, бонусы — в целых (1 бонус = 1 ₽).
// Проценты хранятся в «базисных пунктах»: 500 = 5%, это исключает ошибки округления дробных чисел.
export const DEFAULT_ACCRUAL_BPS = 500;  // 5% начисление
export const DEFAULT_MAX_PAY_BPS = 3000; // 30% — максимум оплаты бонусами

export function pctToBps(v: string | null | undefined, fallback: number): number {
  const n = Number.parseFloat((v ?? '').replace(',', '.'));
  return Number.isFinite(n) && n >= 0 && n <= 100 ? Math.round(n * 100) : fallback;
}
// Сколько бонусов можно списать в заказе на сумму товаров subtotalKop (не больше процента от товаров и не больше баланса).
export function maxBonusUse(subtotalKop: number, maxPayBps: number, balance = Number.POSITIVE_INFINITY): number {
  return Math.max(0, Math.min(balance, Math.floor((subtotalKop * maxPayBps) / 1_000_000)));
}
// Начисление считается с суммы товаров, фактически оплаченной деньгами (без доставки и без части, оплаченной бонусами).
export function accrualFor(subtotalKop: number, bonusUsed: number, bps: number): number {
  return Math.max(0, Math.floor((Math.max(0, subtotalKop - bonusUsed * 100) * bps) / 1_000_000));
}
