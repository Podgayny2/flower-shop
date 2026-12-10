import { NextResponse } from 'next/server';
import { and, eq, gt, lt, sql } from 'drizzle-orm';
import { db } from '@/db';
import { authAttempts } from '@/db/schema';

// Защита от CSRF: запрос должен прийти с этого же сайта.
export function sameOrigin(req: Request) {
  try { const o = req.headers.get('origin'); return !!o && new URL(o).host === req.headers.get('host'); } catch { return false; }
}
// Адрес клиента берём из X-Real-IP, который выставляет nginx (proxy_set_header X-Real-IP $remote_addr).
// Первый элемент X-Forwarded-For подделывается клиентом, поэтому он только запасной вариант.
export function clientIp(req: Request) {
  return req.headers.get('x-real-ip')?.trim() || req.headers.get('x-forwarded-for')?.split(',').pop()?.trim() || 'unknown';
}
export const isUnique = (e: unknown) => (e as { code?: string })?.code === '23505' || (e as { cause?: { code?: string } })?.cause?.code === '23505';
export const fail = (error: string, status = 400, fields: Record<string, string> = {}) => NextResponse.json({ error, fields }, { status });
export function zodFields(issues: { path: (string | number)[]; message: string }[]) {
  const out: Record<string, string> = {};
  for (const i of issues) out[String(i.path[0] ?? 'form')] ??= i.message;
  return out;
}

// Ограничение частоты через базу: работает при нескольких процессах и после перезапуска.
export async function isBlocked(key: string, max: number, minutes: number) {
  const since = new Date(Date.now() - minutes * 60_000);
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(authAttempts).where(and(eq(authAttempts.key, key), gt(authAttempts.createdAt, since)));
  return (r?.n ?? 0) >= max;
}
export async function recordAttempt(key: string) {
  await db.insert(authAttempts).values({ key });
  if (Math.random() < 0.02) await db.delete(authAttempts).where(lt(authAttempts.createdAt, new Date(Date.now() - 864e5)));
}
export async function clearAttempts(key: string) { await db.delete(authAttempts).where(eq(authAttempts.key, key)); }
