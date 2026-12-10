import type { Metadata } from 'next';
import AuthForm from '@/components/AuthForm';

export const metadata: Metadata = { title: 'Восстановление доступа', robots: { index: false } };

export default function ForgotPage() {
  return <div className="wrap max-w-md py-12 sm:py-16"><h1 className="text-5xl">Забыли пароль?</h1><p className="mt-3 text-ink-soft">Укажите почту — отправим ссылку для создания нового пароля.</p><AuthForm mode="forgot" /></div>;
}
