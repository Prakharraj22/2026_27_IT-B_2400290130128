// Real HTTP client wired to the NestJS backend (`/v1` API, see Backend/README.md).
// Handles base URL config, JWT storage, the standard error envelope, and
// transparent access-token refresh on 401 responses.

export const BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) || 'http://localhost:3000/v1';

export const SESSION_KEY = 'careerai-session-id';
const ACCESS_TOKEN_KEY = 'careerai-access-token';
const REFRESH_TOKEN_KEY = 'careerai-refresh-token';

export function simulateLatency<T>(data: T, ms = 500): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(data), ms));
}

export class ApiError extends Error {
  code: string;
  details: Record<string, unknown>;
  status: number;

  constructor(status: number, code: string, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getAccessToken(): string | null {
  return localStorage.getItem(ACCESS_TOKEN_KEY);
}

export function getRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_TOKEN_KEY);
}

export function hasAuthTokens(): boolean {
  return !!getRefreshToken();
}

let session = 0;
const sessionId = () => localStorage.getItem(SESSION_KEY);

export function setTokens(accessToken: string, refreshToken: string): void {
  session++;
  refreshInFlight = null;
  localStorage.setItem(SESSION_KEY, crypto.randomUUID());
  localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
}

export function setAccessToken(accessToken: string): void {
  localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
}

export function clearTokens(): void {
  session++;
  refreshInFlight = null;
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
}

// Set by AppContext so the client can force a logout when refresh fails,
// without this module needing to import the router or app state.
let onSessionExpired: (() => void) | null = null;
export function setSessionExpiredHandler(handler: () => void): void {
  onSessionExpired = handler;
}

let refreshInFlight: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return null;

  if (!refreshInFlight) {
    const owner = session;
    const identity = sessionId();
    refreshInFlight = fetch(`${BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    }).then(async res => {
      if (res.status === 401) return null;
      if (!res.ok) throw new ApiError(res.status, 'REFRESH_FAILED', 'Please retry.');
      const body = await res.json();
      if (owner !== session || identity !== sessionId() || refreshToken !== getRefreshToken()) throw new Error('Session changed');
      setAccessToken(body.accessToken);
      localStorage.setItem(REFRESH_TOKEN_KEY, body.refreshToken);
      return body.accessToken as string;
    }).finally(() => {
      if (owner === session) refreshInFlight = null;
    });
  }

  return refreshInFlight;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  auth?: boolean; // defaults to true
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}, isRetry = false): Promise<T> {
  const owner = session;
  const identity = sessionId();
  const checkSession = () => {
    if (auth && (owner !== session || identity !== sessionId())) throw new Error('Session changed');
  };
  const { method = 'GET', body, auth = true } = options;

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (body instanceof FormData) delete headers['Content-Type'];
  if (auth) {
    const token = getAccessToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
  });

  checkSession();
  if (res.status === 401 && auth && !isRetry) {
    if (headers.Authorization !== `Bearer ${getAccessToken()}` && getAccessToken()) {
      return apiRequest<T>(path, options, true);
    }
    const newAccessToken = await refreshAccessToken();
    checkSession();
    if (newAccessToken) {
      return apiRequest<T>(path, options, true);
    }
    clearTokens();
    onSessionExpired?.();
    throw new ApiError(401, 'UNAUTHORIZED', 'Session expired. Please log in again.');
  }

  if (res.status === 204) return undefined as T;

  const payload = await res.json().catch(() => null);

  checkSession();
  if (!res.ok) {
    const err = payload?.error;
    throw new ApiError(res.status, err?.code || 'UNKNOWN_ERROR', err?.message || 'Something went wrong.', err?.details || {});
  }

  return payload as T;
}
