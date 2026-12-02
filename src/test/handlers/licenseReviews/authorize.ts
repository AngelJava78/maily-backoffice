import type { UsersDirectoryMock } from '../usersDirectory';
import { ClinicsError } from './model';

const TEST_TOKEN_PREFIX = 'test-token:';

/**
 * Who is asking and what they may do, as mailySoft-clinicas learns it: it asks the users API on
 * every request, and the simulator asks the simulator of the users service, so a permission taken
 * away from a role takes effect on the next request. Without `directory` every token of the tests
 * has every permission and nobody is a person of the inbox.
 */
export function createAuthorization(directory?: UsersDirectoryMock) {
  let unavailable = false;

  return {
    /** The `sub` of the token the tests give, `Bearer test-token:<sub>`; a 401 otherwise. */
    authenticate(request: Request): string {
      const header = request.headers.get('authorization');
      const [scheme, token] = header?.split(' ') ?? [];
      if (scheme !== 'Bearer' || !token?.startsWith(TEST_TOKEN_PREFIX)) {
        throw new ClinicsError(
          401,
          'unauthenticated',
          'Debe iniciar sesión para usar esta operación.',
        );
      }
      return token.slice(TEST_TOKEN_PREFIX.length);
    },

    /** One of the permissions, checked before the request is validated: a 403 comes before a 422. */
    requireAnyOf(sub: string, permissions: readonly string[]): void {
      if (unavailable) {
        throw new ClinicsError(
          503,
          'authorization_unavailable',
          'No se pudo verificar su permiso por ahora. Inténtelo de nuevo más tarde.',
        );
      }
      if (directory === undefined) {
        return;
      }
      const granted = directory.state.permissionsOf(sub);
      if (!permissions.some((permission) => granted.has(permission))) {
        throw new ClinicsError(
          403,
          'permission_denied',
          'No tiene permiso para realizar esta operación.',
        );
      }
    },

    /** The `users.id` of whoever asks, which Clínicas compares with the person (nobody reviews themself). */
    userIdOf(sub: string): string | null {
      return directory?.state.accessOf(sub).user?.id ?? null;
    },

    controls: {
      /** From now on the users API does not answer: every request is a 503. */
      unavailable(): void {
        unavailable = true;
      },
      recover(): void {
        unavailable = false;
      },
    },
  };
}

export type Authorization = ReturnType<typeof createAuthorization>;
