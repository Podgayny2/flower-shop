'use client';
import { useEffect, useState } from 'react';
import { getMe } from '@/lib/session-client';

// Гость: избранное хранится в браузере. Вошедший пользователь: в аккаунте (доступно с любого устройства).
const readLocal = (): number[] => { try { const v = JSON.parse(localStorage.getItem('favorites') || '[]'); return Array.isArray(v) ? v.filter(Number.isInteger) : []; } catch { return []; } };

export default function FavoriteButton({ id }: { id: number }) {
  const [on, setOn] = useState(false);
  const [authed, setAuthed] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    getMe().then((me) => { if (!alive) return; setAuthed(!!me.user); setOn(me.user ? me.favorites.includes(id) : readLocal().includes(id)); });
    return () => { alive = false; };
  }, [id]);
  async function toggle() {
    const next = !on; setBusy(true);
    if (authed) {
      try {
        const r = await fetch('/api/favorites', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ productId: id, on: next }) });
        if (r.ok) { setOn(next); const me = await getMe(); me.favorites = next ? [...new Set([...me.favorites, id])] : me.favorites.filter((x) => x !== id); }
      } catch { /* кнопка просто не переключится */ }
    } else {
      try { const cur = new Set(readLocal()); if (next) cur.add(id); else cur.delete(id); localStorage.setItem('favorites', JSON.stringify([...cur])); setOn(next); } catch { /* хранилище недоступно */ }
    }
    setBusy(false);
  }
  return <button type="button" onClick={toggle} disabled={busy} aria-pressed={on} className="btn btn-quiet">{on ? 'В избранном' : 'В избранное'}</button>;
}
