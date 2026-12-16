import { apiErrorSchema } from '@the-keep/shared';
import type { z } from 'zod';
import { config } from '@/config';
import { beginRequest, endRequest, parseServerTiming } from '@/lib/trace';

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;
  readonly issues: Array<{ path: string; message: string }>;

  constructor(
    status: number,
    code: string,
    message: string,
    issues: ApiRequestError['issues'] = [],
  ) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
    this.issues = issues;
  }
}

export interface ApiRequest<T> {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** Response schema from @the-keep/shared; the client never trusts a body it has not parsed. */
  schema: z.ZodType<T>;
  query?: Record<string, string | number | undefined>;
}

/** The API's error code from a body, for the trace; anything unreadable has none. */
function errorCode(text: string): string | undefined {
  try {
    const parsed = apiErrorSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data.error : undefined;
  } catch {
    return undefined;
  }
}

/** A 503 that only means the database is still resuming, or a gateway that gave up on it. */
export function isWaking(error: unknown): boolean {
  return (
    error instanceof ApiRequestError &&
    (error.code === 'waking' || error.status === 503 || error.status === 504)
  );
}

export type TokenSource = () => Promise<string | null>;

/**
 * The thin typed fetch the brief asks for. One function; resources build on it in
 * src/api/<resource>.ts with a `<resource>Keys` factory each.
 */
export function createApiClient(getToken: TokenSource, base = config.apiBase) {
  return async function apiFetch<T>(
    path: string,
    { method = 'GET', body, schema, query }: ApiRequest<T>,
  ): Promise<T> {
    const url = new URL(base + path, window.location.origin);
    for (const [key, value] of Object.entries(query ?? {})) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }
    const token = await getToken();
    // Every request is reported to lib/trace.ts as it leaves and as it returns, so the
    // gatehouse can say where the time went.
    const traced = beginRequest(method, url.pathname);
    let response: Response;
    try {
      response = await fetch(url, {
        method,
        headers: {
          accept: 'application/json',
          ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch (error) {
      endRequest(traced, { status: 0 });
      throw error;
    }
    const server = parseServerTiming(response.headers.get('server-timing'));
    if (response.status === 204) {
      endRequest(traced, { status: 204, server });
      return schema.parse(undefined);
    }
    const text = await response.text();
    endRequest(traced, { status: response.status, code: errorCode(text), server });
    let data: unknown = undefined;
    try {
      data = text ? JSON.parse(text) : undefined;
    } catch {
      throw new ApiRequestError(
        response.status,
        'bad_response',
        `Unreadable response (${response.status})`,
      );
    }
    if (!response.ok) {
      const parsed = apiErrorSchema.safeParse(data);
      if (parsed.success) {
        throw new ApiRequestError(
          response.status,
          parsed.data.error,
          parsed.data.message,
          parsed.data.issues,
        );
      }
      throw new ApiRequestError(
        response.status,
        'http_error',
        `Request failed (${response.status})`,
      );
    }
    const parsed = schema.safeParse(data);
    if (!parsed.success) {
      throw new ApiRequestError(
        response.status,
        'bad_response',
        'The server answered in a shape this page does not understand. Reload; if it persists, the app and the API are out of step.',
      );
    }
    return parsed.data;
  };
}

export type ApiFetch = ReturnType<typeof createApiClient>;
