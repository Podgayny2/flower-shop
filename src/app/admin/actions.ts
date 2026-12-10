'use server';
// Все действия админ-панели. Каждое начинается с requireStaff(<право>): без нужной роли оно не выполнится,
// даже если форму отправили вручную. Защиту от CSRF обеспечивает сам Next.js (проверка Origin для server actions).
import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import { categories, orderNotes, orders, payments, productImages, productOptions, products, stores, users } from '@/db/schema';
import { PAYMENTS_KEY, getPaymentState } from '@/lib/payments/config';
import { CHANNEL_LABELS, configuredAdminChannels } from '@/lib/notify/channels';
import { sendToAdmins } from '@/lib/notify';
import { adjustBonuses } from '@/lib/bonus';
import { pctToBps } from '@/lib/bonus-math';
import { requireStaff, run, setSettings } from '@/lib/admin';
import { UserError, checked, intField, parseOptions, parsePhones, parsePriceKop, slugify, str } from '@/lib/admin-utils';
import { deleteImageFiles, saveProductImage } from '@/lib/images';
import { ORDER_STATUSES, changeOrderStatus } from '@/lib/order-status';
import { STAFF_ROLES } from '@/lib/permissions';
import { isUnique } from '@/lib/security';

const ID_MAX = 2_147_483_647;
const id = (v: FormDataEntryValue | null) => intField(v, 0, 0, ID_MAX);
const MAX_IMAGES_PER_PRODUCT = 12;

// ---------- Заказы ----------
export async function setOrderStatus(fd: FormData) {
  const staff = await requireStaff('orders.manage');
  const orderId = id(fd.get('id')), back = `/admin/orders/${orderId}`, status = str(fd.get('status'), 20), note = str(fd.get('comment'), 300);
  await run(back, 'Статус изменён', async () => {
    if (!ORDER_STATUSES.includes(status)) throw new UserError('Выберите статус');
    const r = await changeOrderStatus(orderId, status, `${staff.name}${note ? ': ' + note : ''}`);
    if (!r.changed) throw new UserError(r.reason ?? 'Статус не изменён');
    return 'Статус изменён.' + (r.accrued ? ` Начислено бонусов: ${r.accrued}.` : '') + (r.refunded ? ` Возвращено бонусов: ${r.refunded}.` : '') + (r.moneyRefundNeeded ? ' ВНИМАНИЕ: заказ был оплачен онлайн — верните деньги клиенту в личном кабинете ЮKassa, затем отметьте это в заказе.' : '');
  });
}
export async function addOrderNote(fd: FormData) {
  const staff = await requireStaff('orders.manage');
  const orderId = id(fd.get('id')), text = str(fd.get('text'), 1000);
  await run(`/admin/orders/${orderId}`, 'Комментарий добавлен', async () => {
    if (!text) throw new UserError('Напишите комментарий');
    const [o] = await db.select({ id: orders.id }).from(orders).where(eq(orders.id, orderId)).limit(1);
    if (!o) throw new UserError('Заказ не найден');
    await db.insert(orderNotes).values({ orderId, authorId: staff.id, text });
  });
}

