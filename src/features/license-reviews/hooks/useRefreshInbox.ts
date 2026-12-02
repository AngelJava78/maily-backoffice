import { useQueryClient } from '@tanstack/react-query';

import { licenseReviewKeys } from './licenseReviewKeys';

/** Asks for the inbox again, every page of it (data-model §7). */
export function useRefreshInbox(): () => void {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: licenseReviewKeys.pendingAll() });
  };
}
