import ProductCard, { PhotoSlot } from '@/components/ProductCard';
import { getSettings } from '@/lib/admin';
import { getCategories, getHeroPhoto, listFlagged, listWorks } from '@/lib/catalog';
import { thumbOf } from '@/lib/images-shared';
import { SITE, rub } from '@/lib/site';
import { getStores } from '@/lib/stores';

// Тексты первого экрана, предложений и доставки редактируются в админке (Настройки). Пустое значение — стандартный текст или скрытый блок.
const HERO_TEXT = 'Откройте каталог, выберите букет и заберите его сами или закажите доставку.';

export default async function Home() {
  const [stores, cats, popular, fresh, works, heroFallback, cfg] = await Promise.all([
    getStores(), getCategories(), listFlagged('popular'), listFlagged('new'), listWorks(4), getHeroPhoto(),
    getSettings(['home_hero_title', 'home_hero_text', 'home_offers', 'delivery_info', 'delivery_fee_kop'] as const),
  ]);
  const s = stores[0];
  const hero = popular[0]?.image ? { image: popular[0].image, title: popular[0].title } : heroFallback;
  const fee = Number.parseInt(cfg.delivery_fee_kop ?? '', 10);
  const Row = ({ id, title, items }: { id: string; title: string; items: typeof popular }) => !items.length ? null : (
    <section id={id} className="section">
      <div className="wrap">
        <h2 className="text-4xl sm:text-5xl">{title}</h2>
        <div className="mt-10 grid grid-cols-2 gap-x-5 gap-y-10 lg:grid-cols-4">{items.map((p) => <ProductCard key={p.slug} p={p} />)}</div>
      </div>
    </section>
  );
  return (
    <>
      <section className="wrap grid items-center gap-10 py-12 sm:py-20 lg:grid-cols-[1.15fr_0.85fr] lg:gap-16">
        <div>
          <h1 className="text-5xl sm:text-7xl">{cfg.home_hero_title || <>Букеты и композиции, собранные в&nbsp;{SITE.city}е</>}</h1>
          <p className="mt-6 max-w-[34rem] text-lg text-ink-soft">{cfg.home_hero_text || HERO_TEXT}</p>
          <div className="mt-9 flex flex-wrap gap-3">
            <a href="/catalog" className="btn btn-primary">Смотреть каталог</a>
            <a href="/#delivery" className="btn btn-quiet">Как получить заказ</a>
          </div>
          {s && <p className="mt-6 text-ink-soft">{s.hours}</p>}
        </div>
        <div className="mx-auto w-full max-w-sm lg:max-w-none">
          <div className="overflow-hidden rounded-t-[999px] rounded-b-2xl border border-sand">
            {hero ? <img src={`/uploads/${hero.image}`} alt={hero.title} className="aspect-[3/4] w-full object-cover" /> : <PhotoSlot className="aspect-[3/4]" />}
          </div>
        </div>
      </section>

      <section id="catalog" className="section bg-linen">
        <div className="wrap">
          <h2 className="text-4xl sm:text-5xl">Каталог</h2>
          <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {cats.map((c) => (
              <li key={c.id}><a href={`/catalog?category=${c.slug}`} className="flex min-h-28 items-end rounded-2xl border border-sand bg-milk p-6 font-display text-3xl transition-colors hover:bg-blush/50">{c.title}</a></li>
            ))}
          </ul>
        </div>
      </section>

      <Row id="popular" title="Популярные букеты" items={popular} />
      <Row id="new" title="Новинки" items={fresh} />

      {works.length > 0 && (
        <section id="works" className="section">
          <div className="wrap">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 className="text-4xl sm:text-5xl">Наши работы</h2>
              <a href="/works" className="btn btn-quiet">Вся галерея</a>
            </div>
            <ul className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-4">
              {works.map((w) => <li key={w.path}><a href="/works"><img src={`/uploads/${thumbOf(w.path)}`} alt={w.title} loading="lazy" className="aspect-[4/5] w-full rounded-2xl border border-sand object-cover" /></a></li>)}
            </ul>
          </div>
        </section>
      )}

      {cfg.home_offers && (
        <section className="section bg-blush/40"><div className="wrap">
          <h2 className="text-4xl sm:text-5xl">Специальные предложения</h2>
          <p className="mt-4 max-w-prose whitespace-pre-line">{cfg.home_offers}</p>
        </div></section>
      )}

      <section className="section">
        <div className="wrap grid gap-10 md:grid-cols-3">
          {[
            ['Работаем каждый день', s ? s.hours + '.' : 'График работы скоро появится.'],
            ['Самовывоз или курьер', 'Заберите букет в салоне или закажите доставку по адресу.'],
            ['Открытки и мелочи к букету', 'К заказу можно добавить открытку, упаковку или небольшой подарок.'],
          ].map(([t, d]) => (
            <div key={t} className="border-t border-sage pt-5">
              <h3 className="text-3xl">{t}</h3>
              <p className="mt-2 text-ink-soft">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="delivery" className="section bg-linen">
        <div className="wrap">
          <h2 className="text-4xl sm:text-5xl">Доставка и самовывоз</h2>
          <div className="mt-10 grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-sand bg-milk p-7">
              <h3 className="text-3xl">Самовывоз</h3>
              <p className="mt-3 text-ink-soft">{s ? `${s.address}${s.floor ? `, ${s.floor}` : ''}. ${s.hours}.` : 'Адрес магазина скоро появится.'}</p>
            </div>
            <div className="rounded-2xl border border-sand bg-milk p-7">
              <h3 className="text-3xl">Курьером</h3>
              <p className="mt-3 whitespace-pre-line text-ink-soft">{cfg.delivery_info || 'Доставим букет по указанному адресу в выбранное время.'}</p>
              {Number.isFinite(fee) && <p className="mt-3">Стоимость доставки: {fee > 0 ? rub(fee) : 'бесплатно'}</p>}
            </div>
          </div>
        </div>
      </section>

      {stores.length > 0 && (
        <section id="stores" className="section">
          <div className="wrap">
            <h2 className="text-4xl sm:text-5xl">{stores.length > 1 ? 'Наши магазины' : 'Наш магазин'}</h2>
            <div className="mt-10 grid gap-8 md:grid-cols-2">
              {stores.map((st) => (
                <div key={st.id}>
                  <h3 className="text-3xl">{st.name}</h3>
                  <p className="mt-3">{st.address}{st.floor ? `, ${st.floor}` : ''}</p>
                  <p className="text-ink-soft">{st.hours}</p>
                  <ul className="mt-3">{st.phoneLinks.map((p) => <li key={p.label}>{p.href ? <a href={p.href} className="hover:underline">{p.label}</a> : p.label}</li>)}</ul>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {s && (
        <section id="contacts" className="section bg-sage text-milk">
          <div className="wrap">
            <h2 className="text-4xl text-milk sm:text-5xl">Свяжитесь с нами</h2>
            <p className="mt-4 max-w-prose text-milk/85">Позвоните, и мы поможем подобрать букет под повод и бюджет.</p>
            <div className="mt-8 grid gap-2 text-2xl sm:grid-cols-2">
              {s.phoneLinks.map((p) => p.href ? <a key={p.label} href={p.href} className="hover:underline">{p.label}</a> : <span key={p.label}>{p.label}</span>)}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
