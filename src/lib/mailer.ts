import { emailConfigured, sendEmail } from './notify/channels';

// Письма клиентам (например, восстановление пароля). Если почта не настроена (SMTP_* в .env), письмо не уходит, функция возвращает false.
// Ссылка восстановления пароля попадает в журнал только при NODE_ENV != production или MAIL_DEBUG_LOG=1.
export async function sendMail(m: { to: string; subject: string; text: string }): Promise<boolean> {
  if (emailConfigured()) {
    try { await sendEmail(m.to, m.subject, m.text); return true; }
    catch (e) { console.error(`[ПОЧТА] письмо не отправлено: ${(e as Error).message}`); return false; }
  }
  if (process.env.NODE_ENV !== 'production' || process.env.MAIL_DEBUG_LOG === '1') console.log(`[ПОЧТА НЕ НАСТРОЕНА] Кому: ${m.to}\nТема: ${m.subject}\n${m.text}`);
  else console.warn(`[ПОЧТА НЕ НАСТРОЕНА] письмо не отправлено: ${m.subject}`);
  return false;
}
