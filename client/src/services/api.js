const TOKEN_STORAGE_KEY = 'netflix_platform_jwt';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token) {
  if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
  else localStorage.removeItem(TOKEN_STORAGE_KEY);
}

export async function apiRequest(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(path, {
    credentials: 'include',
    ...options,
    headers,
  });

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { message: text };
  }

  if (!res.ok) {
    const err = new Error(data?.message || `Error HTTP ${res.status}`);
    err.statusCode = res.status;
    err.code = data?.error || 'REQUEST_FAILED';
    err.requestId = data?.requestId || res.headers.get('x-request-id');
    throw err;
  }

  return data;
}

export function formatNumber(num) {
  if (num === null || num === undefined || num === '') return '—';
  const n = Number(num);
  if (!Number.isFinite(n)) return '—';

  const abs = Math.abs(n);
  const fmt = (val, suffix) => {
    const rounded = val >= 100 ? Math.round(val) : Math.round(val * 10) / 10;
    return `${rounded}${suffix}`;
  };

  if (abs >= 1e9) return fmt(n / 1e9, 'B');
  if (abs >= 1e6) return fmt(n / 1e6, 'M');
  if (abs >= 1e3) return fmt(n / 1e3, 'K');
  return String(Math.round(n));
}

export function formatExactNumber(num) {
  if (num === null || num === undefined || num === '') return '—';
  const n = Number(num);
  if (!Number.isFinite(n)) return '—';
  return new Intl.NumberFormat('es-EC').format(n);
}
