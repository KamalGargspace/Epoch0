export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000').replace(/\/$/, '');
const MOCK_OVERRIDE_KEY = 'loanflow_use_mocks_override';

export function isMockMode() {
  try {
    const override = window.localStorage.getItem(MOCK_OVERRIDE_KEY);
    if (override === 'true') return true;
    if (override === 'false') return false;
  } catch {
    // ignore storage errors
  }
  return import.meta.env.VITE_USE_MOCKS === 'true';
}

export function setMockModeOverride(enabled) {
  try {
    window.localStorage.setItem(MOCK_OVERRIDE_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore
  }
}

export class ApiError extends Error {
  constructor(message, status = 500, details = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

export async function apiRequest(path, options = {}) {
  const url = `${API_BASE_URL}${path}`;
  const isFormData = options.body instanceof FormData;

  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers || {}),
  };

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await response.json().catch(() => null)
    : await response.text().catch(() => null);

  if (!response.ok) {
    const detail = data?.detail;
    const message = Array.isArray(detail)
      ? detail.map((d) => `${d.loc?.slice(-1)[0] || 'field'}: ${d.msg}`).join('; ')
      : detail || data?.message || data?.error || `Request failed with status ${response.status}`;
    throw new ApiError(message, response.status, data);
  }

  return data;
}

export async function checkBackendHealth() {
  return apiRequest('/health');
}
