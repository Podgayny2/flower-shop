import type { Metadata } from 'next';
import CartView from '@/components/CartView';
export const metadata: Metadata = { title: 'Корзина' };
export default function CartPage() {
  return <div className="wrap py-12 sm:py-16"><h1 className="text-5xl sm:text-6xl">Корзина</h1><CartView /></div>;
}
