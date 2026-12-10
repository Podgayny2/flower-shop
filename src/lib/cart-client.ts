'use client';
import type { CartItem } from './order-constants';

// Корзина лежит в браузере. Цены в ней НЕ хранятся: сервер каждый раз считает их заново.
export const CART_EVENT = 'cart:changed';
export function readCart(): CartItem[] {
  try {
    const v = JSON.parse(localStorage.getItem('cart') || '[]');
    return Array.isArray(v) ? v.filter((i) => Number.isInteger(i?.productId) && Number.isInteger(i?.qty) && i.qty > 0).map((i) => ({ productId: i.productId, optionId: Number.isInteger(i.optionId) ? i.optionId : null, qty: Math.min(99, i.qty) })) : [];
  } catch { return []; }
}
export function writeCart(items: CartItem[]) {
  try { localStorage.setItem('cart', JSON.stringify(items)); } catch {}
  window.dispatchEvent(new Event(CART_EVENT));
}
export type Quote = {
  lines: { productId: number; optionId: number | null; slug: string; title: string; optionName: string | null; unitPriceKop: number; qty: number; lineTotalKop: number }[];
  problems: { productId: number; optionId: number | null; message: string }[];
  subtotalKop: number; deliveryFeeKop: number;
  bonus?: { loggedIn: boolean; balance: number; maxUse: number; accrualBps: number };
  onlinePayment?: boolean; // включена ли онлайн-оплата (админка + ключи на сервере)
};
export async function fetchQuote(items: CartItem[]): Promise<Quote | null> {
  try {
    const r = await fetch('/api/cart/quote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items }) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}
