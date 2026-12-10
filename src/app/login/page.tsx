import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import AuthForm from '@/components/AuthForm';
import { getCurrentUser } from '@/lib/auth';
import { safeNext } from '@/lib/auth-shared';

export const metadata: Metadata = { title: 'Вход', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  if (await getCurrentUser()) redirect(next);
  return <div className="wrap max-w-md py-12 sm:py-16"><h1 className="text-5xl">Вход</h1><p className="mt-3 text-ink-soft">Войдите, чтобы видеть свои заказы, бонусы и избранное.</p><AuthForm mode="login" next={next} /></div>;
}
