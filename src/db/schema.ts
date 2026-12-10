import { pgTable, serial, text, integer, boolean, timestamp, date, index, primaryKey, uniqueIndex } from 'drizzle-orm/pg-core';

// Все цены хранятся в копейках. priceKop = null означает «цена не указана».
export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
});

export const products = pgTable('products', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  description: text('description'),
  composition: text('composition'),
  size: text('size'),
  priceKop: integer('price_kop'),
  categoryId: integer('category_id').references(() => categories.id, { onDelete: 'set null' }),
  inStock: boolean('in_stock').notNull().default(true),
  isHidden: boolean('is_hidden').notNull().default(false),
  isPopular: boolean('is_popular').notNull().default(false),
  isNew: boolean('is_new').notNull().default(false),
  popularity: integer('popularity').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('products_category_idx').on(t.categoryId)]);

export const productImages = pgTable('product_images', {
  id: serial('id').primaryKey(),
  productId: integer('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  path: text('path').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
}, (t) => [index('product_images_product_idx').on(t.productId)]);

export const productOptions = pgTable('product_options', {
  id: serial('id').primaryKey(),
  productId: integer('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  priceDeltaKop: integer('price_delta_kop').notNull().default(0),
  sortOrder: integer('sort_order').notNull().default(0),
}, (t) => [index('product_options_product_idx').on(t.productId)]);

// Магазины (точки самовывоза). Редактируются в админке (Этап 7).
export const stores = pgTable('stores', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  address: text('address').notNull(),
  floor: text('floor'),
  phones: text('phones').array().notNull().default([]),
  hours: text('hours').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
});

// Настройки «ключ-значение»: delivery_fee_kop и др. (Этап 7: правка из админки).
export const settings = pgTable('settings', { key: text('key').primaryKey(), value: text('value').notNull() });

// ---- Этап 5: пользователи ----
// Вход по почте ИЛИ телефону (достаточно одного). Роль customer — покупатель; роли персонала (owner/admin/manager) появятся на Этапе 7.
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  email: text('email').unique(),
  phone: text('phone').unique(),
  name: text('name').notNull(),
  passwordHash: text('password_hash').notNull(),
  role: text('role').notNull().default('customer'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// В базе хранится только SHA-256 от токена сессии; сам токен есть лишь в cookie пользователя.
export const sessions = pgTable('sessions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('sessions_user_idx').on(t.userId)]);

export const passwordResets = pgTable('password_resets', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  usedAt: timestamp('used_at', { withTimezone: true }),
});

export const favorites = pgTable('favorites', {
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  productId: integer('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.userId, t.productId] })]);

export const userAddresses = pgTable('user_addresses', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  label: text('label').notNull().default(''),
  address: text('address').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('user_addresses_user_idx').on(t.userId)]);

// Журнал попыток входа/регистрации/восстановления: ограничение частоты, общее для всех процессов сервера.
export const authAttempts = pgTable('auth_attempts', {
  id: serial('id').primaryKey(),
  key: text('key').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('auth_attempts_key_idx').on(t.key, t.createdAt)]);

export const orders = pgTable('orders', {
  id: serial('id').primaryKey(),
  number: text('number').notNull().unique(),               // читаемый номер для клиента и администратора
  publicToken: text('public_token').notNull().unique(),    // неугадываемая ссылка на страницу заказа
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }), // null — заказ без регистрации
  status: text('status').notNull().default('new'),         // new | confirmed | assembling | delivering | done | cancelled
  paymentStatus: text('payment_status').notNull().default('unpaid'), // unpaid | pending (ждём оплату в ЮKassa) | paid
  paymentMethod: text('payment_method').notNull().default('on_receipt'), // online (картой на сайте) | on_receipt (при получении / по договорённости)
  customerName: text('customer_name').notNull(),
  phone: text('phone').notNull(),
  email: text('email'),
  deliveryType: text('delivery_type').notNull(),           // courier | pickup
  storeId: integer('store_id').references(() => stores.id, { onDelete: 'set null' }),
  address: text('address').notNull().default(''),
  deliveryDate: date('delivery_date', { mode: 'string' }).notNull(),
  deliveryTime: text('delivery_time').notNull(),
  recipientName: text('recipient_name').notNull().default(''),
  recipientPhone: text('recipient_phone').notNull().default(''),
  cardText: text('card_text').notNull().default(''),
  comment: text('comment').notNull().default(''),
  subtotalKop: integer('subtotal_kop').notNull(),
  deliveryFeeKop: integer('delivery_fee_kop').notNull().default(0),
  totalKop: integer('total_kop').notNull(),                // к оплате деньгами: товары + доставка − бонусы
  bonusUsed: integer('bonus_used').notNull().default(0),   // списано бонусов (1 бонус = 1 ₽)
  bonusAccrualBps: integer('bonus_accrual_bps').notNull().default(0), // процент начисления ×100 на момент оформления (500 = 5%)
  consentAt: timestamp('consent_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('orders_created_idx').on(t.createdAt), index('orders_status_idx').on(t.status), index('orders_user_idx').on(t.userId)]);

// Позиции заказа хранят снимок названия и цены на момент оформления.
export const orderItems = pgTable('order_items', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
  productId: integer('product_id').references(() => products.id, { onDelete: 'set null' }),
  title: text('title').notNull(),
  optionName: text('option_name'),
  unitPriceKop: integer('unit_price_kop').notNull(),
  qty: integer('qty').notNull(),
  lineTotalKop: integer('line_total_kop').notNull(),
}, (t) => [index('order_items_order_idx').on(t.orderId)]);

export const orderStatusHistory = pgTable('order_status_history', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
  status: text('status').notNull(),
  comment: text('comment'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('order_status_history_order_idx').on(t.orderId)]);

// Внутренние комментарии сотрудников к заказу (клиент их не видит). Этап 7.
export const orderNotes = pgTable('order_notes', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
  authorId: integer('author_id').references(() => users.id, { onDelete: 'set null' }),
  text: text('text').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('order_notes_order_idx').on(t.orderId)]);

// Бонусы: 1 бонус = 1 рубль. Баланс = сумма amount по пользователю (положительные — начисления, отрицательные — списания).
// Операции: accrual (начисление за выполненный заказ), redeem (списание при оформлении), refund (возврат при отмене заказа),
// manual (корректировка администратором), expire (сгорание).
export const bonusTransactions = pgTable('bonus_transactions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  orderId: integer('order_id').references(() => orders.id, { onDelete: 'set null' }),
  amount: integer('amount').notNull(),
  kind: text('kind').notNull(), // accrual | redeem | refund | manual | expire
  comment: text('comment'),
  createdBy: integer('created_by').references(() => users.id, { onDelete: 'set null' }), // кто сделал ручную корректировку
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('bonus_tx_user_idx').on(t.userId, t.createdAt),
  // Защита от повторов: по одному заказу может быть не более одного начисления, одного списания и одного возврата.
  // (У ручных операций order_id пустой, а в PostgreSQL пустые значения в уникальном индексе не конфликтуют.)
  uniqueIndex('bonus_tx_order_kind_uniq').on(t.orderId, t.kind),
]);

// ---- Этап 8: онлайн-оплата ----
// Одна запись = одна попытка оплаты у платёжного провайдера. У заказа их может быть несколько (первая не прошла, клиент нажал «Оплатить» снова).
// Номер карты и прочие платёжные данные здесь НЕ хранятся: они вводятся только на странице провайдера.
export const payments = pgTable('payments', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
  provider: text('provider').notNull(),                       // yookassa
  providerPaymentId: text('provider_payment_id').notNull(),   // идентификатор платежа у провайдера
  status: text('status').notNull().default('pending'),        // pending | succeeded | canceled
  amountKop: integer('amount_kop').notNull(),
  confirmationUrl: text('confirmation_url'),                  // страница оплаты у провайдера
  refundState: text('refund_state'),                          // null | needed (деньги надо вернуть вручную) | done
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  paidAt: timestamp('paid_at', { withTimezone: true }),
}, (t) => [uniqueIndex('payments_provider_id_uniq').on(t.provider, t.providerPaymentId), index('payments_order_idx').on(t.orderId)]);

// Журнал серверных уведомлений провайдера: защита от повторной обработки одного и того же события и след для разбора споров.
export const paymentEvents = pgTable('payment_events', {
  id: serial('id').primaryKey(),
  provider: text('provider').notNull(),
  eventKey: text('event_key').notNull(),                      // «событие:платёж», например payment.succeeded:2f1c...
  receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
  processedAt: timestamp('processed_at', { withTimezone: true }),
}, (t) => [uniqueIndex('payment_events_key_uniq').on(t.provider, t.eventKey)]);

// ---- Этап 8: уведомления ----
// Журнал отправки уведомлений: видно, что ушло, а что нет (и почему). Тексты сообщений и адреса получателей не хранятся.
export const notificationLog = pgTable('notification_log', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id').references(() => orders.id, { onDelete: 'cascade' }),
  event: text('event').notNull(),          // order_created | order_paid | order_refund_needed | status_changed
  audience: text('audience').notNull(),    // admin | customer
  channel: text('channel').notNull(),      // telegram | max | email
  ok: boolean('ok').notNull(),
  error: text('error'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('notification_log_order_idx').on(t.orderId)]);
