import { createConnection } from './wake.js';

export const API_URL = import.meta.env?.VITE_API_URL || 'http://localhost:8000/api';
export const connection = createConnection(API_URL + '/health');
const TOKEN_KEY = 'footscape.authToken';

export const getAuthToken = () => localStorage.getItem(TOKEN_KEY);
export const setAuthToken = (token) => localStorage.setItem(TOKEN_KEY, token);
export const clearAuthToken = () => localStorage.removeItem(TOKEN_KEY);

export async function apiRequest(path, { anonymous = false, ...options } = {}) {
  const token = anonymous ? null : getAuthToken();
  const request = {
    ...options,
    ...(anonymous && { credentials: 'omit', referrerPolicy: 'no-referrer' }),
    headers: {
      ...(!anonymous && { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  };
  const read = !options.method || options.method === 'GET';
  let response;
  for (let attempt = 0; attempt < 2; attempt++) {
    await connection.check();
    options.signal?.throwIfAborted();
    if (!anonymous && token !== getAuthToken()) throw new Error('Your session changed. Please try again.');
    try {
      response = await fetch(`${API_URL}${path}`, request);
      if (![502, 503, 504].includes(response.status)) {
        connection.ready();
        break;
      }
    } catch (error) {
      if (options.signal?.aborted) throw error;
      response = null;
    }
    connection.invalidate();
    // A lost response does not mean a write failed. Only repeat reads.
    if (!read || attempt === 1) {
      void connection.check().catch(() => {});
      throw new Error(read ? 'Unable to load data. Please try again.' : 'Connection interrupted. Check whether the action completed before trying again.');
    }
  }

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body.message || 'Something went wrong. Please try again.');
    error.field = body.field;
    error.status = response.status;
    error.code = body.code;
    error.details = body.details;
    throw error;
  }
  return body;
}
