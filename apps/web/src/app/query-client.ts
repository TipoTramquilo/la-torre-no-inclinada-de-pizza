import { QueryClient } from '@tanstack/react-query';
import { ApiProblemError } from '@/shared/http/api-problem-error';

const MAX_TRANSIENT_RETRIES = 3;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (failureCount, error) => {
        if (error instanceof ApiProblemError && error.status >= 400 && error.status < 500) {
          return false;
        }
        return failureCount < MAX_TRANSIENT_RETRIES;
      },
      retryDelay: (attemptIndex) => Math.min(1_000 * 2 ** attemptIndex, 4_000),
      refetchOnWindowFocus: false,
    },
  },
});
