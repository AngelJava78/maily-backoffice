import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useState } from 'react';

import { useHttpClients } from '@/shared/api/httpClientsContext';
import { messages } from '@/shared/messages/es';
import { useFocusOnMount } from '@/shared/ui/useFocusOnMount';

import { LicenseReviewDialog } from '../components/LicenseReviewDialog';
import { PendingReviews } from '../components/PendingReviews';
import { useRefreshInbox } from '../hooks/useRefreshInbox';
import type { LicenseReviewCapabilities } from '../policy/capabilities';
import type { PendingPerson } from '../schemas/pendingReviews';

const text = messages.licenseReviews;

interface LicenseReviewsPageProps {
  /** What the operator may do, decided by `features/auth` (research D1). */
  readonly capabilities: LicenseReviewCapabilities;
}

/** The review on screen: which row was opened, and whether it is still open or closing. */
interface OpenReview {
  readonly person: PendingPerson;
  readonly open: boolean;
}

/**
 * «Revisión de cédulas» (feature 029): the inbox of Soporte de Maily and the review of a person,
 * with its heading (the focus goes to it when it opens) and, in an environment without the API of
 * clínicas, the notice that it is not available, which asks nothing (FR-017).
 */
export function LicenseReviewsPage({ capabilities }: LicenseReviewsPageProps) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>();
  const { clinics } = useHttpClients();
  const refreshInbox = useRefreshInbox();
  const [review, setReview] = useState<OpenReview | null>(null);

  const close = () => {
    setReview((current) => (current === null ? null : { ...current, open: false }));
  };

  return (
    <Stack spacing={3}>
      <Typography variant="h4" component="h1" ref={headingRef} tabIndex={-1}>
        {text.title}
      </Typography>
      {clinics === null ? (
        <Alert severity="info">{text.notConfigured}</Alert>
      ) : (
        <>
          <PendingReviews
            onReview={(person) => {
              setReview({ person, open: true });
            }}
          />
          <LicenseReviewDialog
            person={review?.person ?? null}
            open={review?.open === true}
            capabilities={capabilities}
            onClose={close}
            onExited={() => {
              setReview(null);
            }}
            onRefreshInbox={() => {
              close();
              refreshInbox();
            }}
          />
        </>
      )}
    </Stack>
  );
}
