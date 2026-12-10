'use client';
import { useEffect, useState } from 'react';
import { getMe } from '@/lib/session-client';

export default function AccountLink() {
  const [name, setName] = useState<string | null | undefined>(undefined);
  useEffect(() => { getMe().then((m) => setName(m.user ? m.user.name : null)); }, []);
  return <a href={name ? '/account' : '/login'} className="text-ink-soft transition-colors hover:text-ink">{name ? 'Кабинет' : 'Войти'}</a>;
}
