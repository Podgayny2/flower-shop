'use client';
import { useEffect, useState } from 'react';
import { fetchQuote, readCart, writeCart, type Quote } from '@/lib/cart-client';
import { getMe } from '@/lib/session-client';
import { TIME_SLOTS } from '@/lib/order-constants';
import { accrualFor } from '@/lib/bonus-math';
import { rub } from '@/lib/site';

type StoreOpt = { id: number; name: string; address: string; floor: string | null; hours: string };
const field = 'w-full rounded-xl border border-sand bg-milk px-4 py-3';

export default function CheckoutForm({ stores, today }: { stores: StoreOpt[]; today: string }) {
  const [q, setQ] = useState<Quote | null>(null);
  const [step, setStep] = useState<'form' | 'review'>('form');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ error: string; fields: Record<string, string> } | null>(null);
  const [f, setF] = useState({ name: '', phone: '', email: '', deliveryType: 'pickup', storeId: stores[0]?.id ?? 0, address: '', date: today, time: '', otherRecipient: false, paymentMethod: 'on_receipt' as 'online' | 'on_receipt', recipientName: '', recipientPhone: '', cardText: '', comment: '', consent: false, website: '' });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));

  useEffect(() => { const it = readCart(); if (!it.length) { setQ({ lines: [], problems: [], subtotalKop: 0, deliveryFeeKop: 0 }); return; } fetchQuote(it).then(setQ); }, []);

  const [saved, setSaved] = useState<string[]>([]);
  const [bonusUse, setBonusUse] = useState(0);
  // Вошедшему покупателю подставляем его данные и сохранённые адреса (уже введённое не затираем).
  useEffect(() => { getMe().then((me) => { const u = me.user; if (!u) return; setF((s) => ({ ...s, name: s.name || u.name, phone: s.phone || u.phone || '', email: s.email || u.email || '' })); setSaved(me.addresses.map((a) => a.address)); }); }, []);

  if (!q) return <p className="mt-10 text-ink-soft">Загружаем корзину…</p>;
  if (!q.lines.length) return <div className="mt-10"><p className="text-ink-soft">Корзина пуста или товары недоступны.</p><a href="/cart" className="btn btn-primary mt-6">Вернуться в корзину</a></div>;

  const courier = f.deliveryType === 'courier';
  const fee = courier ? q.deliveryFeeKop : 0;
  const maxUse = q.bonus?.maxUse ?? 0;
  const use = Math.min(Math.max(0, Math.floor(bonusUse) || 0), maxUse);
  const total = q.subtotalKop + fee - use * 100;
  const onlineAvailable = !!q.onlinePayment && total >= 100;
  const online = onlineAvailable && f.paymentMethod === 'online';
  const store = stores.find((s) => s.id === Number(f.storeId));
  const fe = (k: string) => err?.fields[k] && <p className="mt-1 text-sm text-red-800" role="alert">{err.fields[k]}</p>;

  async function submit() {
    setBusy(true); setErr(null);
    try {
      const r = await fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        items: readCart(), name: f.name, phone: f.phone, email: f.email, deliveryType: f.deliveryType, storeId: courier ? null : Number(f.storeId) || null,
        address: f.address, date: f.date, time: f.time, recipientName: f.otherRecipient ? f.recipientName : '', recipientPhone: f.otherRecipient ? f.recipientPhone : '',
        cardText: f.cardText, comment: f.comment, consent: f.consent, website: f.website, bonusUse: use, paymentMethod: online ? 'online' : 'on_receipt' }) });
      const d = await r.json();
      if (r.ok && d.token) {
        writeCart([]);
        if (d.paymentMethod === 'online') { // сразу ведём на оплату; если не вышло — страница заказа с кнопкой «Оплатить»
          try { const p = await fetch(`/api/orders/${d.token}/pay`, { method: 'POST' }); const pd = await p.json().catch(() => ({})); if (p.ok && typeof pd.url === 'string') { window.location.href = pd.url; return; } } catch {}
        }
        window.location.href = `/order/${d.token}`; return;
      }
      setErr({ error: d.error || 'Не удалось оформить заказ', fields: d.fields || {} }); setStep('form');
    } catch { setErr({ error: 'Нет связи с сервером. Проверьте интернет и повторите.', fields: {} }); setStep('form'); }
    setBusy(false);
  }

  const summary = (
    <aside className="h-fit rounded-2xl border border-sand bg-linen p-6">
      <h2 className="text-3xl">Ваш заказ</h2>
      <ul className="mt-4 space-y-3">
        {q.lines.map((l) => <li key={`${l.productId}-${l.optionId}`} className="flex justify-between gap-3"><span>{l.title}{l.optionName ? `, ${l.optionName}` : ''} × {l.qty}</span><span>{rub(l.lineTotalKop)}</span></li>)}
      </ul>
      <p className="mt-4 flex justify-between border-t border-sand pt-4"><span>Товары</span><span>{rub(q.subtotalKop)}</span></p>
      <p className="flex justify-between"><span>Доставка</span><span>{courier ? (fee ? rub(fee) : 'уточнит менеджер') : 'не нужна'}</span></p>
      {use > 0 && <p className="flex justify-between"><span>Оплата бонусами</span><span>−{rub(use * 100)}</span></p>}
      <p className="mt-2 flex justify-between text-xl font-medium"><span>Итого</span><span>{rub(total)}</span></p>
    </aside>
  );

  if (step === 'review') return (
    <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_22rem]">
      <div className="space-y-5">
        <h2 className="text-3xl">Проверьте данные</h2>
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[10rem_1fr]">
          {([
            ['Покупатель', `${f.name}, ${f.phone}${f.email ? `, ${f.email}` : ''}`],
            ['Получение', courier ? `Курьер: ${f.address}` : `Самовывоз: ${store?.address}${store?.floor ? `, ${store.floor}` : ''}`],
            ['Дата и время', `${f.date.split('-').reverse().join('.')}, ${f.time}`],
            ['Оплата', online ? 'Картой онлайн' : 'При получении'],
            f.otherRecipient ? ['Получатель', `${f.recipientName}${f.recipientPhone ? `, ${f.recipientPhone}` : ''}`] : null,
            f.cardText ? ['Текст открытки', f.cardText] : null,
            f.comment ? ['Комментарий', f.comment] : null,
          ] as ([string, string] | null)[]).map((r) => r && <div key={r[0]} className="contents"><dt className="text-ink-soft">{r[0]}</dt><dd className="whitespace-pre-line">{r[1]}</dd></div>)}
        </dl>
        <p className="text-sm text-ink-soft">{online ? 'После подтверждения вы перейдёте на защищённую страницу оплаты ЮKassa. Данные карты сайт не получает и не хранит.' : 'Оплата при получении: способ оплаты согласует администратор.'}</p>
        <div className="flex flex-wrap gap-3">
          <button className="btn btn-quiet" onClick={() => setStep('form')} disabled={busy}>Изменить данные</button>
          <button className="btn btn-primary" onClick={submit} disabled={busy}>{busy ? 'Отправляем…' : online ? 'Подтвердить и оплатить' : 'Подтвердить заказ'}</button>
        </div>
      </div>
      {summary}
    </div>
  );

  return (
    <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_22rem]">
      <form className="space-y-6" onSubmit={(e) => { e.preventDefault(); setErr(null); setStep('review'); }}>
        {err && <p className="rounded-xl bg-blush/60 p-4" role="alert">{err.error}</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <label>Ваше имя<input className={field} required minLength={2} maxLength={100} value={f.name} onChange={(e) => set('name', e.target.value)} autoComplete="name" />{fe('name')}</label>
          <label>Телефон<input className={field} required type="tel" placeholder="+7 900 000-00-00" value={f.phone} onChange={(e) => set('phone', e.target.value)} autoComplete="tel" />{fe('phone')}</label>
          <label className="sm:col-span-2">Почта (необязательно)<input className={field} type="email" maxLength={150} value={f.email} onChange={(e) => set('email', e.target.value)} autoComplete="email" />{fe('email')}</label>
        </div>
        <fieldset>
          <legend className="mb-2 font-medium">Как получить заказ</legend>
          <div className="flex flex-wrap gap-6">
            <label className="flex items-center gap-2"><input type="radio" className="accent-sage" checked={!courier} onChange={() => set('deliveryType', 'pickup')} />Самовывоз</label>
            <label className="flex items-center gap-2"><input type="radio" className="accent-sage" checked={courier} onChange={() => set('deliveryType', 'courier')} />Курьером</label>
          </div>
          {courier
            ? <label className="mt-3 block">Адрес доставки<input className={field} required minLength={5} maxLength={250} placeholder="Улица, дом, квартира" value={f.address} onChange={(e) => set('address', e.target.value)} autoComplete="street-address" list="saved-addresses" />{saved.length > 0 && <datalist id="saved-addresses">{saved.map((a) => <option key={a} value={a} />)}</datalist>}{fe('address')}</label>
            : <label className="mt-3 block">Магазин<select className={field} value={f.storeId} onChange={(e) => set('storeId', Number(e.target.value))}>{stores.map((s) => <option key={s.id} value={s.id}>{s.address}{s.floor ? `, ${s.floor}` : ''}, {s.hours}</option>)}</select>{fe('storeId')}</label>}
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <label>Дата<input className={field} required type="date" min={today} value={f.date} onChange={(e) => set('date', e.target.value)} />{fe('date')}</label>
          <label>Время<select className={field} required value={f.time} onChange={(e) => set('time', e.target.value)}><option value="" disabled>Выберите</option>{TIME_SLOTS.map((t) => <option key={t}>{t}</option>)}</select>{fe('time')}</label>
        </div>
        <label className="flex items-center gap-2"><input type="checkbox" className="accent-sage" checked={f.otherRecipient} onChange={(e) => set('otherRecipient', e.target.checked)} />Получатель — другой человек</label>
        {f.otherRecipient && (
          <div className="grid gap-4 sm:grid-cols-2">
            <label>Имя получателя<input className={field} maxLength={100} value={f.recipientName} onChange={(e) => set('recipientName', e.target.value)} /></label>
            <label>Телефон получателя<input className={field} type="tel" value={f.recipientPhone} onChange={(e) => set('recipientPhone', e.target.value)} />{fe('recipientPhone')}</label>
          </div>
        )}
        <label className="block">Текст открытки (необязательно)<textarea className={field} rows={3} maxLength={300} value={f.cardText} onChange={(e) => set('cardText', e.target.value)} />{fe('cardText')}</label>
        <label className="block">Комментарий к заказу (необязательно)<textarea className={field} rows={3} maxLength={500} value={f.comment} onChange={(e) => set('comment', e.target.value)} />{fe('comment')}</label>
        {onlineAvailable && (
          <fieldset>
            <legend className="mb-2 font-medium">Способ оплаты</legend>
            <div className="flex flex-wrap gap-6">
              <label className="flex items-center gap-2"><input type="radio" className="accent-sage" checked={f.paymentMethod === 'on_receipt'} onChange={() => set('paymentMethod', 'on_receipt')} />При получении</label>
              <label className="flex items-center gap-2"><input type="radio" className="accent-sage" checked={f.paymentMethod === 'online'} onChange={() => set('paymentMethod', 'online')} />Картой онлайн</label>
            </div>
            {fe('paymentMethod')}
          </fieldset>
        )}
        {q.bonus && (q.bonus.loggedIn ? (
          <div className="rounded-2xl border border-sand p-5">
            <p className="font-medium">Бонусы на счёте: {q.bonus.balance}</p>
            {maxUse > 0 ? (
              <>
                <label className="mt-3 block">Списать бонусов (1 бонус = 1 ₽, не больше {maxUse})<input className={field} type="number" inputMode="numeric" min={0} max={maxUse} step={1} value={bonusUse || ''} onChange={(e) => setBonusUse(Number(e.target.value) || 0)} />{fe('bonusUse')}</label>
                <button type="button" className="mt-2 text-sm underline" onClick={() => setBonusUse(maxUse)}>Списать максимум</button>
              </>
            ) : <p className="mt-1 text-ink-soft">Сейчас списать нечего.</p>}
            {q.bonus.accrualBps > 0 && <p className="mt-3 text-sm text-ink-soft">После выполнения заказа начислим {accrualFor(q.subtotalKop, use, q.bonus.accrualBps)} бонусов.</p>}
          </div>
        ) : (
          <p className="rounded-2xl border border-sand p-5 text-ink-soft">Хотите копить бонусы и платить ими? <a className="underline" href="/login?next=/checkout">Войдите в аккаунт</a>.</p>
        ))}
        <div className="absolute -left-[9999px]" aria-hidden="true"><label>Сайт<input tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => set('website', e.target.value)} /></label></div>
        <label className="flex items-start gap-2"><input type="checkbox" required className="mt-1.5 accent-sage" checked={f.consent} onChange={(e) => set('consent', e.target.checked)} /><span>Согласен на обработку персональных данных для выполнения заказа</span></label>
        {fe('consent')}
        <button className="btn btn-primary">Проверить заказ</button>
      </form>
      {summary}
    </div>
  );
}
