import { SITE } from '@/lib/site';
import { getSettings } from '@/lib/admin';
import { getStores } from '@/lib/stores';

export default async function Footer() {
  const [stores, { contact_email: email }] = await Promise.all([getStores(), getSettings(['contact_email'] as const)]);
  const s = stores[0];
  return (
    <footer className="border-t border-sand bg-linen">
      <div className="wrap grid gap-8 py-12 sm:grid-cols-2">
        <div>
          <p className="font-display text-2xl font-semibold">{SITE.name}</p>
          {s && <><p className="mt-2 text-ink-soft">{s.address}{s.floor ? `, ${s.floor}` : ''}</p><p className="text-ink-soft">{s.hours}</p></>}
        </div>
        <div className="sm:text-right">
          {s?.phoneLinks.map((p) => p.href ? <a key={p.label} href={p.href} className="block hover:underline">{p.label}</a> : <span key={p.label} className="block">{p.label}</span>)}
          {email && <a href={`mailto:${email}`} className="mt-2 block text-ink-soft hover:underline">{email}</a>}
        </div>
      </div>
      <div className="border-t border-sand py-4 text-center text-sm text-ink-soft">© {new Date().getFullYear()} {SITE.name}</div>
    </footer>
  );
}
