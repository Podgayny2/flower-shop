'use client';
import { useCallback, useEffect, useState } from 'react';
import { fetchQuote, readCart, writeCart, type Quote } from '@/lib/cart-client';
import { rub } from '@/lib/site';

export default function CartView() {
  const [q, setQ] = useState<Quote | null>(null);
  const [state, setState] = useState<'loading' | 'ok' | 'error'>('loading');

  const load = useCallback(async () => {
    const items = readCart();
    if (!items.length) { setQ({ lines: [], problems: [], subtotalKop: 0, deliveryFeeKop: 0 }); setState('ok'); return; }
    const r = await fetchQuote(items);
    if (r) { setQ(r); setState('ok'); } else setState('error');
  }, []);
  useEffect(() => { load(); }, [load]);

  function change(productId: number, optionId: number | null, fn: (qty: number) => number) {
    writeCart(readCart().map((i) => (i.productId === productId && i.optionId === optionId ? { ...i, qty: Math.max(0, Math.min(99, fn(i.qty))) } : i)).filter((i) => i.qty > 0));
    load();
  }
  const remove = (productId: number, optionId: number | null) => change(productId, optionId, () => 0);

  if (state === 'loading') return <p className="mt-10 text-ink-soft">Загружаем корзину…</p>;
  if (state === 'error' || !q) return <p className="mt-10">Не удалось загрузить корзину. <button className="underline" onClick={load}>Повторить</button></p>;
  if (!q.lines.length && !q.problems.length) return (
    <div className="mt-10"><p className="text-ink-soft">В корзине пока ничего нет.</p><a href="/catalog" className="btn btn-primary mt-6">Перейти в каталог</a></div>
  );
  return (
    <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_22rem]">
      <div>
        {q.problems.map((p) => (
          <div key={`${p.productId}-${p.optionId}`} className="mb-4 flex items-center justify-between gap-4 rounded-xl bg-blush/50 p-4" role="alert">
            <span>{p.message}</span><button className="underline" onClick={() => remove(p.productId, p.optionId)}>Убрать</button>
          </div>
        ))}
        <ul className="divide-y divide-sand border-y border-sand">
          {q.lines.map((l) => (
            <li key={`${l.productId}-${l.optionId}`} className="flex flex-wrap items-center justify-between gap-4 py-5">
              <div className="min-w-0">
                <a href={`/catalog/${l.slug}`} className="font-display text-2xl hover:underline">{l.title}</a>
                {l.optionName && <p className="text-ink-soft">{l.optionName}</p>}
                <p className="text-ink-soft">{rub(l.unitPriceKop)}</p>
              </div>
              <div className="flex items-center gap-4">
                <div className="flex items-center rounded-full border border-sand">
                  <button aria-label="Уменьшить количество" className="h-10 w-10 text-xl" onClick={() => change(l.productId, l.optionId, (n) => n - 1)}>−</button>
                  <span className="w-8 text-center" aria-live="polite">{l.qty}</span>
                  <button aria-label="Увеличить количество" className="h-10 w-10 text-xl" onClick={() => change(l.productId, l.optionId, (n) => n + 1)}>+</button>
                </div>
                <p className="w-24 text-right font-medium">{rub(l.lineTotalKop)}</p>
                <button aria-label={`Удалить ${l.title}`} className="text-ink-soft hover:text-ink" onClick={() => remove(l.productId, l.optionId)}>Удалить</button>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <aside className="h-fit rounded-2xl border border-sand bg-linen p-6">
        <p className="flex justify-between text-lg"><span>Товары</span><span>{rub(q.subtotalKop)}</span></p>
        <p className="mt-1 text-sm text-ink-soft">Доставка считается при оформлении.</p>
        {q.lines.length > 0 && <a href="/checkout" className="btn btn-primary mt-6 w-full">Оформить заказ</a>}
      </aside>
    </div>
  );
}
