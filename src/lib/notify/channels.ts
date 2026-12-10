import { sendSmtp, type SmtpConfig } from './smtp';

// Каналы доставки. Каждый включается только своими настройками в .env; без настроек канал считается выключенным.
// Тексты ошибок не содержат ключей и токенов: в журнал и в админку они не попадают.
export type Channel = 'telegram' | 'max' | 'email';
export const CHANNEL_LABELS: Record<Channel, string> = { telegram: 'Telegram', max: 'MAX', email: 'Почта' };

const list = (v: string | undefined) => (v ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const env = (k: string) => process.env[k]?.trim() || '';

export const telegramConfigured = () => !!env('TELEGRAM_BOT_TOKEN') && list(process.env.TELEGRAM_CHAT_IDS).length > 0;
export const maxConfigured = () => !!env('MAX_BOT_TOKEN') && list(process.env.MAX_CHAT_IDS).length > 0;
export const smtpConfig = (): SmtpConfig | null => {
  const host = env('SMTP_HOST'), from = env('SMTP_FROM');
  if (!host || !from) return null;
  const port = Number(env('SMTP_PORT')) || 465, s = env('SMTP_SECURE').toLowerCase();
  return { host, port, from, user: env('SMTP_USER') || undefined, password: process.env.SMTP_PASSWORD, secure: s === 'ssl' || s === 'starttls' || s === 'none' ? s : port === 465 ? 'ssl' : 'starttls' };
};
export const adminEmails = () => list(process.env.ADMIN_EMAILS);
export const emailConfigured = () => !!smtpConfig();

export function configuredAdminChannels(): Channel[] {
  const c: Channel[] = [];
  if (telegramConfigured()) c.push('telegram');
  if (maxConfigured()) c.push('max');
  if (emailConfigured() && adminEmails().length) c.push('email');
  return c;
}

async function post(url: string, init: RequestInit, what: string) {
  let res: Response;
  try { res = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000) }); }
  catch { throw new Error(`${what}: нет связи с сервером`); }
  if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error(`${what}: ошибка ${res.status} ${String(d?.description ?? d?.message ?? '').slice(0, 120)}`.trim()); }
}

// Telegram: бот создаётся у @BotFather, chat_id — личный чат или группа, куда добавлен бот.
export async function sendTelegram(text: string) {
  const base = (env('TELEGRAM_API_URL') || 'https://api.telegram.org').replace(/\/$/, '');
  const failed: string[] = [];
  for (const chat of list(process.env.TELEGRAM_CHAT_IDS)) {
    try { await post(`${base}/bot${env('TELEGRAM_BOT_TOKEN')}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: chat, text: text.slice(0, 4000), disable_web_page_preview: true }) }, 'Telegram'); }
    catch (e) { failed.push((e as Error).message); }
  }
  if (failed.length) throw new Error(failed[0] + (failed.length > 1 ? ` (и ещё ${failed.length - 1})` : ''));
}

// MAX: бот платформы MAX для организаций. ВНИМАНИЕ: формат запроса написан по документации платформы, но с настоящим ботом не проверялся.
export async function sendMax(text: string) {
  const base = (env('MAX_API_URL') || 'https://platform-api.max.ru').replace(/\/$/, '');
  const failed: string[] = [];
  for (const chat of list(process.env.MAX_CHAT_IDS)) {
    try { await post(`${base}/messages?chat_id=${encodeURIComponent(chat)}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: env('MAX_BOT_TOKEN') }, body: JSON.stringify({ text: text.slice(0, 3900) }) }, 'MAX'); }
    catch (e) { failed.push((e as Error).message); }
  }
  if (failed.length) throw new Error(failed[0] + (failed.length > 1 ? ` (и ещё ${failed.length - 1})` : ''));
}

export async function sendEmail(to: string | string[], subject: string, text: string) {
  const cfg = smtpConfig();
  if (!cfg) throw new Error('Почта не настроена (SMTP_HOST, SMTP_FROM)');
  try { await sendSmtp(cfg, { to, subject, text }); }
  catch (e) { throw new Error(`Почта: ${(e as Error).message.replace(/\s+/g, ' ').slice(0, 200)}`); }
}
