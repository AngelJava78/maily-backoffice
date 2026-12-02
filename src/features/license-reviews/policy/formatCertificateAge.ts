const DAY_MS = 24 * 60 * 60 * 1000;

const relativeDays = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });

/**
 * How long ago a certificate was uploaded, in whole days («hoy», «ayer», «anteayer», «hace 19 días»).
 * `now` is when the inbox was read (`dataUpdatedAt`), never the clock of the render (constitution I).
 * A date ahead of the clock of the browser counts as today.
 */
export function formatCertificateAge(uploadedAt: string, now: number): string {
  const days = Math.max(0, Math.floor((now - Date.parse(uploadedAt)) / DAY_MS));
  return relativeDays.format(-days, 'day');
}
