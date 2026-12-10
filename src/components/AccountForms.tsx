'use client';
import { useState } from 'react';
import { PASSWORD_MIN } from '@/lib/auth-shared';

const field = 'w-full rounded-xl border border-sand bg-milk px-4 py-3';
type Err = { error: string; fields: Record<string, string> } | null;
async function call(url: string, method: string, body?: unknown): Promise<{ ok: boolean; data: Record<string, any> }> {
  try {
    const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { ok: r.ok, data: await r.json().catch(() => ({})) };
  } catch { return { ok: false, data: { error: 'Нет связи с сервером. Проверьте интернет и повторите.' } }; }
}
const Msg = ({ err, ok }: { err: Err; ok: string | null }) => (<>
  {err?.error && <p className="rounded-xl bg-blush/60 px-4 py-3" role="alert">{err.error}</p>}
  {ok && <p className="rounded-xl bg-linen px-4 py-3" role="status">{ok}</p>}
</>);

export function ProfileForm({ initial }: { initial: { name: string; email: string; phone: string } }) {
  const [f, setF] = useState(initial);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<Err>(null); const [ok, setOk] = useState<string | null>(null);
  const fe = (k: string) => err?.fields[k] && <p className="mt-1 text-sm text-red-800" role="alert">{err.fields[k]}</p>;
  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null); setOk(null);
    const r = await call('/api/account/profile', 'PATCH', f);
    if (r.ok) setOk('Данные сохранены'); else setErr({ error: r.data.error || 'Не удалось сохранить', fields: r.data.fields || {} });
    setBusy(false);
  }
  return (
    <form onSubmit={save} className="space-y-4" noValidate>
      <Msg err={err} ok={ok} />
      <label className="block">Имя<input className={field} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required maxLength={100} autoComplete="name" />{fe('name')}</label>
      <label className="block">Почта<input className={field} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} maxLength={150} autoComplete="email" />{fe('email')}</label>
      <label className="block">Телефон<input className={field} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} maxLength={30} autoComplete="tel" placeholder="+7 900 000-00-00" />{fe('phone')}</label>
      <button className="btn btn-primary" disabled={busy}>{busy ? 'Сохраняем…' : 'Сохранить'}</button>
    </form>
  );
}

export function PasswordForm() {
  const [f, setF] = useState({ current: '', next: '' });
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<Err>(null); const [ok, setOk] = useState<string | null>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null); setOk(null);
    const r = await call('/api/account/password', 'POST', f);
    if (r.ok) { setOk('Пароль изменён. На других устройствах вход закрыт.'); setF({ current: '', next: '' }); } else setErr({ error: r.data.error || 'Не удалось изменить пароль', fields: {} });
    setBusy(false);
  }
  return (
    <form onSubmit={save} className="space-y-4">
      <Msg err={err} ok={ok} />
      <label className="block">Текущий пароль<input className={field} type="password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} required maxLength={128} autoComplete="current-password" /></label>
      <label className="block">Новый пароль<input className={field} type="password" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} required minLength={PASSWORD_MIN} maxLength={128} autoComplete="new-password" /><span className="mt-1 block text-sm text-ink-soft">Не короче {PASSWORD_MIN} символов</span></label>
      <button className="btn btn-primary" disabled={busy}>{busy ? 'Сохраняем…' : 'Изменить пароль'}</button>
    </form>
  );
}

type Addr = { id: number; label: string; address: string };
export function AddressesManager({ initial }: { initial: Addr[] }) {
  const [list, setList] = useState(initial);
  const [f, setF] = useState({ label: '', address: '' });
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<Err>(null);
  async function add(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    const r = await call('/api/account/addresses', 'POST', f);
    if (r.ok) { setList([{ id: r.data.id, label: f.label.trim(), address: f.address.trim() }, ...list]); setF({ label: '', address: '' }); }
    else setErr({ error: r.data.error || 'Не удалось сохранить адрес', fields: r.data.fields || {} });
    setBusy(false);
  }
  async function remove(id: number) {
    const r = await call(`/api/account/addresses/${id}`, 'DELETE');
    if (r.ok) setList(list.filter((a) => a.id !== id)); else setErr({ error: r.data.error || 'Не удалось удалить адрес', fields: {} });
  }
  return (
    <div className="space-y-6">
      {list.length === 0 ? <p className="text-ink-soft">Сохранённых адресов пока нет.</p> : (
        <ul className="divide-y divide-sand border-y border-sand">
          {list.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-4 py-3">
              <span>{a.label && <strong className="font-medium">{a.label}: </strong>}{a.address}</span>
              <button type="button" onClick={() => remove(a.id)} className="shrink-0 text-ink-soft underline">Удалить</button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={add} className="space-y-4" noValidate>
        <Msg err={err} ok={null} />
        <label className="block">Название (необязательно)<input className={field} value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} maxLength={50} placeholder="Дом, работа, мама" /></label>
        <label className="block">Адрес<input className={field} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} required minLength={5} maxLength={250} placeholder="Улица, дом, квартира" />{err?.fields.address && <p className="mt-1 text-sm text-red-800" role="alert">{err.fields.address}</p>}</label>
        <button className="btn btn-quiet" disabled={busy}>{busy ? 'Сохраняем…' : 'Добавить адрес'}</button>
      </form>
    </div>
  );
}
