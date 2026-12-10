// Без доступа к файловой системе и sharp: можно импортировать и в серверных, и в клиентских компонентах.
export const thumbOf = (p: string) => p.replace(/\.webp$/, '_s.webp');
export const isSafeImagePath = (p: string) => /^products\/[a-f0-9]{24}(_s)?\.webp$/.test(p);
