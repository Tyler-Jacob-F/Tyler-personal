import { QueryClient } from '@tanstack/react-query';
import { isWaking } from '@/api/client';

/** How many times a read asks again while the database is still waking. */
const WAKE_RETRIES = 4;

/** `retry` for a query that otherwise never retries: only a waking database is worth asking again. */
export const retryWhileWaking = (failures: number, error: Error) =>
  isWaking(error) && failures < WAKE_RETRIES;
export const wakeRetryDelay = 1_000;

/**
 * The brief's defaults: 30s staleTime, one retry. Tests pass retry 0.
 *
 * One exception: an answer that only means "the database is still waking" (a 503 from the
 * API once its own patience ran out, or the gateway's timeout) is not a failure to show.
 * The read asks again, a second apart, and the screen keeps waiting.
 */
export function createQueryClient(overrides: { retry?: number } = {}): QueryClient {
  const retry = overrides.retry ?? 1;
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: (failures, error) =>
          failures < (retry > 0 && isWaking(error) ? WAKE_RETRIES : retry),
        retryDelay: (attempt, error) =>
          isWaking(error) ? wakeRetryDelay : Math.min(1_000 * 2 ** attempt, 30_000),
      },
      mutations: { retry: 0 },
    },
  });
}
