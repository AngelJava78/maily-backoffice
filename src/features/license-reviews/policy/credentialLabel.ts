import { messages } from '@/shared/messages/es';

import type { CredentialKind } from '../schemas/shared';

const text = messages.licenseReviews;

/** «Carrera · Médico Cirujano», or «Carrera sin nombre» when it has none. */
export function credentialLabel(kind: CredentialKind, name: string | null): string {
  const trimmed = name?.trim() ?? '';
  return trimmed === '' ? text.unnamed[kind] : text.credential(text.kinds[kind], trimmed);
}
