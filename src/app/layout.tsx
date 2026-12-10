import type { Metadata, Viewport } from 'next';
import '@fontsource/cormorant/cyrillic-500.css';
import '@fontsource/cormorant/latin-500.css';
import '@fontsource/cormorant/cyrillic-600.css';
import '@fontsource/cormorant/latin-600.css';
import '@fontsource/cormorant/cyrillic-500-italic.css';
import '@fontsource/cormorant/latin-500-italic.css';
import '@fontsource/jost/cyrillic-400.css';
import '@fontsource/jost/latin-400.css';
import '@fontsource/jost/cyrillic-500.css';
import '@fontsource/jost/latin-500.css';
import './globals.css';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { SITE } from '@/lib/site';

export const metadata: Metadata = {
  title: `${SITE.name} — букеты и цветочные композиции в Иркутске`,
  description: 'Готовые букеты, монобукеты, авторские композиции и подарочные наборы. Самовывоз и доставка по Иркутску.',
};
// Шапка и подвал читают магазины и настройки из базы, поэтому страницы формируются при запросе, а не при сборке.
export const dynamic = 'force-dynamic';
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#FBF8F2' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body><Header /><main>{children}</main><Footer /></body>
    </html>
  );
}
