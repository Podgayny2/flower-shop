'use client';
// Один запрос «кто я» на загрузку страницы: им пользуются шапка, кнопка «В избранное» и форма заказа.
export type Me = { user: { name: string; email: string | null; phone: string | null } | null; favorites: number[]; addresses: { id: number; label: string; address: string }[] };
let cached: Promise<Me> | null = null;
export function getMe(): Promise<Me> {
  cached ??= fetch('/api/auth/me').then((r) => r.json() as Promise<Me>).catch(() => ({ user: null, favorites: [], addresses: [] }));
  return cached;
}
