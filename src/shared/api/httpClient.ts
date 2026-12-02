import { z } from 'zod';

import { ApiError, SessionExpiredError } from './ApiError';
import { runWithTimeout } from './timeout';

const DEFAULT_TIMEOUT_MS = 30_000;

export interface GetTokenOptions {
  /** `off` skips the in-memory cache and asks the provider for a fresh token. */
  readonly cacheMode?: 'on' | 'off';
}

/** Gives the access token of the current session; it throws `SessionExpiredError` when it cannot. */
export type GetAccessToken = (options?: GetTokenOptions) => Promise<string>;

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
type QueryValue = string | number | boolean | undefined;

export interface RequestOptions<TSchema extends z.ZodType> {
  /** Path relative to the base URL (`/api/v1/...`), or an absolute URL. */
  readonly path: string;
  /** Every response body is validated with this schema (constitution II). */
  readonly schema: TSchema;
  readonly method?: HttpMethod;
  readonly query?: Readonly<Record<string, QueryValue>>;
  readonly body?: unknown;
  readonly signal?: AbortSignal;
  /**
   * For the public routes of the platform (feature 016, research D3): it neither asks for the
   * token of the session nor sends it, it sends no cookies, and a 401 is one more error, so it
   * works when the token cannot be obtained and never ends the session.
   */
  readonly anonymous?: boolean;
  /** Time limit of this request, body included, instead of the one of the client. */
  readonly timeoutMs?: number;
}

export type GetOptions<TSchema extends z.ZodType> = Pick<
  RequestOptions<TSchema>,
  'schema' | 'query' | 'signal' | 'anonymous' | 'timeoutMs'
>;

export interface ProbeOptions {
  readonly signal?: AbortSignal;
  /** Time limit of the probe, instead of the one of the client. */
  readonly timeoutMs?: number;
}

/** What a probe gets back, whatever the status of the answer. */
export interface ProbeResult {
  readonly status: number;
  /** The JSON body, or `undefined` when it is empty or not JSON. Not validated: the caller does. */
  readonly body: unknown;
}

export interface HttpClient {
  request: <TSchema extends z.ZodType>(
    options: RequestOptions<TSchema>,
  ) => Promise<z.output<TSchema>>;
  get: <TSchema extends z.ZodType>(
    path: string,
    options: GetOptions<TSchema>,
  ) => Promise<z.output<TSchema>>;
  /**
   * An anonymous `GET` for the public health routes of the services (feature 016, research D3): it
   * answers with the status and the body whatever the status, because the 503 of `/health/ready`
   * is an answer of the health contract, not an error. A network failure, a time-out and a
   * cancellation still reject as in `request`. Only the direct check uses it (ESLint keeps it so).
   */
  probe: (path: string, options?: ProbeOptions) => Promise<ProbeResult>;
  /**
   * A `GET` for a file the service hands over, such as the certificate of a person (feature 029,
   * research D3): the same token, renewal on a 401, time limit and errors as `request`, but the
   * body of a successful answer is the file, whose media type must be the one asked for.
   */
  getBinary: (path: string, options: BinaryOptions) => Promise<BinaryResult>;
}

export interface BinaryOptions {
  /** The media type asked for (`Accept`) and required of the answer, such as `application/pdf`. */
  readonly accept: string;
  readonly query?: RequestOptions<z.ZodType>['query'];
  readonly signal?: AbortSignal;
  /** Time limit of this request, body included, instead of the one of the client. */
  readonly timeoutMs?: number;
}

/** A file as the service sent it; the caller decides what it may do with it. */
export interface BinaryResult {
  readonly blob: Blob;
  /** The `Content-Type` of the answer, already checked against `accept`. */
  readonly contentType: string;
}

export interface HttpClientConfig {
  /** Base URL of the API: an absolute URL or a path of this origin such as `/proxy/users`. */
  readonly baseUrl: string;
  readonly getAccessToken: GetAccessToken;
  /** Called once when the session cannot continue; the client then throws `SessionExpiredError`. */
  readonly onSessionExpired: () => void;
  /** Time limit of each request, body included. */
  readonly timeoutMs?: number;
}

export interface AnonymousHttpClientConfig {
  /** Base URL of the service: an absolute URL or a path of this origin such as `/proxy/patients`. */
  readonly baseUrl: string;
  /** Time limit of each request, body included. */
  readonly timeoutMs?: number;
}

/** How the client gets the token of the session and gives up on it; none for an anonymous one. */
interface Session {
  readonly getAccessToken: GetAccessToken;
  readonly onSessionExpired: () => void;
}

/** What was read of an answer: its text, or the file of a successful `getBinary`. */
type Payload =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'file'; readonly blob: Blob; readonly contentType: string | null };

interface RawResponse {
  readonly status: number;
  readonly payload: Payload;
}

/** Reads the body of an answer, inside the time limit of the request. */
type ReadBody = (response: Response) => Promise<Payload>;

const readText: ReadBody = async (response) => ({ kind: 'text', text: await response.text() });

