/** @type {import('next').NextConfig} */
// bodySizeLimit: в админке за один раз можно загрузить несколько фотографий (каждая до 10 МБ).
// Защитные заголовки. CSP: скрипты и стили только с самого сайта (inline нужен самому Next.js); сайт нельзя встроить в чужую страницу;
// формы отправляются только на свой адрес. HSTS включается только в production (нужен HTTPS).
const prod = process.env.NODE_ENV === 'production';
const csp = [
  "default-src 'self'", "img-src 'self' data:", "style-src 'self' 'unsafe-inline'", `script-src 'self' 'unsafe-inline'${prod ? '' : " 'unsafe-eval'"}`,
  "font-src 'self' data:", "connect-src 'self'", "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'", "object-src 'none'",
].join('; ');
const headers = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
  ...(prod ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }] : []),
];
export default {
  reactStrictMode: true, poweredByHeader: false,
  experimental: { serverActions: { bodySizeLimit: '30mb' } },
  async headers() { return [{ source: '/:path*', headers }]; },
};
