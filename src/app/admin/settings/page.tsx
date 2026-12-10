import { requireStaff, getSettings, CONTENT_KEYS } from '@/lib/admin';
import { DEFAULT_ACCRUAL_BPS, DEFAULT_MAX_PAY_BPS } from '@/lib/bonus-math';
import { can } from '@/lib/permissions';
import { getPaymentState } from '@/lib/payments/config';
import { adminEmails, emailConfigured, maxConfigured, telegramConfigured } from '@/lib/notify/channels';
import { saveBonusSettings, saveContentSettings, savePaymentSettings, sendTestNotification } from '../actions';
import { Check, Field, Flash, type SP } from '../ui';

export default async function SettingsPage({ searchParams }: { searchParams: SP }) {
  const staff = await requireStaff('settings.content', '/admin/settings');
  const [s, b] = await Promise.all([getSettings(CONTENT_KEYS), getSettings(['bonus_accrual_percent', 'bonus_max_pay_percent'] as const)]);
  const fee = Number.parseInt(s.delivery_fee_kop ?? '0', 10) || 0;
  const pay = await getPaymentState();
  const siteUrl = (process.env.SITE_URL || 'https://ВАШ-САЙТ').replace(/\/$/, '');
  const hook = `${siteUrl}/api/payments/yookassa/webhook${process.env.PAYMENTS_WEBHOOK_SECRET ? '?key=<PAYMENTS_WEBHOOK_SECRET>' : ''}`;
  return (
    <>
      <Flash sp={await searchParams} />
      <form action={saveContentSettings} className="card grid gap-5">
        <h2 className="text-3xl">Доставка, контакты и главная страница</h2>
        <Field label="Стоимость курьерской доставки, ₽" hint="0 — доставка бесплатна. Применяется к новым заказам."><input name="deliveryFee" inputMode="decimal" defaultValue={String(fee / 100)} className="input !w-40" /></Field>
        <Field label="Условия доставки (блок «Курьером» на главной)" hint="Зоны, сроки, бесплатная доставка от суммы. Пусто — текст не показывается."><textarea name="deliveryInfo" rows={3} maxLength={600} defaultValue={s.delivery_info ?? ''} className="input" /></Field>
        <Field label="Заголовок первого экрана" hint="Пусто — стандартный заголовок."><input name="heroTitle" maxLength={120} defaultValue={s.home_hero_title ?? ''} className="input" /></Field>
        <Field label="Текст под заголовком"><textarea name="heroText" rows={3} maxLength={400} defaultValue={s.home_hero_text ?? ''} className="input" /></Field>
        <Field label="Специальные предложения" hint="Пусто — блок не показывается на главной."><textarea name="offers" rows={3} maxLength={1000} defaultValue={s.home_offers ?? ''} className="input" /></Field>
        <Field label="Почта для связи (в футере)"><input name="contactEmail" type="email" maxLength={150} defaultValue={s.contact_email ?? ''} className="input" /></Field>
        <p className="text-sm text-ink-soft">Адреса, телефоны и график работы редактируются в разделе «Магазины».</p>
        <div><button className="btn btn-primary">Сохранить</button></div>
      </form>

      <form action={sendTestNotification} className="card mt-6 grid gap-3">
        <h2 className="text-3xl">Уведомления администратору</h2>
        <p>О новых заказах, оплате, отмене и смене статуса. Каналы включаются настройками в файле .env на сервере.</p>
        <ul className="grid gap-1">
          {([['Telegram', telegramConfigured()], ['MAX', maxConfigured()], ['Почта (SMTP)', emailConfigured()], ['Адреса для писем администратору (ADMIN_EMAILS)', adminEmails().length > 0]] as const).map(([n, on]) => <li key={n}>{n}: <strong className={on ? 'text-sage-dark' : 'text-ink-soft'}>{on ? 'настроено' : 'не настроено'}</strong></li>)}
        </ul>
        <p className="text-sm text-ink-soft">Клиентам письма уходят, только если настроена почта и клиент указал e-mail при заказе.</p>
        <div><button className="btn btn-quiet">Отправить тестовое сообщение</button></div>
      </form>

      {can(staff.role, 'payments.manage') ? (
        <form action={savePaymentSettings} className="card mt-6 grid gap-4">
          <h2 className="text-3xl">Онлайн-оплата (ЮKassa)</h2>
          <p>Ключи ЮKassa на сервере: <strong className={pay.configured ? 'text-sage-dark' : 'text-red-800'}>{pay.configured ? 'заданы' : 'не заданы'}</strong>. Сейчас оплата на сайте: <strong>{pay.active ? 'принимается' : 'выключена'}</strong>.</p>
          <Check name="enabled" label="Принимать онлайн-оплату на сайте" on={pay.adminOn} />
          <p className="text-sm text-ink-soft">Если выключить, в корзине пропадёт выбор «Картой онлайн», сайт продолжит принимать заказы с оплатой при получении. Заказы, уже оформленные с онлайн-оплатой, сохранятся; платежи, которые клиенты успели начать, будут записаны как обычно.</p>
          {!pay.configured && <p className="text-sm text-red-800">Чтобы включить, укажите YOOKASSA_SHOP_ID и YOOKASSA_SECRET_KEY в файле .env на сервере и перезапустите сайт (см. DEPLOY.md).</p>}
          <p className="text-sm text-ink-soft">Адрес для уведомлений в личном кабинете ЮKassa (события «Успешная оплата» и «Отмена платежа»): <code className="break-all">{hook}</code></p>
          <div><button className="btn btn-primary">Сохранить</button></div>
        </form>
      ) : null}

      {can(staff.role, 'settings.bonus') ? (
        <form action={saveBonusSettings} className="card mt-6 grid gap-5">
          <h2 className="text-3xl">Бонусная программа</h2>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Начисление, % от оплаченных товаров" hint="Начисляется один раз, когда заказ получает статус «Выполнен»."><input name="accrual" inputMode="decimal" defaultValue={b.bonus_accrual_percent ?? String(DEFAULT_ACCRUAL_BPS / 100)} className="input !w-32" /></Field>
            <Field label="Максимум оплаты бонусами, % от товаров" hint="1 бонус = 1 ₽. Доставка бонусами не оплачивается."><input name="maxPay" inputMode="decimal" defaultValue={b.bonus_max_pay_percent ?? String(DEFAULT_MAX_PAY_BPS / 100)} className="input !w-32" /></Field>
          </div>
          <p className="text-sm text-ink-soft">Новые правила действуют для заказов, оформленных после сохранения. Процент начисления для уже оформленных заказов не меняется.</p>
          <div><button className="btn btn-primary">Сохранить правила</button></div>
        </form>
      ) : <p className="mt-6 text-sm text-ink-soft">Правила бонусной программы может менять только владелец.</p>}
    </>
  );
}
