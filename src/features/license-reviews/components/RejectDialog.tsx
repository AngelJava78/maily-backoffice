import { zodResolver } from '@hookform/resolvers/zod';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import { useId } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { messages } from '@/shared/messages/es';

import { rejectReasonSchema } from '../schemas/rejectReason';

const text = messages.licenseReviews.reject;

const rejectFormSchema = z.object({ reason: rejectReasonSchema });

interface RejectDialogProps {
  readonly open: boolean;
  /** Names the license, its kind and name, and the person (constitution VI, 1.9.0). */
  readonly title: string;
  readonly personName: string;
  readonly pending: boolean;
  /** A refusal of the data by the service, shown under the reason (research D11). */
  readonly serviceError?: string;
  readonly onConfirm: (reason: string) => void;
  readonly onCancel: () => void;
}

function RejectForm({
  title,
  personName,
  pending,
  serviceError,
  onConfirm,
  onCancel,
  titleId,
  helpId,
}: Omit<RejectDialogProps, 'open'> & { readonly titleId: string; readonly helpId: string }) {
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<z.input<typeof rejectFormSchema>, unknown, z.output<typeof rejectFormSchema>>({
    resolver: zodResolver(rejectFormSchema),
    defaultValues: { reason: '' },
  });
  const length = useWatch({ control, name: 'reason' }).length;
  const error = errors.reason?.message ?? serviceError;

  return (
    <form
      noValidate
      onSubmit={(event) => {
        void handleSubmit(({ reason }) => {
          onConfirm(reason);
        })(event);
      }}
    >
      <DialogTitle id={titleId}>{title}</DialogTitle>
      <DialogContent>
        <DialogContentText id={helpId} sx={{ mb: 2 }}>
          {text.reasonHelp(personName)}
        </DialogContentText>
        <TextField
          {...register('reason')}
          label={text.reasonLabel}
          multiline
          minRows={3}
          fullWidth
          required
          disabled={pending}
          // The first field of a form dialog takes the focus (WAI-ARIA authoring practices).
          // eslint-disable-next-line jsx-a11y/no-autofocus
          autoFocus
          error={error !== undefined}
          helperText={
            <Stack
              component="span"
              direction="row"
              spacing={2}
              sx={{ justifyContent: 'space-between' }}
            >
              <span>{error ?? ''}</span>
              <span>{text.counter(length)}</span>
            </Stack>
          }
        />
      </DialogContent>
      <DialogActions sx={{ flexWrap: 'wrap', gap: 1 }}>
        <Button onClick={onCancel} disabled={pending}>
          {messages.common.cancel}
        </Button>
        <Button
          type="submit"
          variant="contained"
          color="error"
          loading={pending}
          loadingPosition="start"
        >
          {text.confirm}
        </Button>
      </DialogActions>
    </form>
  );
}

/**
 * Rejects a license with a reason the person reads in «Mi perfil» (FR-012): from 1 to 300
 * characters once trimmed, checked here with the rules of the service, which stays the authority.
 * The form lives inside the dialog, so it starts empty every time it opens.
 */
export function RejectDialog({ open, onCancel, pending, ...form }: RejectDialogProps) {
  const titleId = useId();
  const helpId = useId();
  return (
    <Dialog
      open={open}
      fullWidth
      maxWidth="sm"
      onClose={() => {
        if (!pending) {
          onCancel();
        }
      }}
      aria-labelledby={titleId}
      aria-describedby={helpId}
    >
      <RejectForm
        {...form}
        pending={pending}
        onCancel={onCancel}
        titleId={titleId}
        helpId={helpId}
      />
    </Dialog>
  );
}
