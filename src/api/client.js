// HTTPS client for the Klass8 API, on Klass8's own server. Tokens live in the OS keychain
// (expo-secure-store); the access token is short-lived and refreshed on demand.
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { knownOffline } from '../lib/online';
import { askUpgrade } from '../lib/access';

import { API_BASE } from './base';

export { API_BASE };

const KEY = 'biospatial.session';
const memory = { session: null };

// SecureStore is native only; the web preview keeps the session in memory.
async function readStored() {
  if (Platform.OS === 'web') return memory.session;
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

async function writeStored(session) {
  memory.session = session;
  if (Platform.OS === 'web') return;
  try {
    if (session) await SecureStore.setItemAsync(KEY, JSON.stringify(session));
    else await SecureStore.deleteItemAsync(KEY);
  } catch {
    // keychain unavailable: the session only lasts for this launch
  }
}

let session = null;
let loaded = false;
let refreshing = null;
const listeners = new Set();

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'error', details } = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function loadSession() {
  if (!loaded) {
    session = await readStored();
    loaded = true;
  }
  return session;
}

export async function setSession(next) {
  session = next
    ? { accessToken: next.accessToken, refreshToken: next.refreshToken, expiresAt: Date.now() + (next.expiresIn || 900) * 1000 - 30_000 }
    : null;
  await writeStored(session);
}

// Fired when the server refuses the refresh token (session revoked or expired).
export function onSessionLost(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// Fired when the server answers that the platform charges are due, so the app
// locks at once instead of at its next start.
const paymentListeners = new Set();
export function onPaymentRequired(fn) {
  paymentListeners.add(fn);
  return () => paymentListeners.delete(fn);
}

async function raw(path, { method = 'GET', body, token, timeout = 20000, binary = false } = {}) {
  // Known to be offline: say so at once instead of waiting for a time-out.
  if (knownOffline()) throw new ApiError('You are offline. Connect to the internet to do this.', { code: 'offline' });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      signal: ctrl.signal,
      headers: {
        Accept: 'application/json',
        // This build follows the server's paywall (see worker/src/lib/auth.js).
        'x-klass8-client': '3', // 3: reads papers kept as printed pages
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    throw new ApiError(
      e?.name === 'AbortError' ? 'The connection timed out. Check your internet and try again.' : 'You are offline. Connect to the internet and try again.',
      { code: 'offline' }
    );
  } finally {
    clearTimeout(timer);
  }
  if (binary && res.ok) {
    try {
      return { bytes: await res.arrayBuffer(), type: res.headers.get('content-type') || '', cache: res.headers.get('x-voice-cache') || '' };
    } catch {
      throw new ApiError('The connection was interrupted. Try again.', { code: 'offline' });
    }
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    if (res.status === 402 && data?.code === 'payment_required') {
      paymentListeners.forEach((fn) => fn());
      askUpgrade(path.includes('/explain') || path.includes('/voice') ? 'explain' : path.includes('/mark') ? 'mark' : path.includes('/study') || path.includes('/tutor') || path.includes('/solve') ? 'ask' : 'generic');
    }
    throw new ApiError(data?.error || 'Something went wrong. Please try again.', { status: res.status, code: data?.code || 'error', details: data });
  }
  return data;
}

async function refreshSession() {
  if (!session?.refreshToken) throw new ApiError('Please log in.', { status: 401, code: 'unauthorized' });
  if (!refreshing) {
    refreshing = raw('/v1/auth/refresh', { method: 'POST', body: { refreshToken: session.refreshToken } })
      .then((next) => setSession(next))
      .catch(async (e) => {
        if (e.status === 401) {
          await setSession(null);
          // The reason goes along (a blocked account carries the admin's reason).
          listeners.forEach((fn) => fn(e));
        }
        throw e;
      })
      .finally(() => {
        refreshing = null;
      });
  }
  await refreshing;
}

export async function api(path, opts = {}) {
  const { auth = true, ...rest } = opts;
  if (!auth) return raw(path, rest);
  await loadSession();
  if (!session) throw new ApiError('Please log in.', { status: 401, code: 'unauthorized' });
  if (Date.now() > session.expiresAt) await refreshSession();
  try {
    return await raw(path, { ...rest, token: session.accessToken });
  } catch (e) {
    if (e.status !== 401 || !session) throw e;
    await refreshSession();
    return raw(path, { ...rest, token: session.accessToken });
  }
}

export const get = (p, o) => api(p, o);
export const post = (p, body, o) => api(p, { ...o, method: 'POST', body: body ?? {} });
export const patch = (p, body, o) => api(p, { ...o, method: 'PATCH', body });
export const put = (p, body, o) => api(p, { ...o, method: 'PUT', body });
// For audio and other files: resolves to { bytes: ArrayBuffer, type }.
export const postBytes = (p, body, o) => api(p, { ...o, method: 'POST', body: body ?? {}, binary: true });
export const del = (p, body, o) => api(p, { ...o, method: 'DELETE', body });

// The bare request, without the user's session, for the admin client (src/api/adminClient.js).
export { raw as rawRequest };
