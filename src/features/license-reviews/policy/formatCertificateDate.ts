/**
 * The day a certificate was uploaded, as a person reads it (`12 nov 2026`), in the zone of the
 * browser unless a `timeZone` is given. A text that is not a date is returned as it came.
 */
export function formatCertificateDate(iso: string, timeZone?: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeZone }).format(date);
}
