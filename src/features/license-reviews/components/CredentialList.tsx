import List from '@mui/material/List';
import Typography from '@mui/material/Typography';
import { useId, type ReactNode } from 'react';

import { messages } from '@/shared/messages/es';

import {
  describeCredential,
  type CredentialView,
  type ReviewOutcome,
} from '../policy/describeCredential';
import type { ReviewCredential } from '../schemas/reviewedProfile';
import { CredentialItem } from './CredentialItem';

interface CredentialListProps {
  readonly credentials: readonly ReviewCredential[];
  /** The credentials the row of the inbox brought as pending. */
  readonly pendingIds: ReadonlySet<string>;
  /** What Soporte did in this review (research D7). */
  readonly reviewedHere: ReadonlyMap<string, ReviewOutcome>;
  /** The actions of a credential, which User Stories 3 and 4 add. */
  readonly actionsOf?: (credential: ReviewCredential, view: CredentialView) => ReactNode;
}

/** The credentials of the person, the degrees first, as a list named by its heading (FR-007, FR-019). */
export function CredentialList({
  credentials,
  pendingIds,
  reviewedHere,
  actionsOf,
}: CredentialListProps) {
  const headingId = useId();
  return (
    <>
      <Typography id={headingId} variant="h6" component="h3">
        {messages.licenseReviews.dialog.credentialsTitle}
      </Typography>
      <List aria-labelledby={headingId} disablePadding>
        {credentials.map((credential) => {
          const view = describeCredential(credential, { pendingIds, reviewedHere });
          return (
            <CredentialItem key={credential.credentialId} credential={credential} view={view}>
              {actionsOf?.(credential, view)}
            </CredentialItem>
          );
        })}
      </List>
    </>
  );
}
