import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { messages } from '@/shared/messages/es';
import { ErrorState } from '@/shared/ui/ErrorState';

import { describeCertificateError } from '../api/licenseReviewErrors';
import type { PersonInClinic } from '../api/licenseReviewsApi';
import { useCertificateObjectUrl } from '../hooks/useCertificateObjectUrl';
import { useLicenseCertificate } from '../hooks/useLicenseCertificate';

const text = messages.licenseReviews;

interface CertificateViewerProps {
  readonly person: PersonInClinic;
  /** The name of the person, for the title of the frame (FR-019). */
  readonly name: string;
  readonly onRefreshInbox: () => void;
}

/**
 * The certificate inside the review, in the PDF viewer of the browser (research D4): a frame
 * without `sandbox` (Chrome shows no PDF in one) whose address `blob:` the Backoffice made from a
 * file it checked and typed itself. No button of its own to download it (FR-009).
 */
export function CertificateViewer({ person, name, onRefreshInbox }: CertificateViewerProps) {
  const query = useLicenseCertificate(person);
  const url = useCertificateObjectUrl(query.data?.file);

  if (query.isError) {
    switch (describeCertificateError(query.error)) {
      case 'notPdf':
        return <Alert severity="error">{text.dialog.certificateNotPdf}</Alert>;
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
            {text.dialog.certificateGone}
          </Alert>
        );
      case 'forbidden':
        return <Alert severity="warning">{text.errors.forbidden}</Alert>;
      case 'failed':
        return (
          <ErrorState
            title={text.dialog.certificateFailed}
            message={text.loadFailed.message}
            onRetry={() => {
              void query.refetch();
            }}
          />
        );
    }
  }

  if (url === undefined) {
    return (
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }} role="status">
        <CircularProgress size={20} aria-hidden />
        <Typography variant="body2">{text.dialog.certificateLoading}</Typography>
      </Stack>
    );
  }

  return (
    <Box
      component="iframe"
      src={url}
      title={text.dialog.certificateFrame(name)}
      referrerPolicy="no-referrer"
      sx={{ width: '100%', height: { xs: '60vh', md: '70vh' }, border: 0, borderRadius: 1 }}
    />
  );
}
