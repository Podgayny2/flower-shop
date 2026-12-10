import type { CreatePaymentInput, PaymentProvider, RemotePayment, RemoteStatus } from './provider';
import { kopToValue, valueToKop } from './pure';

// Клиент API ЮKassa (https://yookassa.ru/developers/api). Ключи берутся только из переменных окружения.
// Данные банковских карт сюда не попадают: клиент вводит их на странице ЮKassa.
const STATUSES: RemoteStatus[] = ['pending', 'waiting_for_capture', 'succeeded', 'canceled'];
const apiUrl = () => (process.env.YOOKASSA_API_URL || 'https://api.yookassa.ru/v3').replace(/\/$/, '');
const auth = () => 'Basic ' + Buffer.from(`${process.env.YOOKASSA_SHOP_ID}:${process.env.YOOKASSA_SECRET_KEY}`).toString('base64');

export class ProviderError extends Error {}

async function call(method: 'GET' | 'POST', path: string, body?: unknown, idempotenceKey?: string): Promise<Record<string, any>> {
  let res: Response;
  try {
    res = await fetch(apiUrl() + path, {
      method, signal: AbortSignal.timeout(15_000),
      headers: { Authorization: auth(), 'Content-Type': 'application/json', ...(idempotenceKey ? { 'Idempotence-Key': idempotenceKey } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) { throw new ProviderError(`ЮKassa недоступна: ${(e as Error).message}`); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ProviderError(`ЮKassa вернула ошибку ${res.status}: ${data?.code ?? ''} ${data?.description ?? ''}`.trim());
  return data;
}

function toRemote(d: Record<string, any>): RemotePayment {
  const amountKop = valueToKop(d?.amount?.value);
  if (typeof d?.id !== 'string' || !STATUSES.includes(d?.status) || amountKop === null || d?.amount?.currency !== 'RUB') throw new ProviderError('ЮKassa вернула неожиданный ответ');
  return { id: d.id, status: d.status, amountKop, confirmationUrl: d?.confirmation?.confirmation_url ?? null, orderNumber: typeof d?.metadata?.order_number === 'string' ? d.metadata.order_number : null };
}

export const yookassa: PaymentProvider = {
  name: 'yookassa',
  isConfigured: () => !!process.env.YOOKASSA_SHOP_ID?.trim() && !!process.env.YOOKASSA_SECRET_KEY?.trim(),
  async createPayment(i: CreatePaymentInput) {
    const body: Record<string, unknown> = {
      amount: { value: kopToValue(i.amountKop), currency: 'RUB' },
      capture: true, // деньги списываются сразу после оплаты
      confirmation: { type: 'redirect', return_url: i.returnUrl },
      description: i.description.slice(0, 128),
      metadata: { order_number: i.orderNumber },
    };
    if (i.receipt) {
      const vat = Number(process.env.YOOKASSA_VAT_CODE || 1), tax = Number(process.env.YOOKASSA_TAX_SYSTEM_CODE);
      body.receipt = {
        customer: i.receipt.email ? { email: i.receipt.email } : { phone: i.receipt.phone.replace(/\D/g, '') },
        ...(Number.isInteger(tax) && tax > 0 ? { tax_system_code: tax } : {}),
        items: i.receipt.lines.map((l) => ({ description: l.description, quantity: '1.00', amount: { value: kopToValue(l.amountKop), currency: 'RUB' }, vat_code: vat, payment_subject: l.subject, payment_mode: 'full_payment' })),
      };
    }
    const r = toRemote(await call('POST', '/payments', body, i.idempotenceKey));
    if (!r.confirmationUrl) throw new ProviderError('ЮKassa не вернула ссылку на оплату');
    return r;
  },
  async getPayment(id: string) {
    if (!/^[0-9A-Za-z-]{8,64}$/.test(id)) throw new ProviderError('Некорректный номер платежа');
    return toRemote(await call('GET', `/payments/${id}`));
  },
};
