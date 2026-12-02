import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useEffect } from 'react';

import { messages } from '@/shared/messages/es';
import { ErrorState } from '@/shared/ui/ErrorState';

import { describeInboxError } from '../api/licenseReviewErrors';
import { useLicenseReviewsLocation } from '../hooks/useLicenseReviewsLocation';
import { usePendingReviews } from '../hooks/usePendingReviews';
import { clampPage } from '../policy/clampPage';
import type { PendingPerson } from '../schemas/pendingReviews';
import { PendingReviewsGrid } from './PendingReviewsGrid';

const text = messages.licenseReviews;

/**
 * The inbox: one page of the people waiting for a review, with its states (contracts/app-routes.md),
 * the total and «Actualizar». A page past the last one is replaced by the last that exists.
 */
export function PendingReviews({
  onReview,
}: {
  readonly onReview?: (person: PendingPerson) => void;
}) {
  const { location, setPage, setPageSize } = useLicenseReviewsLocation();
  const { page, pageSize } = location;
  const query = usePendingReviews({ page, pageSize });
  const data = query.isPlaceholderData ? undefined : query.data;
  const lastPage = data === undefined ? page : clampPage(page, data.total, pageSize);
  // The page asked for does not exist (for example, the last person of the last page was reviewed).
  const pastTheLastPage = data?.items.length === 0 && lastPage < page;

  useEffect(() => {
    if (pastTheLastPage) {
      setPage(lastPage, { replace: true });
    }
  }, [pastTheLastPage, lastPage, setPage]);

  if (query.isError && query.data === undefined) {
    return describeInboxError(query.error) === 'forbidden' ? (
      <Alert severity="warning">{text.forbiddenInbox}</Alert>
    ) : (
      <ErrorState
        title={text.loadFailed.title}
        message={text.loadFailed.message}
        onRetry={() => {
          void query.refetch();
        }}
      />
    );
  }

  return (
    <Stack spacing={2}>
      <Stack
        direction="row"
        spacing={2}
        sx={{ alignItems: 'center', justifyContent: 'space-between' }}
      >
        <Typography variant="body1">
          {query.data === undefined ? '' : text.total(query.data.total)}
        </Typography>
        <Button
          variant="outlined"
          disabled={query.isFetching}
          onClick={() => {
            void query.refetch();
          }}
        >
          {text.refresh}
        </Button>
      </Stack>
      <PendingReviewsGrid
        people={query.data?.items ?? []}
        total={query.data?.total ?? 0}
        page={pastTheLastPage ? lastPage : page}
        pageSize={pageSize}
        loading={query.isFetching}
        readAt={query.dataUpdatedAt}
        onPaginationChange={(nextPage, nextPageSize) => {
          if (nextPageSize === pageSize) {
            setPage(nextPage);
          } else {
            setPageSize(nextPageSize);
          }
        }}
        onReview={onReview}
      />
    </Stack>
  );
}
