'use client';
import { useState } from 'react';

// Кнопка «Оплатить онлайн»: просит у сервера ссылку на оплату и переводит клиента на страницу ЮKassa.
export default function PayButton({ token, label = 'Оплатить онлайн' }: { token: string; label?: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function pay() {
    setBusy(true); setErr('');
    try {
      const r = await fetch(`/api/orders/${token}/pay`, { method: 'POST' });
      const d = await r.json().catch(() => ({}));
      if (r.ok && typeof d.url === 'string') { window.location.href = d.url; return; }
      setErr(d.error || 'Не удалось перейти к оплате. Попробуйте ещё раз.');
    } catch { setErr('Нет связи с сервером. Проверьте интернет и повторите.'); }
    setBusy(false);
  }
  return (
    <div>
      <button className="btn btn-primary" onClick={pay} disabled={busy}>{busy ? 'Переходим к оплате…' : label}</button>
      {err && <p className="mt-3 text-sm text-red-800" role="alert">{err}</p>}
    </div>
  );
}
