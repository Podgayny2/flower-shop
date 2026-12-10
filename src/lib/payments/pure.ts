// Чистые функции онлайн-оплаты: без базы данных и сети, поэтому их можно проверить обычными тестами.

// Сумма в копейках → строка для API ЮKassa («1299.50»). Без дробных чисел, чтобы не копились ошибки округления.
export const kopToValue = (kop: number) => `${Math.floor(kop / 100)}.${String(kop % 100).padStart(2, '0')}`;
export function valueToKop(v: unknown): number | null {
  if (typeof v !== 'string' || !/^\d{1,9}(\.\d{1,2})?$/.test(v)) return null;
  const [r, k = ''] = v.split('.');
  return Number(r) * 100 + Number(k.padEnd(2, '0'));
}

export type ReceiptLine = { description: string; amountKop: number; subject: 'commodity' | 'service' };

// Позиции чека (54-ФЗ). Бонусы — это скидка: распределяем её по товарам пропорционально стоимости, остаток копеек уходит в последнюю позицию.
// Каждая позиция — «название × количество» на сумму строки; сумма позиций всегда равна сумме платежа.
export function buildReceiptLines(items: { title: string; optionName: string | null; qty: number; lineTotalKop: number }[], deliveryFeeKop: number, bonusUsed: number): ReceiptLine[] {
  const goods = items.reduce((s, i) => s + i.lineTotalKop, 0);
  const discount = Math.min(bonusUsed * 100, goods);
  let left = discount;
  const out: ReceiptLine[] = items.map((i, idx) => {
    const share = idx === items.length - 1 ? left : Math.floor((discount * i.lineTotalKop) / (goods || 1));
    left -= share;
    const name = `${i.title}${i.optionName ? `, ${i.optionName}` : ''}${i.qty > 1 ? ` × ${i.qty}` : ''}`;
    return { description: name.slice(0, 128), amountKop: i.lineTotalKop - share, subject: 'commodity' as const };
  });
  if (deliveryFeeKop > 0) out.push({ description: 'Доставка', amountKop: deliveryFeeKop, subject: 'service' });
  return out.filter((l) => l.amountKop > 0); // позиции с нулевой суммой провайдер не принимает
}

// Адреса, с которых ЮKassa присылает уведомления (по документации ЮKassa; перед включением проверки сверьте с актуальной версией).
export const YOOKASSA_IP_RANGES = ['185.71.76.0/27', '185.71.77.0/27', '77.75.153.0/25', '77.75.156.11/32', '77.75.156.35/32', '77.75.154.128/25', '2a02:5180::/32'];

const v4 = (ip: string) => { const p = ip.split('.'); return p.length === 4 && p.every((x) => /^\d{1,3}$/.test(x) && Number(x) < 256) ? p.reduce((a, x) => a * 256 + Number(x), 0) : null; };
function v6(ip: string): bigint | null {
  if (!/^[0-9a-fA-F:]+$/.test(ip) || ip.split('::').length > 2) return null;
  const [head, tail] = ip.split('::'), h = head ? head.split(':') : [], t = tail ? tail.split(':') : [];
  const fill = ip.includes('::') ? 8 - h.length - t.length : 0;
  const parts = [...h, ...Array(Math.max(fill, 0)).fill('0'), ...t];
  if (parts.length !== 8 || parts.some((x) => !/^[0-9a-fA-F]{1,4}$/.test(x))) return null;
  return parts.reduce((a, x) => (a << 16n) + BigInt(parseInt(x, 16)), 0n);
}
export function ipInRanges(ip: string, ranges: readonly string[]): boolean {
  const addr = ip.replace(/^::ffff:/i, '');
  for (const r of ranges) {
    const [base, bitsStr] = r.split('/'), bits = Number(bitsStr);
    if (base.includes(':')) {
      const a = v6(addr), b = v6(base);
      if (a === null || b === null) continue;
      const shift = BigInt(128 - bits);
      if (a >> shift === b >> shift) return true;
    } else {
      const a = v4(addr), b = v4(base);
      if (a === null || b === null) continue;
      const size = 2 ** (32 - bits);
      if (Math.floor(a / size) === Math.floor(b / size)) return true;
    }
  }
  return false;
}

export const HANDLED_EVENTS = ['payment.succeeded', 'payment.canceled'] as const;
// Разбор тела уведомления. Из него берём только тип события и номер платежа; состояние платежа всегда перепроверяется у провайдера.
export function parseWebhook(body: unknown): { event: string; paymentId: string } | null {
  const b = body as { type?: unknown; event?: unknown; object?: { id?: unknown } } | null;
  if (!b || b.type !== 'notification' || typeof b.event !== 'string' || typeof b.object?.id !== 'string') return null;
  if (!/^[0-9A-Za-z-]{8,64}$/.test(b.object.id)) return null;
  return { event: b.event, paymentId: b.object.id };
}
