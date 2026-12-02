import {
  ClinicsError,
  notFound,
  validationError,
  type LicenseReviewsModel,
  type SimMembership,
  type SimPerson,
} from './model';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}

/** `clinic_id` is required for everyone, also for a role of the system (principle III of Clínicas). */
export function clinicIdOf(request: Request): string {
  const clinicId = new URL(request.url).searchParams.get('clinic_id');
  if (!isUuid(clinicId)) {
    throw validationError([{ field: 'clinic_id', message: 'El campo clinic_id es obligatorio.' }]);
  }
  return clinicId;
}

/** The person with an active profile in the clinic; otherwise the same 404 as a person who does not exist. */
export function personIn(
  model: LicenseReviewsModel,
  userId: unknown,
  clinicId: string,
): { readonly person: SimPerson; readonly membership: SimMembership } {
  const person = isUuid(userId) ? model.find(userId) : undefined;
  const membership = person === undefined ? undefined : model.activeIn(person, clinicId);
  if (person === undefined || membership === undefined) {
    throw notFound();
  }
  return { person, membership };
}

/** A whole number of the query, between the limits; its default when it is missing. */
export function integerOf(
  request: Request,
  name: string,
  { min, max, fallback }: { readonly min: number; readonly max: number; readonly fallback: number },
): number {
  const raw = new URL(request.url).searchParams.get(name);
  if (raw === null) {
    return fallback;
  }
  const value = Number(raw);
  if (!/^\d+$/.test(raw) || value < min || value > max) {
    throw validationError([{ field: name, message: `El campo ${name} no es válido.` }]);
  }
  return value;
}

export { ClinicsError };
