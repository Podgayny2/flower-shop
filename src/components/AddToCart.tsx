'use client';
import { useState } from 'react';
import { rub } from '@/lib/site';
import { readCart, writeCart } from '@/lib/cart-client';

type Opt = { id: number; name: string; priceDeltaKop: number };

export default function AddToCart({ productId, basePriceKop, options, inStock }: { productId: number; basePriceKop: number | null; options: Opt[]; inStock: boolean }) {
  const [opt, setOpt] = useState<number | null>(options[0]?.id ?? null);
  const [qty, setQty] = useState(1);
  const [done, setDone] = useState(false);
  const delta = options.find((o) => o.id === opt)?.priceDeltaKop ?? 0;
  const total = basePriceKop === null ? null : (basePriceKop + delta) * qty;

  function add() {
    const cart = readCart();
    const hit = cart.find((i) => i.productId === productId && i.optionId === opt);
    if (hit) hit.qty = Math.min(hit.qty + qty, 99); else cart.push({ productId, optionId: opt, qty });
    writeCart(cart);
    setDone(true);
  }
  if (!inStock) return <p className="rounded-xl bg-linen p-4">Сейчас нет в наличии. Позвоните, и мы подскажем похожий вариант.</p>;
  return (
    <div className="space-y-5">
      {options.length > 0 && (
        <fieldset>
          <legend className="mb-2 font-medium">Дополнительно</legend>
          <div className="space-y-2">
            {options.map((o) => (
              <label key={o.id} className="flex cursor-pointer items-center gap-3">
                <input type="radio" name="opt" checked={opt === o.id} onChange={() => { setOpt(o.id); setDone(false); }} className="accent-sage" />
                <span>{o.name}{o.priceDeltaKop ? ` (+${rub(o.priceDeltaKop)})` : ''}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center rounded-full border border-sand">
          <button type="button" aria-label="Уменьшить количество" className="h-11 w-11 text-xl" onClick={() => { setQty(Math.max(1, qty - 1)); setDone(false); }}>−</button>
          <span className="w-8 text-center" aria-live="polite">{qty}</span>
          <button type="button" aria-label="Увеличить количество" className="h-11 w-11 text-xl" onClick={() => { setQty(Math.min(99, qty + 1)); setDone(false); }}>+</button>
        </div>
        <button type="button" onClick={add} className="btn btn-primary">{total === null ? 'В корзину' : `В корзину, ${rub(total)}`}</button>
      </div>
      {done && <p role="status" className="text-sage-dark">Добавлено в корзину. <a href="/cart" className="underline">Перейти в корзину</a></p>}
    </div>
  );
}