// ---------- Товары ----------
export async function saveProduct(fd: FormData) {
  await requireStaff('products.edit');
  const pid = id(fd.get('id')), back = pid ? `/admin/products/${pid}` : '/admin/products/new';
  await run(back, 'Товар сохранён', async () => {
    const title = str(fd.get('title'), 150);
    if (title.length < 2) throw new UserError('Укажите название товара');
    const priceKop = parsePriceKop(str(fd.get('price'), 20));
    const options = parseOptions(str(fd.get('options'), 3000));
    const categoryId = id(fd.get('categoryId')) || null;
    if (categoryId && !(await db.select({ id: categories.id }).from(categories).where(eq(categories.id, categoryId)).limit(1)).length) throw new UserError('Такой категории нет');
    const values = {
      title, description: str(fd.get('description'), 3000) || null, composition: str(fd.get('composition'), 1000) || null, size: str(fd.get('size'), 100) || null,
      priceKop, categoryId, inStock: checked(fd.get('inStock')), isHidden: checked(fd.get('isHidden')), isPopular: checked(fd.get('isPopular')), isNew: checked(fd.get('isNew')),
      popularity: intField(fd.get('popularity'), 0, 0, 1000),
    };
    const files = fd.getAll('images').filter((f): f is File => f instanceof File && f.size > 0);
    if (pid) {
      const [cur] = await db.select({ n: sql<number>`(select count(*)::int from product_images where product_id = ${pid})` }).from(products).where(eq(products.id, pid)).limit(1);
      if (!cur) throw new UserError('Товар не найден');
      if (cur.n + files.length > MAX_IMAGES_PER_PRODUCT) throw new UserError(`У товара может быть не больше ${MAX_IMAGES_PER_PRODUCT} фотографий`);
    } else if (files.length > MAX_IMAGES_PER_PRODUCT) throw new UserError(`Не больше ${MAX_IMAGES_PER_PRODUCT} фотографий`);

    const saved: string[] = [];
    try {
      for (const f of files) saved.push(await saveProductImage(f));
      const productId = await db.transaction(async (tx) => {
        let productId = pid;
        if (pid) {
          await tx.update(products).set(values).where(eq(products.id, pid));
          await tx.delete(productOptions).where(eq(productOptions.productId, pid));
        } else {
          const base = slugify(title);
          for (let i = 0; ; i++) { // slug уникален: при совпадении добавляем -2, -3 …
            try { [{ id: productId }] = await tx.transaction((t2) => t2.insert(products).values({ ...values, slug: i ? `${base}-${i + 1}` : base }).returning({ id: products.id })); break; }
            catch (e) { if (!isUnique(e) || i > 20) throw e; }
          }
        }
        if (options.length) await tx.insert(productOptions).values(options.map((o, i) => ({ productId, ...o, sortOrder: i })));
        if (saved.length) {
          const [m] = await tx.select({ n: sql<number>`coalesce(max(${productImages.sortOrder}), -1)::int` }).from(productImages).where(eq(productImages.productId, productId));
          await tx.insert(productImages).values(saved.map((path, i) => ({ productId, path, sortOrder: (m?.n ?? -1) + 1 + i })));
        }
        return productId;
      });
      return pid ? 'Товар сохранён' : { to: `/admin/products/${productId}`, msg: 'Товар создан. Теперь можно добавить фотографии и проверить карточку.' };
    } catch (e) {
      await Promise.all(saved.map(deleteImageFiles)); // не оставляем файлы без записи в базе
      throw e;
    }
  });
}
export async function toggleStock(fd: FormData) {
  await requireStaff('products.stock');
  await run('/admin/products', 'Наличие изменено', async () => {
    await db.update(products).set({ inStock: fd.get('value') === '1' }).where(eq(products.id, id(fd.get('id'))));
  });
}
export async function deleteProduct(fd: FormData) {
  await requireStaff('products.delete');
  const pid = id(fd.get('id'));
  await run('/admin/products', 'Товар удалён', async () => {
    const imgs = await db.select({ path: productImages.path }).from(productImages).where(eq(productImages.productId, pid));
    await db.delete(products).where(eq(products.id, pid)); // фото, опции и избранное удаляются каскадом; в старых заказах остаётся снимок названия и цены
    await Promise.all(imgs.map((i) => deleteImageFiles(i.path)));
  });
}
export async function deleteImage(fd: FormData) {
  await requireStaff('products.edit');
  const pid = id(fd.get('productId'));
  await run(`/admin/products/${pid}`, 'Фотография удалена', async () => {
    const [img] = await db.delete(productImages).where(and(eq(productImages.id, id(fd.get('imageId'))), eq(productImages.productId, pid))).returning({ path: productImages.path });
    if (img) await deleteImageFiles(img.path);
  });
}
export async function makeMainImage(fd: FormData) {
  await requireStaff('products.edit');
  const pid = id(fd.get('productId'));
  await run(`/admin/products/${pid}`, 'Главная фотография изменена', async () => {
    const [m] = await db.select({ n: sql<number>`coalesce(min(${productImages.sortOrder}), 0)::int` }).from(productImages).where(eq(productImages.productId, pid));
    await db.update(productImages).set({ sortOrder: (m?.n ?? 0) - 1 }).where(and(eq(productImages.id, id(fd.get('imageId'))), eq(productImages.productId, pid)));
  });
}

