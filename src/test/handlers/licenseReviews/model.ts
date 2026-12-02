/**
 * The data of mailySoft-clinicas that «Revisión de cédulas» reads and changes (contracts 014 and
 * 015, as photographed in specs/029-license-reviews/contracts/), with its rules: who is pending for
 * Maily, which verification counts in a clinic, and what a review checks before it is saved.
 */

export type CredentialKind = 'degree' | 'specialty';

export interface SimInstitution {
  /** `null` for an institution written by hand (it has no logo). */
  readonly id: string | null;
  readonly name: string;
  readonly shortName: string | null;
}

export interface SimCredential {
  readonly id: string;
  readonly kind: CredentialKind;
  readonly name: string | null;
  readonly license: string | null;
  readonly institution: SimInstitution | null;
  readonly isPrimary: boolean;
}

/** A profile of the person in a clinic, which belongs to an organization of one plan. */
export interface SimMembership {
  readonly clinicId: string;
  readonly organizationId: string;
  readonly organizationName: string;
  readonly plan: 'individual' | 'business';
  readonly active: boolean;
  /** When the profile was created: the inbox names the clinic of the oldest active one. */
  readonly since: string;
}

export interface SimCertificate {
  readonly uploadedAt: string;
  readonly bytes: Uint8Array;
  readonly contentType: string;
}

export interface SimPerson {
  readonly userId: string;
  readonly firstName: string | null;
  readonly paternalLastName: string | null;
  readonly maternalLastName: string | null;
  readonly memberships: readonly SimMembership[];
  readonly certificate: SimCertificate | null;
  readonly credentials: readonly SimCredential[];
}

export type SimScope =
  | { readonly kind: 'maily' }
  | {
      readonly kind: 'organization';
      readonly organizationId: string;
      readonly organizationName: string;
    };

export interface SimReview {
  readonly credentialId: string;
  readonly scope: SimScope;
  readonly status: 'verified' | 'rejected';
  readonly reason: string | null;
  /** The license that was reviewed: a review only counts while it is still the current one. */
  readonly license: string;
  readonly reviewedAt: string;
}

