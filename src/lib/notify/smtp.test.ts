import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import tls from 'node:tls';
import { buildMessage, sendSmtp, SmtpError } from './smtp';

// Макет SMTP-сервера: записывает, что ему прислали. Проверяем режимы none, ssl и starttls.
type Got = { cmds: string[]; data: string; auth?: string };
function fakeServer(opts: { tlsOpts?: tls.TlsOptions; startTls?: tls.TlsOptions; rejectAuth?: boolean; noStartTlsAdvert?: boolean }) {
  const got: Got = { cmds: [], data: '' };
  const handler = (sock: net.Socket) => {
    let cur: net.Socket = sock, buf = '', inData = false;
    const w = (s: string) => cur.write(s + '\r\n');
    w('220 test ESMTP');
    const feed = (d: Buffer) => {
      buf += d.toString('utf8');
      for (;;) {
        if (inData) { const i = buf.indexOf('\r\n.\r\n'); if (i < 0) return; got.data = buf.slice(0, i); buf = buf.slice(i + 5); inData = false; w('250 queued'); continue; }
        const i = buf.indexOf('\r\n'); if (i < 0) return;
        const line = buf.slice(0, i); buf = buf.slice(i + 2); got.cmds.push(line.startsWith('AUTH ') ? 'AUTH ***' : line);
        if (line.startsWith('EHLO')) w(`250-test\r\n250-AUTH PLAIN LOGIN${opts.startTls && !opts.noStartTlsAdvert && !(cur instanceof tls.TLSSocket) ? '\r\n250-STARTTLS' : ''}\r\n250 8BITMIME`);
        else if (line === 'STARTTLS') { w('220 go'); const t = new tls.TLSSocket(sock, { isServer: true, ...opts.startTls }); cur = t; t.on('data', feed); buf = ''; }
        else if (line.startsWith('AUTH PLAIN ')) { got.auth = Buffer.from(line.slice(11), 'base64').toString('utf8'); w(opts.rejectAuth ? '535 5.7.8 bad credentials' : '235 ok'); }
        else if (line.startsWith('MAIL FROM') || line.startsWith('RCPT TO')) w('250 ok');
        else if (line === 'DATA') { w('354 go'); inData = true; }
        else if (line === 'QUIT') { w('221 bye'); cur.end(); }
        else w('500 ?');
      }
    };
    sock.on('data', feed); sock.on('error', () => undefined);
  };
  const server = opts.tlsOpts ? tls.createServer(opts.tlsOpts, handler) : net.createServer(handler);
  return new Promise<{ port: number; got: Got; close: () => void }>((res) => server.listen(0, '127.0.0.1', () => res({ port: (server.address() as net.AddressInfo).port, got, close: () => server.close() })));
}
const decodeBody = (data: string) => Buffer.from(data.split('\r\n\r\n')[1].replace(/\r\n/g, ''), 'base64').toString('utf8');
const mail = { to: ['boss@example.ru', 'Иван <ivan@example.ru>'], subject: 'Новый заказ № 1 🌸', text: 'Строка 1\n.\nСтрока с точкой в начале\nКонец' };
const base = { host: '127.0.0.1', from: 'Салон цветов <shop@example.ru>', user: 'shop@example.ru', password: 'p@ss', rejectUnauthorized: false, timeoutMs: 5000 };

async function main() {
  // сообщение
  const msg = buildMessage({ from: 'Салон цветов <shop@example.ru>', host: 'h' }, { to: 'a@b.ru', subject: 'Тема\r\nBcc: evil@x.ru', text: 'x' });
  assert.match(msg, /^From: =\?UTF-8\?B\?[A-Za-z0-9+/=]+\?= <shop@example\.ru>/); assert.doesNotMatch(msg, /\r\nBcc:/); assert.match(msg, /Content-Type: text\/plain; charset=utf-8/); assert.ok(msg.split('\r\n').every((l) => l.length <= 998));

  // 1. без шифрования (только проверка)
  let s = await fakeServer({});
  await sendSmtp({ ...base, port: s.port, secure: 'none' }, mail);
  assert.equal(s.got.auth, '\0shop@example.ru\0p@ss'); assert.ok(s.got.cmds.includes('MAIL FROM:<shop@example.ru>')); assert.ok(s.got.cmds.includes('RCPT TO:<boss@example.ru>')); assert.ok(s.got.cmds.includes('RCPT TO:<ivan@example.ru>'));
  assert.equal(decodeBody(s.got.data), 'Строка 1\r\n.\r\nСтрока с точкой в начале\r\nКонец'); assert.match(s.got.data, /Subject: =\?UTF-8\?B\?/); s.close();

  // 2. TLS (порт 465) и STARTTLS (порт 587) с самоподписанным сертификатом
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'smtp-'));
  execSync(`openssl req -x509 -newkey rsa:2048 -nodes -keyout ${dir}/k.pem -out ${dir}/c.pem -days 2 -subj /CN=127.0.0.1 2>/dev/null`);
  const cert = { key: fs.readFileSync(`${dir}/k.pem`), cert: fs.readFileSync(`${dir}/c.pem`) };
  s = await fakeServer({ tlsOpts: cert });
  await sendSmtp({ ...base, port: s.port, secure: 'ssl' }, mail);
  assert.equal(s.got.auth, '\0shop@example.ru\0p@ss'); assert.equal(decodeBody(s.got.data).split('\r\n')[0], 'Строка 1'); s.close();
  s = await fakeServer({ startTls: cert });
  await sendSmtp({ ...base, port: s.port, secure: 'starttls' }, mail);
  assert.ok(s.got.cmds.indexOf('STARTTLS') > 0 && s.got.cmds.filter((c) => c.startsWith('EHLO')).length === 2); assert.equal(s.got.auth, '\0shop@example.ru\0p@ss'); s.close();
  // сертификат не доверенный → отправка не выполняется (проверка включена по умолчанию)
  s = await fakeServer({ tlsOpts: cert });
  await assert.rejects(() => sendSmtp({ ...base, rejectUnauthorized: undefined, port: s.port, secure: 'ssl' }, mail), SmtpError); assert.equal(s.got.auth, undefined); s.close();
  // сервер не умеет STARTTLS → пароль не отправляется
  s = await fakeServer({ startTls: cert, noStartTlsAdvert: true });
  await assert.rejects(() => sendSmtp({ ...base, port: s.port, secure: 'starttls' }, mail), /STARTTLS/); assert.equal(s.got.auth, undefined); s.close();

  // 3. ошибки: неверный пароль, плохие адреса, недоступный сервер
  s = await fakeServer({ rejectAuth: true });
  await assert.rejects(() => sendSmtp({ ...base, port: s.port, secure: 'none' }, mail), /SMTP 535/); s.close();
  await assert.rejects(() => sendSmtp({ ...base, port: 1, secure: 'none' }, { ...mail, to: 'не-адрес' }), /получателя/);
  await assert.rejects(() => sendSmtp({ ...base, port: 1, secure: 'none' }, { ...mail, to: 'a@b.ru\r\nRCPT TO:<x@y.ru>' }), /Недопустимые символы/);
  await assert.rejects(() => sendSmtp({ ...base, port: 1, secure: 'none' }, mail), SmtpError);
  console.log('notify/smtp: все проверки пройдены');
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
