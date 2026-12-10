import { optionsToText } from '@/lib/admin-utils';
import { thumbOf } from '@/lib/images-shared';
import { deleteImage, deleteProduct, makeMainImage, saveProduct } from '../actions';
import { Check, Field } from '../ui';

type P = { id: number; title: string; description: string | null; composition: string | null; size: string | null; priceKop: number | null; categoryId: number | null; inStock: boolean; isHidden: boolean; isPopular: boolean; isNew: boolean; popularity: number };
export default function ProductForm({ p, cats, options = [], images = [], canDelete = false }: {
  p?: P; cats: { id: number; title: string }[]; options?: { name: string; priceDeltaKop: number }[]; images?: { id: number; path: string }[]; canDelete?: boolean;
}) {
  return (
    <>
      <form action={saveProduct} encType="multipart/form-data" className="card grid gap-5">
        {p && <input type="hidden" name="id" value={p.id} />}
        <Field label="Название *"><input name="title" required minLength={2} maxLength={150} defaultValue={p?.title} className="input" /></Field>
        <div className="grid gap-5 sm:grid-cols-3">
          <Field label="Цена, ₽" hint="Пусто — «цена требует уточнения»"><input name="price" inputMode="decimal" defaultValue={p?.priceKop == null ? '' : String(p.priceKop / 100)} className="input" /></Field>
          <Field label="Категория"><select name="categoryId" defaultValue={p?.categoryId ?? ''} className="input"><option value="">Без категории</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></Field>
          <Field label="Размер" hint="Например: диаметр 30 см"><input name="size" maxLength={100} defaultValue={p?.size ?? ''} className="input" /></Field>
        </div>
        <Field label="Описание"><textarea name="description" rows={4} maxLength={3000} defaultValue={p?.description ?? ''} className="input" /></Field>
        <Field label="Состав букета"><textarea name="composition" rows={3} maxLength={1000} defaultValue={p?.composition ?? ''} className="input" /></Field>
        <Field label="Дополнительные опции" hint="По одной в строке: «Название | доплата в рублях», например «Подарочная упаковка | 300»."><textarea name="options" rows={3} defaultValue={optionsToText(options)} className="input font-mono text-sm" /></Field>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Check name="inStock" label="В наличии" on={p ? p.inStock : true} /><Check name="isHidden" label="Скрыть с сайта" on={p?.isHidden} />
          <Check name="isNew" label="Новинка" on={p?.isNew} /><Check name="isPopular" label="Популярный" on={p?.isPopular} />
        </div>
        <Field label="Порядок в «Популярных» (больше — выше)"><input name="popularity" type="number" min={0} max={1000} defaultValue={p?.popularity ?? 0} className="input !w-32" /></Field>
        <Field label={p ? 'Добавить фотографии' : 'Фотографии'} hint="JPG, PNG или WebP, до 10 МБ каждая, всего до 12. Файлы сжимаются автоматически, служебные данные (геометки) удаляются.">
          <input type="file" name="images" accept="image/jpeg,image/png,image/webp" multiple className="input" />
        </Field>
        <div><button className="btn btn-primary">{p ? 'Сохранить' : 'Создать товар'}</button></div>
      </form>

      {p && (
        <section className="card mt-6"><h3 className="text-2xl">Фотографии</h3>
          {!images.length ? <p className="mt-3 text-ink-soft">Фотографий нет. Загрузите их формой выше.</p> : (
            <ul className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {images.map((im, i) => (
                <li key={im.id}>
                  <img src={`/uploads/${thumbOf(im.path)}`} alt="" className="aspect-[4/5] w-full rounded-xl border border-sand object-cover" />
                  <div className="mt-2 flex flex-wrap gap-2">
                    {i > 0 && <form action={makeMainImage}><input type="hidden" name="productId" value={p.id} /><input type="hidden" name="imageId" value={im.id} /><button className="btn btn-quiet btn-sm">Главная</button></form>}
                    {i === 0 && <span className="badge">главная</span>}
                    <form action={deleteImage}><input type="hidden" name="productId" value={p.id} /><input type="hidden" name="imageId" value={im.id} /><button className="btn btn-quiet btn-sm">Удалить</button></form>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {p && canDelete && (
        <details className="card mt-6"><summary className="cursor-pointer text-red-800">Удалить товар…</summary>
          <p className="mt-3 text-ink-soft">Товар, его фотографии и опции будут удалены безвозвратно. В уже оформленных заказах название и цена сохранятся. Если товар нужно лишь убрать с сайта, отметьте «Скрыть с сайта».</p>
          <form action={deleteProduct} className="mt-3"><input type="hidden" name="id" value={p.id} /><button className="btn btn-danger btn-sm">Да, удалить «{p.title}»</button></form>
        </details>
      )}
    </>
  );
}
