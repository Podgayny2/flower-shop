'use client';
import { useEffect, useState } from 'react';
import { CART_EVENT, readCart } from '@/lib/cart-client';

export default function CartLink() {
  const [n, setN] = useState(0);
  useEffect(() => {
    const upd = () => setN(readCart().reduce((s, i) => s + i.qty, 0));
    upd();
    window.addEventListener(CART_EVENT, upd); window.addEventListener('storage', upd);
    return () => { window.removeEventListener(CART_EVENT, upd); window.removeEventListener('storage', upd); };
  }, []);
  return <a href="/cart" className="rounded-full border border-sand px-4 py-2 hover:bg-linen">Корзина{n > 0 ? ` (${n})` : ''}</a>;
}
