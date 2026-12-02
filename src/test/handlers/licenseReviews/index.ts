import { server } from '../../server';
import { createFailureControls } from '../shared/failures';
import { createRequestLog } from '../shared/requestLog';
import type { UsersDirectoryMock } from '../usersDirectory';
import { createAuthorization } from './authorize';
import { CLINICS_API_BASE_URL } from './baseUrl';
import { createHandle } from './handle';
import {
  createLicenseReviewsModel,
  type LicenseReviewsInitial,
  type SimCertificate,
  type SimCredential,
  type SimPerson,
  type SimReview,
} from './model';
import { readHandlers } from './reads';
import { reviewHandlers } from './reviews';
import { defaultPeople } from './seed';

export { CLINICS_API_BASE_URL } from './baseUrl';
export type {
  LicenseReviewsInitial,
  SimCertificate,
  SimCredential,
  SimMembership,
  SimPerson,
  SimReview,
} from './model';
export * from './seed';

/** The codes mailySoft-clinicas answers with when it is down. */
const DEFAULT_CODES: ReadonlyMap<number, string> = new Map([
  [500, 'internal_error'],
  [503, 'dependency_unavailable'],
]);

/**
 * Simulates what «Revisión de cédulas» uses of mailySoft-clinicas (contracts 014 and 015) at network
 * level, with its data and its rules, and registers itself in the shared MSW server (research D16).
 * The token `Bearer test-token:<sub>` tells who is asking; the permissions, and the `users.id` that
 * keeps anybody from reviewing themself, come from the simulator of the users service.
 */
export function createLicenseReviewsMock({
  directory,
  initial = defaultPeople(),
}: {
  readonly directory?: UsersDirectoryMock;
  readonly initial?: LicenseReviewsInitial;
} = {}) {
  const model = createLicenseReviewsModel(initial);
  const failures = createFailureControls({ defaultCodes: DEFAULT_CODES });
  const log = createRequestLog(CLINICS_API_BASE_URL);
  const authorization = createAuthorization(directory);
  const handle = createHandle({ log, failures, authorization });

  server.use(...readHandlers(model, handle), ...reviewHandlers(model, handle, authorization));

  return {
    /** The data and its queries: `state.people()`, `state.reviews()`, `state.pending()`... */
    state: model,

    /** Every request mailySoft-clinicas has received, in order. */
    requests: log.requests,
    /** The requests with this method to this path (a text for an exact one, or a pattern). */
    requestsTo(method: string, path: string | RegExp) {
      return log.requests.filter(
        (request) =>
          request.method === method.toUpperCase() &&
          (typeof path === 'string' ? request.path === path : path.test(request.path)),
      );
    },

    ...failures.controls,
    /** Back to answering normally: no injected failure, the permissions and the plans can be read. */
    recover(): void {
      failures.controls.recover();
      authorization.controls.recover();
      model.setPlansAvailable(true);
    },
    /** From now on the users API does not answer: every request is `503 authorization_unavailable`. */
    authorizationUnavailable(): void {
      authorization.controls.unavailable();
    },
    /** maily-system-api does not answer: the inbox is `503 dependency_unavailable`. */
    plansUnavailable(): void {
      model.setPlansAvailable(false);
    },

    // Prepare the data of a test, or act as the person in «Mi perfil»; no rule of the API applies.
    addPerson(person: SimPerson): void {
      model.addPerson(person);
    },
    addReview(review: SimReview): void {
      model.addReview(review);
    },
    changeCredential(
      userId: string,
      credentialId: string,
      changes: Partial<Pick<SimCredential, 'name' | 'license' | 'institution'>>,
    ): void {
      model.changeCredential(userId, credentialId, changes);
    },
    setCertificate(userId: string, certificate: SimCertificate | null): void {
      model.setCertificate(userId, certificate);
    },
    deactivate(userId: string, clinicId: string): void {
      model.deactivate(userId, clinicId);
    },
  };
}

export type LicenseReviewsMock = ReturnType<typeof createLicenseReviewsMock>;
