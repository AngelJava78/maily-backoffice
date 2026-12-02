import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';

import { messages } from '@/shared/messages/es';
import { ErrorState } from '@/shared/ui/ErrorState';

import { describeProfileError } from '../api/licenseReviewErrors';
import type { PersonInClinic } from '../api/licenseReviewsApi';
import { useReviewedProfile } from '../hooks/useReviewedProfile';
import type { CredentialView, ReviewOutcome } from '../policy/describeCredential';
import type { ReviewCredential } from '../schemas/reviewedProfile';
import { CredentialList } from './CredentialList';

const text = messages.licenseReviews;

interface ReviewedCredentialsProps {
  readonly person: PersonInClinic;
  readonly pendingIds: ReadonlySet<string>;
  readonly reviewedHere: ReadonlyMap<string, ReviewOutcome>;
  readonly onRefreshInbox: () => void;
  readonly actionsOf?: (credential: ReviewCredential, view: CredentialView) => ReactNode;
}

/**
 * The column of the licenses: the person read again from mailySoft-clinicas, with its own states
 * (contracts/app-routes.md): loading, an error with «Reintentar», and a person who can no longer be
 * reviewed from here (404), who sends back to the inbox.
 */
export function ReviewedCredentials({
  person,
  pendingIds,
  reviewedHere,
  onRefreshInbox,
  actionsOf,
}: ReviewedCredentialsProps) {
  const query = useReviewedProfile(person);

  if (query.isError && query.data === undefined) {
    switch (describeProfileError(query.error)) {
      case 'gone':
        return (
          <Alert
            severity="warning"
            action={
              <Button color="inherit" size="small" onClick={onRefreshInbox}>
                {text.dialog.refreshInbox}
              </Button>
            }
          >
            {text.dialog.gone}
          </Alert>
        );
      case 'forbidden':
        return <Alert severity="warning">{text.errors.forbidden}</Alert>;
      case 'failed':
        return (
          <ErrorState
            title={text.dialog.profileFailed}
            message={text.loadFailed.message}
            onRetry={() => {
              void query.refetch();
            }}
          />
        );
    }
  }

  if (query.data === undefined) {
    return (
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }} role="status">
        <CircularProgress size={20} aria-hidden />
        <Typography variant="body2">{text.dialog.profileLoading}</Typography>
      </Stack>
    );
  }

  return (
    <CredentialList
      credentials={query.data.credentials}
      pendingIds={pendingIds}
      reviewedHere={reviewedHere}
      actionsOf={actionsOf}
    />
  );
}