// ---------- Категории ----------
export async function saveCategory(fd: FormData) {
  await requireStaff('products.edit');
  const cid = id(fd.get('id')), title = str(fd.get('title'), 80);
  await run('/admin/categories', 'Категория сохранена', async () => {
    if (title.length < 2) throw new UserError('Укажите название категории');
    const v = { title, sortOrder: intField(fd.get('sortOrder'), 0, 0, 1000), isActive: checked(fd.get('isActive')) };
    if (cid) { await db.update(categories).set(v).where(eq(categories.id, cid)); return; } // slug при правке не меняется: ссылки на каталог остаются рабочими
    const base = slugify(title);
    for (let i = 0; ; i++) {
      try { await db.insert(categories).values({ ...v, slug: i ? `${base}-${i + 1}` : base }); return; }
      catch (e) { if (!isUnique(e) || i > 20) throw e; }
    }
  });
}
export async function deleteCategory(fd: FormData) {
  await requireStaff('products.delete');
  await run('/admin/categories', 'Категория удалена. Её товары остались без категории.', async () => { await db.delete(categories).where(eq(categories.id, id(fd.get('id')))); });
}

// ---------- Магазины ----------
export async function saveStore(fd: FormData) {
  await requireStaff('stores.manage');
  const sid = id(fd.get('id'));
  await run('/admin/stores', 'Магазин сохранён', async () => {
    const name = str(fd.get('name'), 100), address = str(fd.get('address'), 200), hours = str(fd.get('hours'), 200);
    if (name.length < 2 || address.length < 5 || hours.length < 2) throw new UserError('Заполните название, адрес и график работы');
    const v = { name, address, hours, floor: str(fd.get('floor'), 50) || null, phones: parsePhones(str(fd.get('phones'), 600)), sortOrder: intField(fd.get('sortOrder'), 0, 0, 1000), isActive: checked(fd.get('isActive')) };
    if (sid) await db.update(stores).set(v).where(eq(stores.id, sid)); else await db.insert(stores).values(v);
  });
}
export async function deleteStore(fd: FormData) {
  await requireStaff('stores.manage');
  const sid = id(fd.get('id'));
  await run('/admin/stores', 'Магазин удалён', async () => {
    const [n] = await db.select({ n: sql<number>`count(*)::int` }).from(orders).where(eq(orders.storeId, sid));
    if (n.n > 0) throw new UserError('С этим магазином связаны заказы. Чтобы убрать его с сайта, выключите «Показывать на сайте» вместо удаления.');
    await db.delete(stores).where(eq(stores.id, sid));
  });
}

// ---------- Клиенты и сотрудники ----------
export async function adjustUserBonus(fd: FormData) {
  const staff = await requireStaff('bonuses.adjust');
  const uid = id(fd.get('userId')), sign = fd.get('sign') === '-' ? -1 : 1, amount = intField(fd.get('amount'), 0, 0, 1_000_000) * sign;
  await run(`/admin/users/${uid}`, 'Бонусы изменены', async () => {
    if (amount === 0) throw new UserError('Укажите количество бонусов');
    return `Бонусы изменены. Новый баланс: ${await adjustBonuses(uid, amount, str(fd.get('comment'), 300), staff.id)}`;
  });
}
export async function setUserRole(fd: FormData) {
  const staff = await requireStaff('staff.manage');
  const uid = id(fd.get('userId')), role = str(fd.get('role'), 20);
  await run(`/admin/users/${uid}`, 'Роль изменена', async () => {
    if (uid === staff.id) throw new UserError('Свою роль изменить нельзя: так вы не потеряете доступ случайно. Это может сделать другой владелец.');
    if (role !== 'customer' && !(STAFF_ROLES as readonly string[]).includes(role)) throw new UserError('Неизвестная роль');
    const r = await db.update(users).set({ role }).where(eq(users.id, uid)).returning({ id: users.id });
    if (!r.length) throw new UserError('Пользователь не найден');
  });
}

