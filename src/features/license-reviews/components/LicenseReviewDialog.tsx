import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import type { Theme } from '@mui/material/styles';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useId, useState } from 'react';

import { messages } from '@/shared/messages/es';
import { useFocusOnMount } from '@/shared/ui/useFocusOnMount';

import type { LicenseReviewCapabilities } from '../policy/capabilities';
import type { ReviewOutcome } from '../policy/describeCredential';
import { formatCertificateDate } from '../policy/formatCertificateDate';
import type { PendingPerson } from '../schemas/pendingReviews';
import { CertificateViewer } from './CertificateViewer';
import { CredentialActions } from './CredentialActions';
import { displayName } from './PendingReviewsGrid';
import { ReviewedCredentials } from './ReviewedCredentials';

const text = messages.licenseReviews;

interface LicenseReviewDialogProps {
  /**
   * The row of the inbox that was opened: who, with which clinic, since when they have their
   * certificate and which licenses were pending. It is the context of the review, kept while it is
   * open even if the inbox is read again (research D7, Complexity Tracking of the plan); what is
   * current (the licenses and the certificate) is read from the service.
   */
  readonly person: PendingPerson | null;
  readonly open: boolean;
  readonly capabilities: LicenseReviewCapabilities;
  readonly onClose: () => void;
  /** Called once the dialog has finished closing, when its content can go. */
  readonly onExited: () => void;
  /** Closes the review and asks for the inbox again. */
  readonly onRefreshInbox: () => void;
}

function ReviewContent({
  person,
  capabilities,
  titleId,
  onRefreshInbox,
}: {
  readonly person: PendingPerson;
  readonly capabilities: LicenseReviewCapabilities;
  readonly titleId: string;
  readonly onRefreshInbox: () => void;
}) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>();
  const name = displayName(person);
  const target = { userId: person.userId, clinicId: person.clinicId };
  const pendingIds = new Set(person.pending.map((credential) => credential.credentialId));
  const isOwnProfile = capabilities.operatorUserId === person.userId;
  // What Soporte did in this review, to take the mark «Pendiente» off and tell a rejection: state of
  // the screen, gone when the review closes (research D7, Complexity Tracking of the plan).
  const [reviewedHere, setReviewedHere] = useState<ReadonlyMap<string, ReviewOutcome>>(new Map());

  return (
    <>
      <DialogTitle id={titleId} ref={headingRef} tabIndex={-1}>
        {name}
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Typography variant="body2" color="text.secondary">
            {text.dialog.certificateUploaded(formatCertificateDate(person.certificateUploadedAt))}
          </Typography>
          {isOwnProfile && <Alert severity="info">{text.dialog.ownProfile}</Alert>}
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={3}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <ReviewedCredentials
                person={target}
                pendingIds={pendingIds}
                reviewedHere={reviewedHere}
                onRefreshInbox={onRefreshInbox}
                actionsOf={(credential, view) => (
                  <CredentialActions
                    person={target}
                    name={name}
                    credential={credential}
                    status={view.status}
                    capabilities={capabilities}
                    isOwnProfile={isOwnProfile}
                    onReviewed={(credentialId, outcome) => {
                      setReviewedHere((current) => new Map(current).set(credentialId, outcome));
                    }}
                  />
                )}
              />
            </Box>
            <Box sx={{ flex: 1.4, minWidth: 0 }}>
              <CertificateViewer person={target} name={name} onRefreshInbox={onRefreshInbox} />
            </Box>
          </Stack>
        </Stack>
      </DialogContent>
    </>
  );
}

/**
 * The review of a person (research D7): their licenses next to their certificate, to compare them.
 * Wide, and the whole screen below 900 px. Escape and «Cerrar» close it, and the focus goes back to
 * the «Revisar» that opened it.
 */
export function LicenseReviewDialog({
  person,
  open,
  capabilities,
  onClose,
  onExited,
  onRefreshInbox,
}: LicenseReviewDialogProps) {
  const titleId = useId();
  const fullScreen = useMediaQuery((theme: Theme) => theme.breakpoints.down('md'), { noSsr: true });

  return (
    <Dialog
      open={open && person !== null}
      onClose={onClose}
      fullWidth
      maxWidth="xl"
      fullScreen={fullScreen}
      aria-labelledby={titleId}
      slotProps={{ transition: { onExited } }}
    >
      {person !== null && (
        <ReviewContent
          person={person}
          capabilities={capabilities}
          titleId={titleId}
          onRefreshInbox={onRefreshInbox}
        />
      )}
      <DialogActions>
        <Button onClick={onClose}>{text.dialog.close}</Button>
      </DialogActions>
    </Dialog>
  );
}
