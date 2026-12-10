// Статическая проверка защиты админки: без запущенной базы убеждаемся, что НИ ОДНО действие и НИ ОДНА страница не забыли проверку доступа.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { isSafeImagePath, thumbOf } from './images-shared';

const root = path.join(process.cwd(), 'src/app/admin');
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(path.join(d, n)).isDirectory() ? walk(path.join(d, n)) : [path.join(d, n)]));
const files = walk(root);

// 1. Каждая серверная функция из actions.ts начинается с requireStaff (до любого обращения к данным).
const actions = readFileSync(path.join(root, 'actions.ts'), 'utf8');
assert.ok(actions.startsWith("'use server'"));
const fns = [...actions.matchAll(/export async function (\w+)\(fd: FormData\) \{\n([^\n]*)/g)];
assert.ok(fns.length >= 15, `ожидалось ≥15 действий, найдено ${fns.length}`);
for (const [, name, first] of fns) assert.match(first, /requireStaff\(/, `${name}: первая строка должна вызывать requireStaff`);
assert.equal([...actions.matchAll(/export (async )?(function|const)/g)].length, fns.length, 'в actions.ts не должно быть других экспортов');

// 2. Каждая страница (page.tsx) и layout вызывают requireStaff.
for (const f of files.filter((f) => /(page|layout)\.tsx$/.test(f))) assert.match(readFileSync(f, 'utf8'), /requireStaff\(/, `${path.relative(root, f)} без проверки доступа`);

// 3. Админка нигде не рендерит HTML из пользовательских данных без экранирования.
for (const f of files) assert.doesNotMatch(readFileSync(f, 'utf8'), /dangerouslySetInnerHTML/, f);

// 4. Пути к фото: допустимы только созданные системой; обход каталогов невозможен.
assert.ok(isSafeImagePath('products/0123456789abcdef01234567.webp') && isSafeImagePath('products/0123456789abcdef01234567_s.webp'));
for (const bad of ['../etc/passwd', 'products/../x.webp', 'products/ABC.webp', 'products/0123456789abcdef01234567.png', '/products/0123456789abcdef01234567.webp', 'products/0123456789abcdef01234567.webp/..', 'products/0123456789abcdef0123456.webp']) assert.ok(!isSafeImagePath(bad), bad);
assert.equal(thumbOf('products/0123456789abcdef01234567.webp'), 'products/0123456789abcdef01234567_s.webp');
console.log(`admin-guard: проверено действий — ${fns.length}, страниц и layout — ${files.filter((f) => /(page|layout)\.tsx$/.test(f)).length}`);
