// Данные магазина. На Этапе 7 переедут в базу и будут редактироваться из админки.
// «Требует уточнения» — значения, которых нет в источнике и которые нельзя придумывать.
export const TBD = 'Требует уточнения';

export const SITE = {
  name: 'Салон цветов', // TODO: название на вывеске — требует уточнения
  city: 'Иркутск',
};

export type Store = {
  id: string; name: string; address: string; floor?: string;
  phones: { label: string; href: string }[]; hours: string;
};

export const STORES: Store[] = [
  {
    id: 'tena-17', name: 'Салон цветов', address: 'Иркутск, проезд Юрия Тена, 17', floor: '1 этаж',
    hours: 'Ежедневно с 09:00 до 21:00',
    phones: [
      { label: '+7 911 433-27-93', href: 'tel:+79114332793' },
      { label: '+7 914 918-06-16', href: 'tel:+79149180616' },
      { label: '+7 (3952) 43-43-47', href: 'tel:+73952434347' },
      { label: '+7 991 433-27-93', href: 'tel:+79914332793' },
    ],
  },
];


export const rub = (kop: number) => new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(kop / 100);
