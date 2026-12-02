import Chip from '@mui/material/Chip';
import ListItem from '@mui/material/ListItem';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';

import { messages } from '@/shared/messages/es';
import { Icon } from '@/shared/ui/Icon';

import { credentialLabel } from '../policy/credentialLabel';
import type { CredentialStatus, CredentialView } from '../policy/describeCredential';
import { formatCertificateDate } from '../policy/formatCertificateDate';
import type { ReviewCredential } from '../schemas/reviewedProfile';

const text = messages.licenseReviews.dialog;

/** The state in text (never told by color alone); a credential without a license has none. */
function statusText(status: CredentialStatus): string | null {
  switch (status.kind) {
    case 'noLicense':
      return null;
    case 'unverified':
      return text.status.unverified;
    case 'verifiedByMaily':
      return text.status.verifiedByMaily(formatCertificateDate(status.verifiedAt));
    case 'verifiedByOrganization':
      return text.status.verifiedByOrganization(
        status.organizationName ?? text.unknownOrganization,
        formatCertificateDate(status.verifiedAt),
      );
  }
}

interface CredentialItemProps {
  readonly credential: ReviewCredential;
  readonly view: CredentialView;
  /** The actions on the credential, which User Stories 3 and 4 add. */
  readonly children?: ReactNode;
}

/** One credential of the person: what it is, its license, its institution and its state (FR-007). */
export function CredentialItem({ credential, view, children }: CredentialItemProps) {
  const status = statusText(view.status);
  const { institution } = credential;
  return (
    <ListItem divider sx={{ display: 'block', py: 1.5 }}>
      <Stack spacing={0.5}>
        <Stack
          direction="row"
          spacing={1}
          useFlexGap
          sx={{ alignItems: 'center', flexWrap: 'wrap' }}
        >
          <Typography variant="subtitle1" component="span">
            {credentialLabel(credential.kind, credential.name)}
          </Typography>
          {credential.isPrimary && <Chip size="small" label={text.primary} />}
          {view.pending && <Chip size="small" color="warning" label={text.pendingMark} />}
        </Stack>
        <Typography variant="body2">
          {credential.license === null ? text.noLicense : text.license(credential.license)}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {institution === null ? text.noInstitution : (institution.shortName ?? institution.name)}
        </Typography>
        {status !== null && (
          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
            <Icon
              name={view.status.kind === 'unverified' ? 'status-unknown' : 'status-up'}
              size="sm"
              decorative
            />
            <Typography variant="body2">{status}</Typography>
          </Stack>
        )}
        {view.reviewedHere?.kind === 'rejected' && (
          <Typography variant="body2">{text.rejectedHere(view.reviewedHere.reason)}</Typography>
        )}
        {children}
      </Stack>
    </ListItem>
  );
}
