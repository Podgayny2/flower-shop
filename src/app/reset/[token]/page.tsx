import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import AuthForm from '@/components/AuthForm';

export const metadata: Metadata = { title: 'Новый пароль', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function ResetPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f]{64}$/.test(token)) notFound();
  return <div className="wrap max-w-md py-12 sm:py-16"><h1 className="text-5xl">Новый пароль</h1><AuthForm mode="reset" token={token} /></div>;
}
