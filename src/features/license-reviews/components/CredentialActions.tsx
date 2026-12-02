import type { AlertColor } from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import { useState } from 'react';

import { messages } from '@/shared/messages/es';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { useNotify } from '@/shared/ui/Notifications';

import { describeLicenseReviewError, type ReviewAction } from '../api/licenseReviewErrors';
import type { PersonInClinic } from '../api/licenseReviewsApi';
import { useReviewActions } from '../hooks/useReviewActions';
import { availableActions } from '../policy/availableActions';
import type { LicenseReviewCapabilities } from '../policy/capabilities';
import { credentialLabel } from '../policy/credentialLabel';
import type { CredentialStatus, ReviewOutcome } from '../policy/describeCredential';
import type { ReviewCredential } from '../schemas/reviewedProfile';
import { RejectDialog } from './RejectDialog';

const text = messages.licenseReviews;

interface CredentialActionsProps {
  readonly person: PersonInClinic;
  readonly name: string;
  readonly credential: ReviewCredential;
  readonly status: CredentialStatus;
  readonly capabilities: LicenseReviewCapabilities;
  readonly isOwnProfile: boolean;
  /** Tells the review what Soporte did, to show it until it closes (research D7). */
  readonly onReviewed: (credentialId: string, outcome: ReviewOutcome) => void;
}

/** The severity of the notice of a refusal: a license that changed is a warning, the rest errors. */
const SEVERITY: Partial<Record<string, AlertColor>> = { changed: 'warning', gone: 'warning' };

/**
 * What Soporte can do with a license (research D9): verify, with a confirmation that names the
 * person and the license; reject with a reason; or withdraw a verification of Maily (User Story 4). The license and the institution sent are the ones
 * on screen. A refusal is told with our texts (research D11); a refusal of the data while
 * rejecting stays in the form, and a service that does not answer keeps the dialog to try again.
 */
export function CredentialActions({
  person,
  name,
  credential,
  status,
  capabilities,
  isOwnProfile,
  onReviewed,
}: CredentialActionsProps) {
  const mutation = useReviewActions(person);
  const notify = useNotify();
  const [open, setOpen] = useState<ReviewAction | null>(null);
  const [reasonError, setReasonError] = useState<string | undefined>(undefined);

  const actions = availableActions(status, capabilities, isOwnProfile);
  const { license } = credential;
  if (license === null || actions.length === 0) {
    return null;
  }
  const offers = (action: ReviewAction) => actions.includes(action);
  const reviewable = {
    credentialId: credential.credentialId,
    license,
    institution: credential.institution,
  };
  const label = credentialLabel(credential.kind, credential.name);

  function fail(error: unknown, action: ReviewAction): void {
    const outcome = describeLicenseReviewError(error, action);
    if (outcome.kind === 'session') {
      setOpen(null);
      return;
    }
    if (outcome.kind === 'reason') {
      setReasonError(outcome.message);
      return;
    }
    notify({ severity: SEVERITY[outcome.kind] ?? 'error', message: outcome.message });
    if (outcome.kind !== 'failed') {
      setOpen(null);
    }
  }

  return (
    <Stack direction="row" spacing={1} sx={{ pt: 0.5 }}>
      {offers('verify') && (
        <Button
          size="small"
          variant="contained"
          aria-label={text.actions.verifyLabel(license)}
          onClick={() => {
            setOpen('verify');
          }}
        >
          {text.actions.verify}
        </Button>
      )}
      {offers('reject') && (
        <Button
          size="small"
          variant="outlined"
          color="error"
          aria-label={text.actions.rejectLabel(license)}
          onClick={() => {
            setReasonError(undefined);
            setOpen('reject');
          }}
        >
          {text.actions.reject}
        </Button>
      )}
      {offers('withdraw') && (
        <Button
          size="small"
          variant="outlined"
          color="error"
          aria-label={text.actions.withdrawLabel(license)}
          onClick={() => {
            setOpen('withdraw');
          }}
        >
          {text.actions.withdraw}
        </Button>
      )}
      <ConfirmDialog
        open={open === 'verify'}
        title={text.verify.title}
        message={text.verify.message(license, label, name)}
        confirmLabel={text.verify.confirm}
        pending={mutation.isPending}
        onConfirm={() => {
          mutation.mutate(
            { action: 'verify', credential: reviewable },
            {
              onSuccess: () => {
                setOpen(null);
                onReviewed(credential.credentialId, { kind: 'verified' });
                notify({ severity: 'success', message: text.verify.done(license, name) });
              },
              onError: (error) => {
                fail(error, 'verify');
              },
            },
          );
        }}
        onCancel={() => {
          setOpen(null);
        }}
      />
      <ConfirmDialog
        open={open === 'withdraw'}
        title={text.withdraw.title}
        message={text.withdraw.message(license, name)}
        confirmLabel={text.withdraw.confirm}
        tone="danger"
        pending={mutation.isPending}
        onConfirm={() => {
          mutation.mutate(
            { action: 'withdraw', credentialId: credential.credentialId },
            {
              onSuccess: () => {
                setOpen(null);
                onReviewed(credential.credentialId, { kind: 'withdrawn' });
                notify({ severity: 'success', message: text.withdraw.done(license, name) });
              },
              onError: (error) => {
                fail(error, 'withdraw');
              },
            },
          );
        }}
        onCancel={() => {
          setOpen(null);
        }}
      />
      <RejectDialog
        open={open === 'reject'}
        title={text.reject.title(license, label, name)}
        personName={name}
        pending={mutation.isPending}
        serviceError={reasonError}
        onConfirm={(reason) => {
          setReasonError(undefined);
          mutation.mutate(
            { action: 'reject', credential: reviewable, reason },
            {
              onSuccess: (_review, decision) => {
                setOpen(null);
                // What Soporte wrote, never the answer of the service (Complexity Tracking, analyze C3).
                const written =
                  decision.action === 'reject' ? decision.reason.trim() : reason.trim();
                onReviewed(credential.credentialId, { kind: 'rejected', reason: written });
                notify({ severity: 'success', message: text.reject.done(license, name) });
              },
              onError: (error) => {
                fail(error, 'reject');
              },
            },
          );
        }}
        onCancel={() => {
          setOpen(null);
        }}
      />
    </Stack>
  );
}
