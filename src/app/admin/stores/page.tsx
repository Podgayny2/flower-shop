import { db } from '@/db';
import { stores } from '@/db/schema';
import { requireStaff } from '@/lib/admin';
import { deleteStore, saveStore } from '../actions';
import { Check, Field, Flash, type SP } from '../ui';

type S = typeof stores.$inferSelect;
function StoreForm({ s }: { s?: S }) {
  return (
    <div>
    <form action={saveStore} className="card grid gap-4">
      {s && <input type="hidden" name="id" value={s.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Название *"><input name="name" required maxLength={100} defaultValue={s?.name} className="input" /></Field>
        <Field label="Адрес *"><input name="address" required maxLength={200} defaultValue={s?.address} className="input" /></Field>
        <Field label="Этаж / уточнение"><input name="floor" maxLength={50} defaultValue={s?.floor ?? ''} className="input" /></Field>
        <Field label="График работы *"><input name="hours" required maxLength={200} defaultValue={s?.hours} className="input" placeholder="Ежедневно с 09:00 до 21:00" /></Field>
      </div>
      <Field label="Телефоны" hint="По одному в строке."><textarea name="phones" rows={3} defaultValue={s?.phones.join('\n')} className="input" /></Field>
      <div className="flex flex-wrap items-end gap-5">
        <Field label="Порядок"><input name="sortOrder" type="number" min={0} defaultValue={s?.sortOrder ?? 0} className="input !w-24" /></Field>
        <Check name="isActive" label="Показывать на сайте и для самовывоза" on={s ? s.isActive : true} />
        <button className="btn btn-primary btn-sm">{s ? 'Сохранить' : 'Добавить магазин'}</button>
      </div>
    </form>
    {s && <form action={deleteStore} className="mt-2 px-2"><input type="hidden" name="id" value={s.id} /><button className="text-sm text-red-800 underline">Удалить магазин</button></form>}
    </div>
  );
}
export default async function StoresPage({ searchParams }: { searchParams: SP }) {
  await requireStaff('stores.manage', '/admin/stores');
  const rows = await db.select().from(stores).orderBy(stores.sortOrder, stores.id);
  return (
    <>
      <Flash sp={await searchParams} />
      <div className="space-y-5">{rows.map((s) => <StoreForm key={s.id} s={s} />)}</div>
      <h2 className="mb-4 mt-10 text-3xl">Новый магазин</h2><StoreForm />
    </>
  );
}
