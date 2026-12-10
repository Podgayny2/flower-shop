import { yookassa } from './yookassa';

export type RemoteStatus = 'pending' | 'waiting_for_capture' | 'succeeded' | 'canceled';
export type RemotePayment = { id: string; status: RemoteStatus; amountKop: number; confirmationUrl: string | null; orderNumber: string | null };
export type CreatePaymentInput = {
  amountKop: number; description: string; returnUrl: string; orderNumber: string; idempotenceKey: string;
  receipt?: { lines: { description: string; amountKop: number; subject: 'commodity' | 'service' }[]; email: string | null; phone: string };
};
// Чтобы подключить другого провайдера, достаточно реализовать этот интерфейс и вернуть его из getProvider().
export interface PaymentProvider {
  name: string;
  isConfigured(): boolean;
  createPayment(i: CreatePaymentInput): Promise<RemotePayment>;
  getPayment(id: string): Promise<RemotePayment>;
}
export const getProvider = (): PaymentProvider => yookassa;
