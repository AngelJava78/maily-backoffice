import { z } from 'zod';

import { messages } from '@/shared/messages/es';

/** The most the reason of a rejection may have, as mailySoft-clinicas accepts it (contract 015). */
export const REJECT_REASON_MAX_LENGTH = 300;

const text = messages.licenseReviews.reject;

/**
 * The reason of a rejection (FR-012): trimmed, from 1 to 300 characters. The person reads it in «Mi
 * perfil». The service is still the authority; this only saves a refusal.
 */
export const rejectReasonSchema = z
  .string()
  .trim()
  .min(1, text.reasonRequired)
  .max(REJECT_REASON_MAX_LENGTH, text.reasonTooLong);
