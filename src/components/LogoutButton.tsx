'use client';
import { useState } from 'react';

export default function LogoutButton() {
  const [busy, setBusy] = useState(false);
  async function out() {
    setBusy(true);
    try { await fetch('/api/auth/logout', { method: 'POST' }); } catch { /* всё равно уходим на главную */ }
    window.location.href = '/';
  }
  return <button type="button" onClick={out} disabled={busy} className="btn btn-quiet">{busy ? 'Выходим…' : 'Выйти'}</button>;
}
