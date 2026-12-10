'use client';
import { useEffect, useRef, useState } from 'react';
import type { Work } from '@/lib/catalog';
import { thumbOf } from '@/lib/images-shared';

// Галерея с просмотром фотографий в увеличенном размере. Работает на нативном <dialog>: Esc закрывает, стрелки листают.
export default function WorksGallery({ works }: { works: Work[] }) {
  const [i, setI] = useState<number | null>(null);
  const dlg = useRef<HTMLDialogElement>(null);
  const n = works.length;
  const w = i === null ? null : works[i];

  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    if (i !== null && !d.open) d.showModal();
    if (i === null && d.open) d.close();
  }, [i]);

  const step = (dir: 1 | -1) => setI((c) => (c === null ? c : (c + dir + n) % n));
  return (
    <>
      <ul className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
        {works.map((x, idx) => (
          <li key={x.path}>
            <button type="button" onClick={() => setI(idx)} className="group block w-full overflow-hidden rounded-2xl border border-sand text-left" aria-label={`Открыть фото: ${x.title}`}>
              <img src={`/uploads/${thumbOf(x.path)}`} alt={x.title} loading="lazy" className="aspect-[4/5] w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
            </button>
          </li>
        ))}
      </ul>
      <dialog
        ref={dlg}
        onClose={() => setI(null)}
        onClick={(e) => { if (e.target === dlg.current) setI(null); }}
        onKeyDown={(e) => { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); }}
        className="m-auto w-[min(96vw,56rem)] rounded-2xl border border-sand bg-milk p-0 backdrop:bg-ink/60"
        aria-label="Просмотр фотографии"
      >
        {w && (
          <div className="relative">
            <img src={`/uploads/${w.path}`} alt={w.title} className="mx-auto max-h-[78vh] w-auto max-w-full object-contain" />
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-sand px-5 py-4">
              <div>
                <p className="font-display text-2xl">{w.title}</p>
                {w.categoryTitle && <p className="text-sm text-ink-soft">{w.categoryTitle}</p>}
              </div>
              <a href={`/catalog/${w.slug}`} className="btn btn-primary btn-sm">Смотреть в каталоге</a>
            </div>
            <button type="button" onClick={() => setI(null)} className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-milk/90 text-2xl" aria-label="Закрыть">×</button>
            {n > 1 && (
              <>
                <button type="button" onClick={() => step(-1)} className="absolute left-3 top-1/3 flex h-11 w-11 items-center justify-center rounded-full bg-milk/90 text-2xl" aria-label="Предыдущее фото">‹</button>
                <button type="button" onClick={() => step(1)} className="absolute right-3 top-1/3 flex h-11 w-11 items-center justify-center rounded-full bg-milk/90 text-2xl" aria-label="Следующее фото">›</button>
              </>
            )}
          </div>
        )}
      </dialog>
    </>
  );
}