/** A successful answer is the file; an error keeps its text, which carries the JSON of the service. */
const readFile: ReadBody = async (response) =>
  response.ok
    ? {
        kind: 'file',
        blob: await response.blob(),
        contentType: response.headers.get('content-type'),
      }
    : readText(response);

/** What `exchange` needs of a request. */
interface Exchange {
  readonly method: HttpMethod;
  readonly body?: unknown;
  readonly signal?: AbortSignal;
  readonly timeoutMs: number;
  readonly token: string | null;
  readonly anonymous: boolean;
  /** The `Accept` header: JSON unless a file is asked for. */
  readonly accept: string;
}

/** What `perform` needs of a request: its URL is already built. */
type PerformOptions = Omit<Exchange, 'token' | 'timeoutMs'> & { readonly timeoutMs?: number };

/** The media type of a `Content-Type`, without parameters and in lower case. */
function mediaTypeOf(contentType: string): string {
  return (contentType.split(';', 1)[0] ?? '').trim().toLowerCase();
}

/** The `Content-Type` of a file must be the media type asked for (constitution II). */
function contentTypeSchema(accept: string) {
  const expected = mediaTypeOf(accept);
  return z.string().refine((contentType) => mediaTypeOf(contentType) === expected);
}

function hasName(value: unknown, name: string): boolean {
  return typeof value === 'object' && value !== null && 'name' in value && value.name === name;
}

function isAbsoluteUrl(path: string): boolean {
  return /^[a-z][a-z\d+.-]*:\/\//i.test(path);
}

/** The body of a response, or `undefined` when it is empty or not JSON. */
function parseJson(text: string): unknown {
  if (text.trim() === '') {
    return undefined;
  }
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** The JSON body of what was read, or `undefined` for a file. */
function bodyOf(payload: Payload): unknown {
  return payload.kind === 'text' ? parseJson(payload.text) : undefined;
}

/** Thrown when work that cannot be cancelled is given up, to tell it from the work failing. */
class Abandoned extends Error {
  readonly reason: unknown;

  constructor(reason: unknown) {
    super('The operation was abandoned');
    this.name = 'Abandoned';
    this.reason = reason;
  }
}

/** Stops waiting for `work` as soon as `signal` aborts; `work` itself keeps running unattended. */
function abandonWhenAborted<T>(signal: AbortSignal, work: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const abandon = (): void => {
      reject(new Abandoned(signal.reason));
    };
    if (signal.aborted) {
      abandon();
    } else {
      signal.addEventListener('abort', abandon, { once: true });
    }
    work
      .then(resolve, reject)
      .finally(() => {
        signal.removeEventListener('abort', abandon);
      })
      .catch(() => undefined);
  });
}

/**
 * The only HTTP client of the application (constitution IV), built with or without a session. It
 * validates every response, tells apart network failures, time-outs and contract failures, renews
 * the token once on a 401 and sends the token only to the host of its base URL.
 */
