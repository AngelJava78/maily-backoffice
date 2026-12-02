import { vi } from 'vitest';

import { createHttpClient } from '@/shared/api/httpClient';

import { CLINICS_API_BASE_URL } from './handlers/licenseReviews/baseUrl';
import type { ServiceAnswer } from './usersClient';

/** The address of a path of mailySoft-clinicas in the tests: `clinicsUrl('/api/v1/…')`. */
export function clinicsUrl(path: string): string {
  return `${CLINICS_API_BASE_URL}${path}`;
}

/** An HTTP client for the API tests that sends the token of the given Auth0 account. */
export function createClinicsClient(sub = 'auth0|admin') {
  const onSessionExpired = vi.fn<() => void>();
  const client = createHttpClient({
    baseUrl: CLINICS_API_BASE_URL,
    getAccessToken: () => Promise.resolve(`test-token:${sub}`),
    onSessionExpired,
  });
  return { client, onSessionExpired, authorization: `Bearer test-token:${sub}` };
}

/**
 * Calls the simulator of mailySoft-clinicas with `fetch`, without the client of the application:
 * `callClinics('/api/v1/professional-reviews/pending')`. By default it asks as the administrator; a
 * `sub` of `null` sends no token. The body of a JSON answer is parsed; any other is kept as text.
 */
export async function callClinics(
  path: string,
  options: { readonly sub?: string | null; readonly method?: string; readonly body?: unknown } = {},
): Promise<ServiceAnswer> {
  const { sub = 'auth0|admin', method = 'GET', body } = options;
  const headers: Record<string, string> = {};
  if (sub !== null) {
    headers.Authorization = `Bearer test-token:${sub}`;
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const response = await fetch(clinicsUrl(path), {
    method,
    headers,
    body: body === undefined ? null : JSON.stringify(body),
  });
  const text = await response.text();
  const isJson = response.headers.get('content-type')?.includes('application/json') === true;
  const parsed: unknown = text === '' ? null : isJson ? JSON.parse(text) : text;
  return { status: response.status, body: parsed, headers: response.headers };
}
