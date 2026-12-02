/** The keys of the queries of «Revisión de cédulas» (constitution III; data-model §7). */
export const licenseReviewKeys = {
  all: ['license-reviews'] as const,
  pendingAll: () => [...licenseReviewKeys.all, 'pending'] as const,
  pending: (params: { readonly page: number; readonly pageSize: number }) =>
    [...licenseReviewKeys.pendingAll(), params] as const,
  profile: (userId: string, clinicId: string) =>
    [...licenseReviewKeys.all, 'profile', userId, clinicId] as const,
  certificate: (userId: string, clinicId: string) =>
    [...licenseReviewKeys.all, 'certificate', userId, clinicId] as const,
};
