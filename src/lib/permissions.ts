// Роли персонала и их права. Без доступа к базе: используется и в серверных проверках, и при отрисовке меню.
// Любое действие в админке проверяется на сервере (requireStaff в src/lib/admin.ts); скрытие кнопок — лишь удобство.
export const STAFF_ROLES = ['manager', 'admin', 'owner'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];
export const ROLE_LABELS: Record<string, string> = { customer: 'Покупатель', manager: 'Менеджер', admin: 'Администратор', owner: 'Владелец' };

const M: StaffRole[] = ['manager', 'admin', 'owner'], A: StaffRole[] = ['admin', 'owner'], O: StaffRole[] = ['owner'];
export const PERMS = {
  'orders.view': M,        // видеть заказы и клиентов в заказе
  'orders.manage': M,      // менять статус, писать внутренние комментарии
  'products.stock': M,     // только переключать «в наличии»
  'products.edit': A,      // создавать и править товары, фото, категории
  'products.delete': A,    // удалять товары и категории
  'stores.manage': A,      // магазины
  'users.view': A,         // список клиентов и история покупок
  'bonuses.adjust': A,     // ручное начисление и списание бонусов
  'settings.content': A,   // главная страница, контакты, стоимость доставки
  'settings.bonus': O,     // правила бонусной программы
  'payments.manage': A,    // включение/выключение онлайн-оплаты, отметка «деньги возвращены»
  'staff.manage': O,       // назначение ролей сотрудникам
} as const satisfies Record<string, readonly StaffRole[]>;
export type Perm = keyof typeof PERMS;

export const isStaff = (role: string | null | undefined): role is StaffRole => !!role && (STAFF_ROLES as readonly string[]).includes(role);
export const can = (role: string | null | undefined, p: Perm) => !!role && (PERMS[p] as readonly string[]).includes(role);