// ---------- Настройки ----------
export async function saveContentSettings(fd: FormData) {
  await requireStaff('settings.content');
  await run('/admin/settings', 'Настройки сохранены', async () => {
    const fee = parsePriceKop(str(fd.get('deliveryFee'), 20), 'Стоимость доставки') ?? 0;
    const email = str(fd.get('contactEmail'), 150);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new UserError('Проверьте адрес почты');
    await setSettings({
      delivery_fee_kop: String(fee), home_hero_title: str(fd.get('heroTitle'), 120), home_hero_text: str(fd.get('heroText'), 400),
      home_offers: str(fd.get('offers'), 1000), delivery_info: str(fd.get('deliveryInfo'), 600), contact_email: email,
    });
  });
}
export async function saveBonusSettings(fd: FormData) {
  await requireStaff('settings.bonus');
  await run('/admin/settings', 'Правила бонусов сохранены. Они применяются к новым заказам.', async () => {
    const norm = (v: string, what: string) => {
      const t = v.replace(',', '.').trim();
      if (!/^\d{1,3}(\.\d{1,2})?$/.test(t) || pctToBps(t, -1) < 0) throw new UserError(`${what}: число от 0 до 100`);
      return String(Number(t));
    };
    await setSettings({ bonus_accrual_percent: norm(str(fd.get('accrual'), 8), 'Процент начисления'), bonus_max_pay_percent: norm(str(fd.get('maxPay'), 8), 'Максимум оплаты бонусами') });
  });
}

// ---------- Онлайн-оплата ----------
export async function savePaymentSettings(fd: FormData) {
  await requireStaff('payments.manage');
  const on = checked(fd.get('enabled'));
  await run('/admin/settings', on ? 'Онлайн-оплата включена' : 'Онлайн-оплата выключена. Новые заказы принимаются с оплатой при получении.', async () => {
    if (on && !(await getPaymentState()).configured) throw new UserError('Нельзя включить: на сервере не заданы ключи ЮKassa (YOOKASSA_SHOP_ID и YOOKASSA_SECRET_KEY в файле .env). См. DEPLOY.md.');
    await setSettings({ [PAYMENTS_KEY]: on ? '1' : '0' });
  });
}
// Деньги вернули вручную в личном кабинете ЮKassa — снимаем пометку «нужен возврат».
export async function markRefundDone(fd: FormData) {
  await requireStaff('payments.manage');
  const paymentId = id(fd.get('paymentId')), back = `/admin/orders/${id(fd.get('orderId'))}`;
  await run(back, 'Отмечено: деньги клиенту возвращены', async () => {
    const r = await db.update(payments).set({ refundState: 'done' }).where(and(eq(payments.id, paymentId), eq(payments.refundState, 'needed'))).returning({ id: payments.id });
    if (!r.length) throw new UserError('Для этого платежа возврат не требуется');
  });
}

// ---------- Уведомления ----------
// Пробное сообщение во все настроенные каналы: позволяет сразу проверить токены и адреса, не оформляя заказ.
export async function sendTestNotification(fd: FormData) {
  await requireStaff('settings.content');
  await run('/admin/settings', 'Тестовое сообщение отправлено', async () => {
    if (!configuredAdminChannels().length) throw new UserError('Ни один канал не настроен. Заполните TELEGRAM_*, MAX_* или SMTP_* и ADMIN_EMAILS в файле .env и перезапустите сайт (см. NOTIFICATIONS.md).');
    const res = await sendToAdmins('Проверка уведомлений', 'Проверка связи: это тестовое сообщение с сайта. Если вы его видите, уведомления о заказах будут приходить сюда.');
    const bad = res.filter((r) => !r.ok);
    if (bad.length) throw new UserError(`Не отправлено: ${bad.map((r) => `${CHANNEL_LABELS[r.channel]} — ${r.error}`).join('; ')}.` + (bad.length < res.length ? ` Дошло: ${res.filter((r) => r.ok).map((r) => CHANNEL_LABELS[r.channel]).join(', ')}.` : ''));
    return `Тестовое сообщение отправлено: ${res.map((r) => CHANNEL_LABELS[r.channel]).join(', ')}.`;
  });
}
