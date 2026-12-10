// Общие константы и функции без доступа к базе: используются и на сервере, и в браузере.
export const TIME_SLOTS = ['09:00–11:00', '11:00–13:00', '13:00–15:00', '15:00–17:00', '17:00–19:00', '19:00–21:00'] as const;
export type CartItem = { productId: number; optionId: number | null; qty: number };

export const STATUS_LABELS: Record<string, string> = {
  new: 'Новый', confirmed: 'Подтверждён', assembling: 'Собирается', delivering: 'Передан курьеру', done: 'Выполнен', cancelled: 'Отменён',
};

export function normPhone(v: string): string | null {
  const d = v.replace(/\D/g, '');
  if (d.length === 11 && (d[0] === '7' || d[0] === '8')) return '+7' + d.slice(1);
  if (d.length === 10 && d[0] === '9') return '+7' + d;
  return null;
}
