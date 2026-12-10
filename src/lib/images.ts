import { randomBytes } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { UserError } from './admin-utils';

// Фото лежат вне папки public и отдаются через /uploads/... (см. src/app/uploads). Путь можно сменить переменной UPLOAD_DIR
// (например, на постоянный диск хостинга, который не затирается при обновлении проекта).
export const UPLOAD_ROOT = path.resolve(process.env.UPLOAD_DIR || path.join(process.cwd(), 'storage', 'uploads'));
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const ALLOWED = new Set(['jpeg', 'png', 'webp']);

// В базе хранится путь «products/<имя>.webp»; рядом лежит уменьшенная копия «<имя>_s.webp» для карточек каталога.
import { isSafeImagePath, thumbOf } from './images-shared';
export { isSafeImagePath, thumbOf };

// Проверяет, что файл действительно изображение (по содержимому, а не по расширению), убирает метаданные (GPS и т. п.),
// поворачивает по EXIF и сохраняет в WebP: основной размер до 1600 px и миниатюра 480 px.
export async function saveProductImage(file: File): Promise<string> {
  if (!file.size) throw new UserError('Файл пустой');
  if (file.size > MAX_UPLOAD_BYTES) throw new UserError(`Файл «${file.name.slice(0, 40)}» больше 10 МБ`);
  return saveProductImageBuffer(Buffer.from(await file.arrayBuffer()), file.name);
}

// Общая часть для загрузки из админки и для скрипта импорта фотографий (npm run photos:import).
export async function saveProductImageBuffer(input: Buffer, label: string): Promise<string> {
  let format: string | undefined;
  try { format = (await sharp(input, { limitInputPixels: 60_000_000 }).metadata()).format; } catch { throw new UserError(`Файл «${label.slice(0, 40)}» не удалось прочитать как изображение`); }
  if (!format || !ALLOWED.has(format)) throw new UserError('Допустимы только фотографии JPG, PNG или WebP');
  const name = randomBytes(12).toString('hex');
  try {
    const base = () => sharp(input, { limitInputPixels: 60_000_000 }).rotate();
    const [main, thumb] = await Promise.all([
      base().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer(),
      base().resize({ width: 480, height: 600, fit: 'cover', position: 'attention' }).webp({ quality: 78 }).toBuffer(),
    ]);
    await mkdir(path.join(UPLOAD_ROOT, 'products'), { recursive: true });
    await Promise.all([writeFile(path.join(UPLOAD_ROOT, `products/${name}.webp`), main), writeFile(path.join(UPLOAD_ROOT, `products/${name}_s.webp`), thumb)]);
  } catch (e) {
    if (e instanceof UserError) throw e;
    console.error('saveProductImage failed', e);
    throw new UserError(`Не удалось обработать «${label.slice(0, 40)}»`);
  }
  return `products/${name}.webp`;
}

export async function deleteImageFiles(p: string) {
  if (!isSafeImagePath(p)) return;
  for (const rel of [p, thumbOf(p)]) await unlink(path.join(UPLOAD_ROOT, rel)).catch((e) => { if (e?.code !== 'ENOENT') console.error('unlink failed', rel, e); });
}
export const readImage = (rel: string) => readFile(path.join(UPLOAD_ROOT, rel));
