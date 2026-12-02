/**
 * The page to show when the one asked for no longer exists, for instance after reviewing the last
 * person of the last page: the last page that does, or 1 when there is nobody.
 */
export function clampPage(page: number, total: number, pageSize: number): number {
  const lastPage = Math.max(1, Math.ceil(total / pageSize));
  return Math.min(page, lastPage);
}
