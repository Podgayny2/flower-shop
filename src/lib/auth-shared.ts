// Общие константы авторизации: без доступа к базе, годятся и для сервера, и для браузера.
export const PASSWORD_MIN = 8;
export const safeNext = (n?: string | null) => (n && n.startsWith('/') && !n.startsWith('//') && !n.startsWith('/\\') ? n : '/account');
