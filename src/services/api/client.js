// Central HTTP configuration for the real backend.
//   VITE_USE_MOCK=true|false     demo services (default) or the Express API
//   VITE_API_BASE_URL=...        where the Express API lives
import i18n from '../../i18n';

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api').replace(/\/+$/, '');
export const USE_MOCK = String(import.meta.env.VITE_USE_MOCK ?? 'true').toLowerCase() !== 'false';

export class ApiError extends Error {
  constructor(code, status = 0, message = '') {
    super(message || code);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

// The session token. "Remember me" keeps it across browser restarts.
const TOKEN_KEY = 'snehbhoj-token';
const storages = () => [window.localStorage, window.sessionStorage];

export const session = {
  get() {
    try {
      return storages().map((s) => s.getItem(TOKEN_KEY)).find(Boolean) ?? null;
    } catch {
      return null;
    }
  },
  set(token, remember) {
    this.clear();
    try {
      (remember ? window.localStorage : window.sessionStorage).setItem(TOKEN_KEY, token);
    } catch {
      /* storage unavailable: the session lasts until reload */
    }
  },
  clear() {
    try {
      storages().forEach((s) => s.removeItem(TOKEN_KEY));
    } catch {
      /* ignore */
    }
  },
};

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (handler) => {
  onUnauthorized = handler;
};

// Error body expected from the backend: { "error": { "code": "...", "message": "..." } }
export async function request(path, { method = 'GET', body } = {}) {
  const token = session.get();
  const headers = { 'Accept-Language': i18n.language };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch {
    throw new ApiError('NETWORK');
  }

  let data = null;
  try {
    const raw = await response.text();
    data = raw ? JSON.parse(raw) : null;
  } catch {
    data = null;
  }

  if (!response.ok) {
    const code = data?.error?.code ?? (response.status === 401 ? 'UNAUTHENTICATED' : response.status === 403 ? 'FORBIDDEN' : 'generic');
    if (response.status === 401 && token && !path.startsWith('/auth/')) onUnauthorized();
    throw new ApiError(code, response.status, data?.error?.message ?? data?.message);
  }
  return data;
}

// Translated text for an error: known codes first, otherwise the server's own message.
export function errorText(error, t) {
  // keep the server's detail: it says which place, order or collector is the problem
  if (['NOT_CONNECTED', 'NOT_ELIGIBLE', 'INVALID_STATE'].includes(error?.code) && error.message !== error.code) {
    return `${t(`errors.${error.code}`)} (${error.message})`;
  }
  if (error?.code && i18n.exists(`errors.${error.code}`) && error.code !== 'generic') return t(`errors.${error.code}`);
  if (error?.message && error.message !== error.code) return error.message;
  return t('errors.generic');
}