/** A refusal of the service, which becomes its JSON answer `{ code, message, errors? }`. */
export class ClinicsError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fieldErrors?: readonly { readonly field: string; readonly message: string }[];

  constructor(
    status: number,
    code: string,
    message: string,
    fieldErrors?: readonly { readonly field: string; readonly message: string }[],
  ) {
    super(message);
    this.name = 'ClinicsError';
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export function validationError(
  fieldErrors: readonly { readonly field: string; readonly message: string }[],
): ClinicsError {
  return new ClinicsError(422, 'validation_error', 'Hay datos que no son válidos.', fieldErrors);
}

/** The same answer for a person, a clinic or a credential that does not exist or is not reachable. */
export function notFound(): ClinicsError {
  return new ClinicsError(404, 'not_found', 'No se encontró lo que buscas.');
}

/**
 * The institution as the service compares it in a review: by its id when it is of the catalog, by
 * its name without case when it was written by hand, or none.
 */
export function institutionKey(
  institution: {
    readonly id: string | null;
    readonly name: string | null;
  } | null,
): string {
  if (institution === null) {
    return '';
  }
  if (institution.id !== null) {
    return `id:${institution.id}`;
  }
  return `name:${(institution.name ?? '').trim().toLowerCase()}`;
}

export interface LicenseReviewsInitial {
  readonly people: readonly SimPerson[];
  readonly reviews?: readonly SimReview[];
}

/** Every review gets a later moment, so the order of what happened is the order of the clock. */
function createClock(start = Date.parse('2026-12-01T12:00:00Z')) {
  let minutes = 0;
  return () => {
    minutes += 1;
    return new Date(start + minutes * 60_000).toISOString();
  };
}

export function createLicenseReviewsModel(initial: LicenseReviewsInitial) {
  let people: SimPerson[] = [...initial.people];
  let reviews: SimReview[] = [...(initial.reviews ?? [])];
  let plansAvailable = true;
  const now = createClock();

  function find(userId: string): SimPerson | undefined {
    return people.find((person) => person.userId === userId);
  }

  function replace(person: SimPerson): void {
    people = people.map((current) => (current.userId === person.userId ? person : current));
  }

  function credentialOf(person: SimPerson, credentialId: string): SimCredential | undefined {
    return person.credentials.find((credential) => credential.id === credentialId);
  }

  /** A review counts only while it reviewed the current license of the credential. */
  function current(review: SimReview, credential: SimCredential): boolean {
    return credential.license !== null && review.license === credential.license;
  }

  function mailyReviewOf(credential: SimCredential): SimReview | undefined {
    return reviews.find(
      (review) =>
        review.credentialId === credential.id &&
        review.scope.kind === 'maily' &&
        current(review, credential),
    );
  }

  /** The active profile of the person in the clinic, or none. */
  function activeIn(person: SimPerson, clinicId: string): SimMembership | undefined {
    return person.memberships.find(
      (membership) => membership.clinicId === clinicId && membership.active,
    );
  }

  /**
   * The verification that counts in the clinic of the membership (research R6 of 015): of Maily or
   * of the organization of the clinic, the oldest when there are two.
   */
  function verificationIn(credential: SimCredential, membership: SimMembership) {
    const counting = reviews
      .filter(
        (review) =>
          review.credentialId === credential.id &&
          review.status === 'verified' &&
          current(review, credential) &&
          (review.scope.kind === 'maily' ||
            review.scope.organizationId === membership.organizationId),
      )
      .sort((left, right) => left.reviewedAt.localeCompare(right.reviewedAt));
    return counting[0];
  }

  /** The licenses of the person without a review of Maily (verified or rejected). */
  function pendingOf(person: SimPerson): SimCredential[] {
    return person.credentials.filter(
      (credential) => credential.license !== null && mailyReviewOf(credential) === undefined,
    );
  }

  /** The clinic of a plan Individual where the person is active, the oldest one. */
  function individualClinicOf(person: SimPerson): SimMembership | undefined {
    return [...person.memberships]
      .filter((membership) => membership.active && membership.plan === 'individual')
      .sort((left, right) => left.since.localeCompare(right.since))[0];
  }

  return {
    people: (): readonly SimPerson[] => people,
    reviews: (): readonly SimReview[] => reviews,
    find,
    credentialOf,
    activeIn,
    verificationIn,
    mailyReviewOf,
    get plansAvailable(): boolean {
      return plansAvailable;
    },
    setPlansAvailable(available: boolean): void {
      plansAvailable = available;
    },

    /**
     * The inbox (`GET /professional-reviews/pending`): who is active in a clinic of plan Individual,
     * has a certificate and at least one license without a review of Maily, from the oldest
     * certificate to the newest and then by `user_id`.
     */
    pending(): {
      readonly person: SimPerson;
      readonly clinic: SimMembership;
      readonly pending: SimCredential[];
    }[] {
      return people
        .flatMap((person) => {
          const clinic = individualClinicOf(person);
          const pending = pendingOf(person);
          return clinic !== undefined && person.certificate !== null && pending.length > 0
            ? [{ person, clinic, pending }]
            : [];
        })
        .sort(
          (left, right) =>
            (left.person.certificate?.uploadedAt ?? '').localeCompare(
              right.person.certificate?.uploadedAt ?? '',
            ) || left.person.userId.localeCompare(right.person.userId),
        );
    },

    /** Verifies or rejects on behalf of Maily: replaces the review of Maily of the credential. */
    putMailyReview(
      credentialId: string,
      review: Pick<SimReview, 'status' | 'reason' | 'license'>,
    ): SimReview {
      const saved: SimReview = {
        credentialId,
        scope: { kind: 'maily' },
        ...review,
        reviewedAt: now(),
      };
      reviews = [
        ...reviews.filter(
          (current) => !(current.credentialId === credentialId && current.scope.kind === 'maily'),
        ),
        saved,
      ];
      return saved;
    },

    /** Withdraws the review of Maily of the credential, verified or rejected; nothing if none. */
    deleteMailyReview(credentialId: string): void {
      reviews = reviews.filter(
        (current) => !(current.credentialId === credentialId && current.scope.kind === 'maily'),
      );
    },

    // What the tests prepare, or what the person does in «Mi perfil» meanwhile; no rule applies.
    addPerson(person: SimPerson): void {
      people = [...people, person];
    },
    addReview(review: SimReview): void {
      reviews = [...reviews, review];
    },
    /**
     * The person changes a credential in «Mi perfil». Changing the license or the institution
     * erases its reviews of every scope (FR-014 of 015); changing only the name keeps them.
     */
    changeCredential(
      userId: string,
      credentialId: string,
      changes: Partial<Pick<SimCredential, 'name' | 'license' | 'institution'>>,
    ): void {
      const person = find(userId);
      const credential = person === undefined ? undefined : credentialOf(person, credentialId);
      if (person === undefined || credential === undefined) {
        throw new Error(`No credential ${credentialId} of ${userId} in the simulator`);
      }
      const changed: SimCredential = { ...credential, ...changes };
      if (
        changed.license !== credential.license ||
        institutionKey(changed.institution) !== institutionKey(credential.institution)
      ) {
        reviews = reviews.filter((review) => review.credentialId !== credentialId);
      }
      replace({
        ...person,
        credentials: person.credentials.map((current) =>
          current.id === credentialId ? changed : current,
        ),
      });
    },
    /** A new certificate erases the rejections of the person (FR-003 of 015); none removes it. */
    setCertificate(userId: string, certificate: SimCertificate | null): void {
      const person = find(userId);
      if (person === undefined) {
        throw new Error(`No person ${userId} in the simulator`);
      }
      if (certificate !== null) {
        const ids = new Set(person.credentials.map((credential) => credential.id));
        reviews = reviews.filter(
          (review) => !(ids.has(review.credentialId) && review.status === 'rejected'),
        );
      }
      replace({ ...person, certificate });
    },
    /** The profile of the person in the clinic stops being active. */
    deactivate(userId: string, clinicId: string): void {
      const person = find(userId);
      if (person === undefined) {
        throw new Error(`No person ${userId} in the simulator`);
      }
      replace({
        ...person,
        memberships: person.memberships.map((membership) =>
          membership.clinicId === clinicId ? { ...membership, active: false } : membership,
        ),
      });
    },
  };
}

export type LicenseReviewsModel = ReturnType<typeof createLicenseReviewsModel>;
