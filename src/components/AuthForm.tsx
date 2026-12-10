'use client';
import { useState } from 'react';
import { PASSWORD_MIN, safeNext } from '@/lib/auth-shared';

type Mode = 'login' | 'register' | 'forgot' | 'reset';
const field = 'w-full rounded-xl border border-sand bg-milk px-4 py-3';
const SUBMIT: Record<Mode, string> = { login: 'Войти', register: 'Зарегистрироваться', forgot: 'Отправить ссылку', reset: 'Сохранить пароль' };

// Избранное, добавленное гостем в браузере, после входа переносится в аккаунт.
async function mergeLocalFavorites() {
  try {
    const ids = JSON.parse(localStorage.getItem('favorites') || '[]');
    if (Array.isArray(ids) && ids.length) {
      const r = await fetch('/api/favorites', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids }) });
      if (r.ok) localStorage.removeItem('favorites');
    }
  } catch { /* не критично */ }
}

export default function AuthForm({ mode, next, token }: { mode: Mode; next?: string; token?: string }) {
  const [f, setF] = useState({ name: '', identifier: '', password: '', consent: false, website: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ error: string; fields: Record<string, string> } | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));
  const fe = (k: string) => err?.fields[k] && <p className="mt-1 text-sm text-red-800" role="alert">{err.fields[k]}</p>;

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    const payload = mode === 'login' ? { identifier: f.identifier, password: f.password }
      : mode === 'register' ? f
      : mode === 'forgot' ? { identifier: f.identifier }
      : { token, password: f.password };
    try {
      const r = await fetch(`/api/auth/${mode}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setErr({ error: d.error || 'Не удалось выполнить действие', fields: d.fields || {} }); setBusy(false); return; }
      if (mode === 'forgot') { setDone('Если на этот адрес зарегистрирован аккаунт, мы отправили письмо со ссылкой для нового пароля. Если вы регистрировались по телефону без почты, позвоните нам — мы поможем.'); setBusy(false); return; }
      if (mode === 'reset') { setDone('Пароль изменён. Теперь можно войти с новым паролем.'); setBusy(false); return; }
      await mergeLocalFavorites();
      window.location.href = safeNext(next);
    } catch { setErr({ error: 'Нет связи с сервером. Проверьте интернет и повторите.', fields: {} }); setBusy(false); }
  }

  if (done) return (
    <div className="mt-8"><p className="text-lg">{done}</p>{mode === 'reset' && <a href="/login" className="btn btn-primary mt-6">Войти</a>}</div>
  );

  const q = next ? `?next=${encodeURIComponent(next)}` : '';
  return (
    <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
      {err?.error && <p className="rounded-xl bg-blush/60 px-4 py-3" role="alert">{err.error}</p>}
      {mode === 'register' && <label className="block">Ваше имя<input className={field} value={f.name} onChange={(e) => set('name', e.target.value)} required maxLength={100} autoComplete="name" />{fe('name')}</label>}
      {mode !== 'reset' && <label className="block">{mode === 'forgot' ? 'Почта, указанная при регистрации' : 'Почта или телефон'}<input className={field} value={f.identifier} onChange={(e) => set('identifier', e.target.value)} required maxLength={150} autoComplete="username" placeholder="name@example.ru или +7 900 000-00-00" />{fe('identifier')}</label>}
      {mode !== 'forgot' && <label className="block">{mode === 'reset' ? 'Новый пароль' : 'Пароль'}<input className={field} type="password" value={f.password} onChange={(e) => set('password', e.target.value)} required minLength={mode === 'login' ? 1 : PASSWORD_MIN} maxLength={128} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />{mode !== 'login' && <span className="mt-1 block text-sm text-ink-soft">Не короче {PASSWORD_MIN} символов</span>}{fe('password')}</label>}
      {mode === 'register' && (
        <>
          <div className="hidden" aria-hidden="true"><label>Сайт<input tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => set('website', e.target.value)} /></label></div>
          <label className="flex items-start gap-3 text-base"><input type="checkbox" className="mt-1.5 h-5 w-5" checked={f.consent} onChange={(e) => set('consent', e.target.checked)} /><span>Согласен на обработку персональных данных для оформления и выполнения заказов</span></label>
          {fe('consent')}
        </>
      )}
      <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Подождите…' : SUBMIT[mode]}</button>
      <p className="space-x-4 text-base text-ink-soft">
        {mode === 'login' && <><a className="underline" href={`/register${q}`}>Создать аккаунт</a><a className="underline" href="/forgot">Забыли пароль?</a></>}
        {mode === 'register' && <a className="underline" href={`/login${q}`}>Уже есть аккаунт? Войти</a>}
        {mode === 'forgot' && <a className="underline" href="/login">Вернуться ко входу</a>}
      </p>
    </form>
  );
}
