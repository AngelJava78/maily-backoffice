import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { DataGrid, GridOverlay, type GridColDef } from '@mui/x-data-grid';

import { messages } from '@/shared/messages/es';
import { GRID_APPEARANCE_STYLES, GRID_PAGINATION_STYLES } from '@/shared/ui/dataGridStyles';
import { EmptyState } from '@/shared/ui/EmptyState';

import { credentialLabel } from '../policy/credentialLabel';
import { formatCertificateAge } from '../policy/formatCertificateAge';
import { formatCertificateDate } from '../policy/formatCertificateDate';
import { PAGE_SIZE_OPTIONS } from '../schemas/licenseReviewsLocation';
import type { PendingPerson } from '../schemas/pendingReviews';

const text = messages.licenseReviews;

interface PendingReviewsGridProps {
  readonly people: readonly PendingPerson[];
  /** People the service counts as pending: the grid only shows one page of them. */
  readonly total: number;
  /** The page counted from 1, as the address writes it; the grid counts from 0. */
  readonly page: number;
  readonly pageSize: number;
  readonly loading: boolean;
  /** When the inbox was read (`dataUpdatedAt`): the age of each certificate counts from it. */
  readonly readAt: number;
  readonly onPaginationChange: (page: number, pageSize: number) => void;
  /** Opens the review of a person; without it the grid offers no action. */
  readonly onReview?: (person: PendingPerson) => void;
}

function NoRowsOverlay() {
  return (
    <GridOverlay>
      <EmptyState message={text.empty} />
    </GridOverlay>
  );
}

/** The name as the inbox shows it, or «Sin nombre registrado». */
export const displayName = (person: Pick<PendingPerson, 'fullName'>): string =>
  person.fullName ?? text.noName;

/**
 * The inbox with the pagination done by the server (constitution IV, research D6): never more rows
 * than one page, in the order of the service, so it neither sorts nor filters. Each row grows with
 * its pending licenses.
 */
export function PendingReviewsGrid({
  people,
  total,
  page,
  pageSize,
  loading,
  readAt,
  onPaginationChange,
  onReview,
}: PendingReviewsGridProps) {
  const columns: GridColDef<PendingPerson>[] = [
    {
      field: 'person',
      headerName: text.columns.person,
      flex: 1,
      minWidth: 180,
      valueGetter: (_value, person) => displayName(person),
    },
    {
      field: 'certificate',
      headerName: text.columns.certificate,
      minWidth: 200,
      valueGetter: (_value, person) =>
        text.certificateDate(
          formatCertificateDate(person.certificateUploadedAt),
          formatCertificateAge(person.certificateUploadedAt, readAt),
        ),
    },
    {
      field: 'pending',
      headerName: text.columns.pending,
      flex: 1.5,
      minWidth: 260,
      renderCell: ({ row }) => (
        <Stack spacing={0.5} sx={{ py: 1 }}>
          {row.pending.map((credential) => (
            <Typography key={credential.credentialId} variant="body2">
              {text.pendingLicense(
                credentialLabel(credential.kind, credential.name),
                credential.license,
              )}
            </Typography>
          ))}
        </Stack>
      ),
    },
    ...(onReview === undefined
      ? []
      : [
          {
            field: 'action',
            headerName: text.columns.action,
            minWidth: 140,
            renderCell: ({ row }) => (
              <Button
                variant="outlined"
                size="small"
                aria-label={text.reviewPerson(displayName(row))}
                onClick={() => {
                  onReview(row);
                }}
              >
                {text.review}
              </Button>
            ),
          } satisfies GridColDef<PendingPerson>,
        ]),
  ];

  return (
    <DataGrid
      aria-label={text.gridLabel}
      rows={people}
      getRowId={(person) => person.userId}
      columns={columns}
      rowCount={total}
      loading={loading}
      paginationMode="server"
      paginationModel={{ page: page - 1, pageSize }}
      onPaginationModelChange={(model) => {
        onPaginationChange(model.page + 1, model.pageSize);
      }}
      pageSizeOptions={PAGE_SIZE_OPTIONS}
      getRowHeight={() => 'auto'}
      disableColumnSorting
      disableColumnFilter
      disableColumnMenu
      disableRowSelectionOnClick
      autoHeight
      sx={GRID_APPEARANCE_STYLES}
      slots={{ noRowsOverlay: NoRowsOverlay }}
      slotProps={{ basePagination: { material: { sx: GRID_PAGINATION_STYLES } } }}
    />
  );
}
