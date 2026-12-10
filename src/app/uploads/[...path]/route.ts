import { isSafeImagePath, readImage } from '@/lib/images';

// Отдаёт только файлы, имена которых создала сама система (24 hex-символа + .webp): выйти из папки с фотографиями нельзя.
// Имена случайные и не меняются, поэтому браузер может хранить их в кэше год.
export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const rel = (await params).path.join('/');
  if (!isSafeImagePath(rel)) return new Response('Not found', { status: 404 });
  try {
    const data = await readImage(rel);
    return new Response(new Uint8Array(data), { headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } });
  } catch { return new Response('Not found', { status: 404 }); }
}
