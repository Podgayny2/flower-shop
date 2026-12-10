import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { and, eq, gt } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { sessions, users } from '@/db/schema';
import { normPhone } from './order-constants';

const SESSION_DAYS = 30;
const COOKIE = 'sid';
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

// ---- Пароли: scrypt со случайной солью, сравнение за постоянное время ----
function scryptAsync(pw: string, salt: Buffer): Promise<Buffer> {
  return new Promise((res, rej) => scryptCb(pw, salt, 64, { N: 16384, r: 8, p: 1 }, (e, k) => (e ? rej(e) : res(k))));
}
export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  return `scrypt1$${salt.toString('base64')}$${(await scryptAsync(pw, salt)).toString('base64')}`;
}
export async function verifyPassword(pw: string, stored: string) {
  const [alg, s, h] = stored.split('$');
  if (alg !== 'scrypt1' || !s || !h) return false;
  const expected = Buffer.from(h, 'base64');
  const actual = await scryptAsync(pw, Buffer.from(s, 'base64'));
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
let dummy: Promise<string> | null = null;
// Для несуществующего пользователя тоже считаем хэш, чтобы по времени ответа нельзя было узнать, есть ли такой аккаунт.
export async function burnPasswordCheck(pw: string) { dummy ??= hashPassword('dummy-password'); await verifyPassword(pw, await dummy); }

// ---- Логин: почта или телефон ----
export function parseIdentifier(v: string): { email?: string; phone?: string } | null {
  const t = v.trim();
  if (t.includes('@')) { const e = t.toLowerCase(); return z.string().email().max(150).safeParse(e).success ? { email: e } : null; }
  const p = normPhone(t);
  return p ? { phone: p } : null;
}

// ---- Сессии: случайный токен в httpOnly-cookie, в базе только его хэш ----
export async function startSession(userId: number) {
  const token = randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 864e5);
  await db.insert(sessions).values({ userId, tokenHash: sha256(token), expiresAt });
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', expires: expiresAt });
}
export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token && /^[0-9a-f]{64}$/.test(token)) await db.delete(sessions).where(eq(sessions.tokenHash, sha256(token)));
  jar.delete(COOKIE);
}
export const getCurrentUser = cache(async () => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  const [r] = await db.select({ id: users.id, name: users.name, email: users.email, phone: users.phone, role: users.role, sessionId: sessions.id })
    .from(sessions).innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.tokenHash, sha256(token)), gt(sessions.expiresAt, new Date()))).limit(1);
  return r ?? null;
});
export async function requireUser(next = '/account') {
  const u = await getCurrentUser();
  if (!u) redirect(`/login?next=${encodeURIComponent(next)}`);
  return u;
}
