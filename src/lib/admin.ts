import { notFound, redirect } from 'next/navigation';
import { inArray, sql } from 'drizzle-orm';
import { db } from '@/db';
import { settings } from '@/db/schema';
import { getCurrentUser } from './auth';
import { UserError } from './admin-utils';
import { can, isStaff, type Perm } from './permissions';

// Единая проверка доступа. Роль берётся из базы при КАЖДОМ запросе, поэтому снятие роли действует сразу.
// Не вошёл → на страницу входа; вошёл как покупатель → «404» (существование админки не раскрываем); нет права → назад с сообщением.
export async function requireStaff(perm: Perm = 'orders.view', next = '/admin') {
  const u = await getCurrentUser();
  if (!u) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (!isStaff(u.role)) notFound();
  if (!can(u.role, perm)) redirect('/admin?err=' + encodeURIComponent('Недостаточно прав для этого действия'));
  return u;
}

export function flash(path: string, kind: 'ok' | 'err', msg: string): never {
  redirect(`${path}${path.includes('?') ? '&' : '?'}${kind}=${encodeURIComponent(msg.slice(0, 300))}`);
}
// Выполняет действие; понятные ошибки (UserError) показывает пользователю, прочие пишет в журнал и показывает общим текстом.
// Действие может вернуть сообщение или {to, msg}, чтобы после успеха открыть другую страницу (например, созданный товар).
export async function run(path: string, okMsg: string, fn: () => Promise<string | { to: string; msg: string } | void>): Promise<never> {
  let msg = okMsg;
  try { const r = await fn(); if (typeof r === 'string') msg = r; else if (r) { path = r.to; msg = r.msg; } }
  catch (e) {
    if (e instanceof UserError) flash(path, 'err', e.message);
    console.error('admin action failed', e);
    flash(path, 'err', 'Не удалось сохранить. Попробуйте ещё раз; если повторится — смотрите журнал сервера.');
  }
  flash(path, 'ok', msg);
}

export async function getSettings<K extends string>(keys: readonly K[]): Promise<Record<K, string | undefined>> {
  const rows = await db.select().from(settings).where(inArray(settings.key, [...keys]));
  const m = new Map(rows.map((r) => [r.key, r.value]));
  return Object.fromEntries(keys.map((k) => [k, m.get(k)])) as Record<K, string | undefined>;
}
export async function setSettings(values: Record<string, string>) {
  for (const [key, value] of Object.entries(values)) {
    await db.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value: sql`excluded.value` } });
  }
}
export const CONTENT_KEYS = ['delivery_fee_kop', 'home_hero_title', 'home_hero_text', 'home_offers', 'delivery_info', 'contact_email'] as const;