function buildClient(
  config: { readonly baseUrl: string; readonly timeoutMs?: number },
  session: Session | null,
): HttpClient {
  const timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const base = new URL(config.baseUrl.replace(/\/+$/, ''), window.location.origin);
  const baseHref = base.href.replace(/\/+$/, '');

  function buildUrl(path: string, query: RequestOptions<z.ZodType>['query']): URL {
    const url = new URL(
      isAbsoluteUrl(path) ? path : `${baseHref}${path.startsWith('/') ? '' : '/'}${path}`,
    );
    for (const [name, value] of Object.entries(query ?? {})) {
      if (value !== undefined) {
        url.searchParams.append(name, String(value));
      }
    }
    return url;
  }

  async function obtainToken(active: Session, options?: GetTokenOptions): Promise<string> {
    try {
      return await (options === undefined
        ? active.getAccessToken()
        : active.getAccessToken(options));
    } catch (error) {
      if (error instanceof SessionExpiredError) {
        active.onSessionExpired();
      }
      throw error;
    }
  }

  /** A caller that gave up keeps its own reason, an expired limit is a timeout, the rest is network. */
  function toTransportError(error: unknown, callerSignal: AbortSignal | undefined): unknown {
    if (callerSignal?.aborted === true) {
      const reason: unknown = callerSignal.reason;
      return hasName(reason, 'TimeoutError') ? ApiError.timeout() : reason;
    }
    if (hasName(error, 'TimeoutError')) {
      return ApiError.timeout();
    }
    return hasName(error, 'AbortError') ? error : ApiError.network(error);
  }

  /**
   * Gets a token within the time of the request. Asking Auth0 cannot be cancelled and can be slow,
   * so it is given up when the time limit runs out or the caller cancels, as the request is, and
   * the time budget of the caller (FR-005) covers it.
   */
  async function acquireToken(
    active: Session,
    callerSignal: AbortSignal | undefined,
    limitMs: number,
    tokenOptions?: GetTokenOptions,
  ): Promise<string> {
    try {
      return await runWithTimeout(callerSignal, limitMs, (limit) =>
        abandonWhenAborted(limit, obtainToken(active, tokenOptions)),
      );
    } catch (error) {
      throw error instanceof Abandoned ? toTransportError(error.reason, callerSignal) : error;
    }
  }

  async function exchange(url: URL, request: Exchange, read: ReadBody): Promise<RawResponse> {
    const headers = new Headers({ Accept: request.accept });
    if (request.token !== null) {
      headers.set('Authorization', `Bearer ${request.token}`);
    }
    if (request.body !== undefined) {
      headers.set('Content-Type', 'application/json');
    }

    try {
      return await runWithTimeout(request.signal, request.timeoutMs, async (signal) => {
        const response = await fetch(url, {
          method: request.method,
          headers,
          body: request.body === undefined ? null : JSON.stringify(request.body),
          signal,
          // An anonymous request carries no credential of the browser either (FR-076 of 016).
          ...(request.anonymous ? { credentials: 'omit' as const } : {}),
        });
        return { status: response.status, payload: await read(response) };
      });
    } catch (error) {
      throw toTransportError(error, request.signal);
    }
  }

  /**
   * Sends a request with the token of the session when it goes to the configured host, renews the
   * token once on a 401 and ends the session if the request is refused again. Whatever the status
   * of the answer, it is returned: the caller decides what is an error.
   */
  async function perform(url: URL, options: PerformOptions, read: ReadBody): Promise<RawResponse> {
    const limitMs = options.timeoutMs ?? timeoutMs;
    // The token goes to the configured host only, never to an address that merely was asked for.
    const active = !options.anonymous && url.origin === base.origin ? session : null;
    const send = (token: string | null): Promise<RawResponse> =>
      exchange(url, { ...options, timeoutMs: limitMs, token }, read);

    let response = await send(
      active === null ? null : await acquireToken(active, options.signal, limitMs),
    );
    if (active !== null && response.status === 401) {
      response = await send(
        await acquireToken(active, options.signal, limitMs, { cacheMode: 'off' }),
      );
      if (response.status === 401) {
        active.onSessionExpired();
        throw new SessionExpiredError({
          cause: ApiError.fromResponse(response.status, bodyOf(response.payload)),
        });
      }
    }
    return response;
  }

  async function request<TSchema extends z.ZodType>(
    options: RequestOptions<TSchema>,
  ): Promise<z.output<TSchema>> {
    const response = await perform(
      buildUrl(options.path, options.query),
      {
        method: options.method ?? 'GET',
        body: options.body,
        signal: options.signal,
        timeoutMs: options.timeoutMs,
        anonymous: options.anonymous === true || session === null,
        accept: 'application/json',
      },
      readText,
    );

    if (response.status < 200 || response.status >= 300) {
      throw ApiError.fromResponse(response.status, bodyOf(response.payload));
    }

    const parsed = options.schema.safeParse(bodyOf(response.payload));
    if (!parsed.success) {
      throw ApiError.contract(
        response.status,
        `The response does not match the contract: ${parsed.error.message}`,
      );
    }
    return parsed.data;
  }

  async function getBinary(path: string, options: BinaryOptions): Promise<BinaryResult> {
    const { status, payload } = await perform(
      buildUrl(path, options.query),
      {
        method: 'GET',
        signal: options.signal,
        timeoutMs: options.timeoutMs,
        anonymous: session === null,
        accept: options.accept,
      },
      readFile,
    );
    // `readFile` keeps the text of every answer that is not a 2xx: that is the error of the service.
    if (payload.kind === 'text') {
      throw ApiError.fromResponse(status, bodyOf(payload));
    }
    const contentType = contentTypeSchema(options.accept).safeParse(payload.contentType);
    if (!contentType.success) {
      throw ApiError.contract(status, `The file is not of the media type ${options.accept}`);
    }
    return { blob: payload.blob, contentType: contentType.data };
  }

  async function probe(path: string, options: ProbeOptions = {}): Promise<ProbeResult> {
    const response = await exchange(
      buildUrl(path, undefined),
      {
        method: 'GET',
        signal: options.signal,
        timeoutMs: options.timeoutMs ?? timeoutMs,
        token: null,
        anonymous: true,
        accept: 'application/json',
      },
      readText,
    );
    return { status: response.status, body: bodyOf(response.payload) };
  }

  return {
    request,
    get: (path, options) => request({ ...options, path, method: 'GET' }),
    probe,
    getBinary,
  };
}

/** The client of a service of the platform, with the token of the session. */
export function createHttpClient(config: HttpClientConfig): HttpClient {
  const { baseUrl, timeoutMs, getAccessToken, onSessionExpired } = config;
  return buildClient({ baseUrl, timeoutMs }, { getAccessToken, onSessionExpired });
}

/**
 * A client whose every request is anonymous: for the services that the direct check of feature
 * 016 reaches from `VITE_HEALTH_DIRECT_SERVICES`, which never receive the token (research D4).
 */
export function createAnonymousHttpClient(config: AnonymousHttpClientConfig): HttpClient {
  return buildClient(config, null);
}
