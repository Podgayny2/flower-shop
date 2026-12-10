import { STATUS_LABELS } from '@/lib/order-constants';
import { rub } from '@/lib/site';

export type SP = Promise<Record<string, string | string[] | undefined>>;
export const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';
export const fmtDate = (d: Date | string) => new Intl.DateTimeFormat('ru-RU', { timeZone: 'Asia/Irkutsk', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(d));
export const fmtDay = (d: string) => d.split('-').reverse().join('.');
export const money = (kop: number | null) => (kop === null ? '—' : rub(kop));
export const statusLabel = (s: string) => STATUS_LABELS[s] ?? s;

export function Flash({ sp }: { sp: Record<string, string | string[] | undefined> }) {
  const ok = one(sp.ok), err = one(sp.err);
  if (!ok && !err) return null;
  return <p role={err ? 'alert' : 'status'} className={`mb-6 rounded-xl border px-4 py-3 ${err ? 'border-red-300 bg-red-50 text-red-900' : 'border-sage/40 bg-sage/10 text-sage-dark'}`}>{err || ok}</p>;
}
export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return <label className="block"><span className="label">{label}</span>{children}{hint && <span className="mt-1 block text-sm text-ink-soft">{hint}</span>}</label>;
}
export const Check = ({ name, label, on }: { name: string; label: string; on?: boolean }) => (
  <label className="flex items-center gap-2"><input type="checkbox" name={name} defaultChecked={on} className="h-4 w-4 accent-[#6F7F67]" />{label}</label>
);
