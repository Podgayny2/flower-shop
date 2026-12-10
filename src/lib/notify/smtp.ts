import net from 'node:net';
import tls from 'node:tls';
import { randomUUID } from 'node:crypto';

// Минимальный SMTP-клиент без внешних библиотек: одно письмо — одно соединение. Поддерживает вход по логину и паролю
// (AUTH PLAIN/LOGIN) и три режима защиты соединения: ssl (порт 465), starttls (порт 587), none (только для проверок на своём компьютере).
export type SmtpConfig = { host: string; port: number; secure: 'ssl' | 'starttls' | 'none'; user?: string; password?: string; from: string; rejectUnauthorized?: boolean; timeoutMs?: number };
export type Mail = { to: string | string[]; subject: string; text: string };
export class SmtpError extends Error {}

const clean = (s: string) => s.replace(/[\r\n]+/g, ' ').trim();                         // защита от внедрения заголовков
const addrOnly = (s: string) => { const m = /<([^<>]+)>\s*$/.exec(s); return clean(m ? m[1] : s); };
const okAddr = (s: string) => /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(s);
const b64 = (s: string | Buffer) => Buffer.from(s).toString('base64');
const encHeader = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);
function encFrom(from: string) { const m = /^(.*?)\s*<([^<>]+)>$/.exec(from); return m && m[1].trim() ? `${encHeader(m[1].trim().replace(/^"|"$/g, ''))} <${m[2]}>` : addrOnly(from); }

export function buildMessage(cfg: Pick<SmtpConfig, 'from' | 'host'>, m: Mail, date = new Date()): string {
  const to = (Array.isArray(m.to) ? m.to : [m.to]).map(clean);
  const body = b64(m.text.replace(/\r?\n/g, '\r\n')).replace(/.{76}/g, '$&\r\n');
  return [
    `From: ${encFrom(clean(cfg.from))}`, `To: ${to.join(', ')}`, `Subject: ${encHeader(clean(m.subject))}`, `Date: ${date.toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${randomUUID()}@${addrOnly(cfg.from).split('@')[1] || cfg.host}>`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '', body,
  ].join('\r\n');
}

export async function sendSmtp(cfg: SmtpConfig, m: Mail): Promise<void> {
  const rawTo = Array.isArray(m.to) ? m.to : [m.to];
  if (rawTo.some((a) => /[\r\n]/.test(a)) || /[\r\n]/.test(cfg.from)) throw new SmtpError('Недопустимые символы в адресе'); // попытка внедрить лишние команды или заголовки
  const rcpts = rawTo.map((a) => addrOnly(a));
  if (!rcpts.length || !rcpts.every(okAddr)) throw new SmtpError('Некорректный адрес получателя');
  const sender = addrOnly(cfg.from);
  if (!okAddr(sender)) throw new SmtpError('Некорректный адрес отправителя (SMTP_FROM)');
  const message = buildMessage(cfg, m).replace(/^\./gm, '..'); // «dot-stuffing»: строка из одной точки иначе завершила бы письмо

  let sock: net.Socket = cfg.secure === 'ssl'
    ? tls.connect({ host: cfg.host, port: cfg.port, servername: cfg.host, rejectUnauthorized: cfg.rejectUnauthorized !== false })
    : net.connect({ host: cfg.host, port: cfg.port });
  const timeout = cfg.timeoutMs ?? 20_000;
  let buf = '';
  let waiter: ((e?: Error) => void) | null = null;
  let failure: Error | null = null;
  const wake = (e?: Error) => { if (e) failure ??= e; const w = waiter; waiter = null; w?.(); };
  const attach = (s: net.Socket) => {
    s.setTimeout(timeout, () => { wake(new SmtpError('SMTP-сервер не отвечает (таймаут)')); s.destroy(); });
    s.on('data', (d) => { buf += d.toString('utf8'); wake(); });
    s.on('error', (e) => wake(new SmtpError(`Ошибка соединения: ${e.message}`)));
    s.on('close', () => wake(new SmtpError('SMTP-сервер закрыл соединение')));
  };
  attach(sock);

  // Ответ SMTP может состоять из нескольких строк «250-...», последняя — «250 ...».
  async function reply(expect: number[]): Promise<string> {
    for (;;) {
      const lines = buf.split('\r\n');
      const done = lines.findIndex((l) => /^\d{3} /.test(l));
      if (done >= 0) {
        const text = lines.slice(0, done + 1).join('\n');
        buf = lines.slice(done + 1).join('\r\n');
        const code = Number(text.slice(0, 3));
        if (!expect.includes(code)) throw new SmtpError(`SMTP ${code}: ${text.split('\n').pop()?.slice(4)}`);
        return text;
      }
      if (failure) throw failure;
      await new Promise<void>((r) => { waiter = r as () => void; });
    }
  }
  const cmd = async (line: string, expect: number[]) => { sock.write(line + '\r\n'); return reply(expect); };

  try {
    await reply([220]);
    let ehlo = await cmd('EHLO flower-shop.local', [250]);
    if (cfg.secure === 'starttls') {
      if (!/STARTTLS/i.test(ehlo)) throw new SmtpError('Сервер не поддерживает STARTTLS — пароль не отправлен');
      await cmd('STARTTLS', [220]);
      sock.removeAllListeners('data'); sock.removeAllListeners('close'); sock.removeAllListeners('error'); sock.setTimeout(0);
      sock = tls.connect({ socket: sock, servername: cfg.host, rejectUnauthorized: cfg.rejectUnauthorized !== false });
      buf = ''; attach(sock);
      await new Promise<void>((res, rej) => { sock.once('secureConnect', () => res()); sock.once('error', (e) => rej(new SmtpError(`TLS: ${e.message}`))); });
      ehlo = await cmd('EHLO flower-shop.local', [250]);
    }
    if (cfg.user) {
      if (/AUTH[^\n]*PLAIN/i.test(ehlo)) await cmd(`AUTH PLAIN ${b64(`\0${cfg.user}\0${cfg.password ?? ''}`)}`, [235]);
      else if (/AUTH[^\n]*LOGIN/i.test(ehlo)) { await cmd('AUTH LOGIN', [334]); await cmd(b64(cfg.user), [334]); await cmd(b64(cfg.password ?? ''), [235]); }
      else throw new SmtpError('Сервер не предлагает вход по паролю (AUTH)');
    }
    await cmd(`MAIL FROM:<${sender}>`, [250]);
    for (const r of rcpts) await cmd(`RCPT TO:<${r}>`, [250, 251]);
    await cmd('DATA', [354]);
    await cmd(message + '\r\n.', [250]);
    await cmd('QUIT', [221]).catch(() => undefined);
  } finally { sock.destroy(); }
}
