// Разбор данных из форм админки. Без доступа к базе, поэтому покрыто модульными тестами.
export class UserError extends Error {} // понятная человеку ошибка: показывается в админке как есть

const TR: Record<string, string> = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
export function slugify(s: string): string {
  const t = [...s.toLowerCase()].map((c) => TR[c] ?? c).join('').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');
  return t || 'tovar';
}

export const MAX_PRICE_RUB = 1_000_000;
// «2 500», «2500,50», «2500.5» → копейки. Пусто → null (цена не указана).
export function parsePriceKop(v: string, what = 'Цена'): number | null {
  const t = v.replace(/[\s\u00a0]/g, '').replace(',', '.');
  if (t === '') return null;
  if (!/^\d+(\.\d{1,2})?$/.test(t)) throw new UserError(`${what}: введите число, например 2500 или 2500,50`);
  const kop = Math.round(Number(t) * 100);
  if (kop > MAX_PRICE_RUB * 100) throw new UserError(`${what}: не больше ${MAX_PRICE_RUB.toLocaleString('ru-RU')} ₽`);
  return kop;
}

// Опции товара, по одной в строке: «Название | доплата в рублях». Доплата может быть 0, 300, +300, −100.
export function parseOptions(text: string): { name: string; priceDeltaKop: number }[] {
  const out: { name: string; priceDeltaKop: number }[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const [name, delta = '0', ...rest] = line.split('|').map((x) => x.trim());
    if (rest.length || !name || name.length > 80) throw new UserError(`Опция «${line.slice(0, 40)}»: формат «Название | доплата в рублях»`);
    const d = delta.replace(/^\+/, '').replace('−', '-');
    const neg = d.startsWith('-');
    const kop = parsePriceKop(neg ? d.slice(1) : d, `Доплата для «${name}»`) ?? 0;
    out.push({ name, priceDeltaKop: neg ? -kop : kop });
  }
  if (out.length > 20) throw new UserError('Не больше 20 опций у одного товара');
  return out;
}
export const optionsToText = (rows: { name: string; priceDeltaKop: number }[]) => rows.map((o) => `${o.name} | ${o.priceDeltaKop / 100}`).join('\n');

// Телефон из подписи вида «+7 (3952) 43-43-47» → «+73952434347». Нераспознанный → null.
export function phoneHref(label: string): string | null {
  const d = label.replace(/\D/g, '');
  if (d.length === 11 && (d[0] === '7' || d[0] === '8')) return '+7' + d.slice(1);
  if (d.length === 10) return '+7' + d;
  return null;
}
export function parsePhones(text: string): string[] {
  const out = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const p of out) if (!phoneHref(p) || p.length > 40) throw new UserError(`Телефон «${p.slice(0, 30)}» указан неверно`);
  if (out.length > 8) throw new UserError('Не больше 8 телефонов у одного магазина');
  return out;
}

export function intField(v: FormDataEntryValue | null, def = 0, min = -1_000_000, max = 1_000_000): number {
  const n = Number.parseInt(String(v ?? ''), 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
}
export const str = (v: FormDataEntryValue | null, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
export const checked = (v: FormDataEntryValue | null) => v === 'on' || v === '1' || v === 'true';
